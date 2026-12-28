// 소켓 하나로 차트 하나의 시세를 받는다. 화면에는 한 프레임에 한 번만 알린다
import { parseMessage } from './parse'
import { initialState, receive, selectState, type MarketState } from './state'
import type { ClientMessage, Selection } from './types'

export type SocketLike = {
  readyState: number
  send(data: string): void
  close(code?: number): void
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: ((event: { code: number }) => void) | null
}

export type Io = {
  open: () => SocketLike
  frame: (run: () => void) => void
  later: (run: () => void, ms: number) => unknown
  cancel: (timer: unknown) => void
}

const CONNECTING = 0
const OPEN = 1
// 다시 붙어 볼 만한 끊김: 서버 교체, 비정상 끊김, 서버 재시작, 느린 연결. 1008(로그인·동의)은 다시 붙지 않는다
const RETRY_CODES = [1001, 1006, 1012, 1013]
const MAX_RETRIES = 3
// 지난 분봉의 답을 기다리는 시간
const HISTORY_WAIT = 15_000

const same = (a: Selection, b: Selection) => a.symbol === b.symbol && a.venue === b.venue

export class MarketFeed {
  private socket: SocketLike | null = null
  private state: MarketState
  private shown: MarketState
  private listeners = new Set<() => void>()
  private scheduled = false
  /** 보내고 답을 기다리는 구독. 답이 온 뒤에 마지막 선택을 보낸다 */
  private asked: Selection | null = null
  private retries = 0
  private timer: unknown
  private historyTimer: unknown
  /** 지난 분봉을 청하거나 구독이 바뀔 때마다 올린다. 앞서 건 기다림은 버린다 */
  private historyAsk = 0

  private io: Io

  constructor(want: Selection, io: Io) {
    this.io = io
    this.state = this.shown = initialState(want)
  }

  snapshot = () => this.shown

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  start() {
    this.retries = 0
    this.connect()
  }

  stop() {
    this.io.cancel(this.timer)
    this.io.cancel(this.historyTimer)
    this.drop()
  }

  /** 사람이 누른 다시 연결 */
  reconnect() {
    this.io.cancel(this.timer)
    this.drop()
    this.retries = 0
    if (this.state.link === 'off') this.publish({ ...this.state, link: 'connecting' })
    this.connect()
  }

  select(want: Selection) {
    if (same(want, this.state.want)) return
    this.historyAsk++
    this.publish(selectState(this.state, want))
    if (this.state.link === 'open' && !this.asked) this.ask()
  }

  /** 거절된 구독을 사람이 다시 청한다 */
  resubscribe() {
    if (this.state.link !== 'open' || this.asked) return
    this.historyAsk++
    this.publish(selectState(this.state, this.state.want))
    this.ask()
  }

  /** 지난 분봉을 못 받았을 때. 가진 것보다 앞의 봉을 다시 청한다 */
  retryHistory() {
    this.publish({ ...this.state, historyFailed: false, older: this.state.older === 'wait' ? 'wait' : 'loading' })
    this.askHistory()
  }

  /** 가진 것보다 앞의 분봉을 한 묶음 더 청한다. 답이 오기 전이나 더 없을 때는 아무것도 하지 않는다 */
  loadOlder() {
    const { link, older, historyFailed, candles } = this.state
    if (link !== 'open' || older !== 'idle' || historyFailed || !candles.length) return
    // 화면에 알릴 것은 없어서 상태만 바꿔 둔다
    this.state = { ...this.state, older: 'loading' }
    this.askHistory()
  }

  private askHistory() {
    this.send({ type: 'history', before: this.state.candles[0]?.start.slice(0, 5) ?? '23:59' })
    // 바쁘다는 답만 오고 앞의 답이 끝내 안 오면 '불러오는 중'에 멈춘다. 그때는 다시 청할 수 있게 알린다
    this.io.cancel(this.historyTimer)
    const ask = ++this.historyAsk
    this.historyTimer = this.io.later(() => {
      const { older, historyFailed } = this.state
      // 답이 왔으면 older가 idle이나 done이다. 처음 이력을 다시 청한 'wait'도 아직 답이 없는 것이다
      if (ask !== this.historyAsk || historyFailed || (older !== 'loading' && older !== 'wait')) return
      this.publish({ ...this.state, historyFailed: true, older: older === 'loading' ? 'idle' : older })
    }, HISTORY_WAIT)
  }

  private connect() {
    this.historyAsk++
    const socket = this.io.open()
    this.socket = socket
    this.asked = null
    socket.onmessage = ({ data }) => {
      if (socket !== this.socket) return
      this.receive(data)
    }
    socket.onclose = ({ code }) => {
      if (socket !== this.socket) return
      this.socket = null
      this.asked = null
      const again = RETRY_CODES.includes(code) && this.retries < MAX_RETRIES
      if (again) this.timer = this.io.later(() => this.connect(), 1000 * 2 ** this.retries++)
      // 한 번도 시세 서버를 만나지 못했으면, 다시 붙어 보는 동안은 기다리고 끝내 안 되면 off
      if (this.state.source === null) return this.publish({ ...this.state, link: again ? 'connecting' : 'off' })
      this.publish({ ...this.state, link: 'lost', subscribed: false })
    }
  }

  private drop() {
    const socket = this.socket
    this.socket = null
    this.asked = null
    if (!socket) return
    // 연결 중에 닫으면 브라우저가 경고를 남긴다. 열린 뒤에 닫는다
    if (socket.readyState === CONNECTING) socket.onopen = () => socket.close(1000)
    else socket.close(1000)
  }

  private receive(data: unknown) {
    const message = parseMessage(data)
    if (!message) return

    if (message.type === 'connected') {
      this.publish(receive(this.state, message))
      this.ask()
      return
    }

    const answered = message.type === 'subscribed' || (message.type === 'error' && message.data.code === 'SUBSCRIPTION_UNAVAILABLE')
    if (answered && this.asked) {
      const asked = this.asked
      this.asked = null
      // 기다리는 동안 선택이 또 바뀌었으면 이 답은 버리고 마지막 선택을 보낸다
      if (!same(asked, this.state.want)) return this.ask()
      if (message.type === 'subscribed') this.retries = 0
    }

    const next = receive(this.state, message)
    if (next === this.state) return
    // 구독 답과 상태 변화는 바로, 시세는 한 프레임에 모아서 알린다
    if (answered || message.type === 'error' || message.type === 'gap' || message.type === 'status') this.publish(next)
    else this.later(next)
  }

  private ask() {
    this.asked = this.state.want
    this.send({ type: 'subscribe', symbol: this.asked.symbol, venue: this.asked.venue })
  }

  private send(message: ClientMessage) {
    if (this.socket?.readyState === OPEN) this.socket.send(JSON.stringify(message))
  }

  private publish(next: MarketState) {
    this.state = this.shown = next
    this.listeners.forEach((listener) => listener())
  }

  private later(next: MarketState) {
    this.state = next
    if (this.scheduled) return
    this.scheduled = true
    this.io.frame(() => {
      this.scheduled = false
      if (this.shown !== this.state) this.publish(this.state)
    })
  }
}
