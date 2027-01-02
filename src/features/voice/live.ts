import { dropRequest } from '../agent/actions'
import { readAgentResponse, type AgentResponse } from '../agent/api'
import { currentSession, refreshSession } from '../auth/session'
import type { ChartAction } from '../chat/voiceChart'
import { createCaption, type Heard } from './caption'
import { createDelay, painted, watchVoice } from './delay'

/** 화면에서 한 결과. spoken은 읽어 줄 말이 화면에 보일 말과 다를 때만 둔다 */
export type ScreenResult = { status: 'applied' | 'failed'; message: string; spoken?: string } | { status: 'skipped' }

type UI = {
  ready: (deadline: number) => void
  caption: (text: string) => void
  /** 서버가 발화 하나를 확정하고 처리를 시작했다 */
  started: (requestId: string) => void
  command: (text: string, action: ChartAction) => ScreenResult
  /** 주문은 확인 창까지만 연다. 창이 열렸거나 못 연 뒤에 끝난다 */
  order: (response: AgentResponse, transcript: string) => Promise<ScreenResult>
  ended: (error?: string) => void
  blocked: (value: boolean) => void
}

/** AI 서버의 /__jay/voice/events가 보내는 이벤트 (ai 레포 README의 WebSocket 이벤트 순서) */
type Turn = {
  type: string
  connection_id?: string
  text?: string
  status?: string
  request_id?: string
  delegation_id?: string | null
  repeat?: boolean
  action?: { type: string } | null
  answer?: string
}

const LIMIT_OVER = '제한 시간에 도달해 마이크를 껐어요.'
/** 새 AI 서버는 붙자마자 connection_ready를 보낸다. 이만큼 기다려도 없으면 예전 서버다 */
const HELLO_WAIT = 1000
/** 종료를 알린 뒤 서버가 GPT-Live를 닫을 때까지 기다리는 시간. 서버는 최대 2초 기다린다 */
const CLOSE_WAIT = 3000

/** AI 서버는 안내를 한 줄, 300자까지만 받는다 */
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 300) || '화면을 확인해 주세요.'

export function liveError(error?: { code?: string; message?: string }) {
  if (error?.code === 'missing_scope') {
    // 오류 원문에는 계정 정보가 포함될 수 있어 누락된 권한 이름만 표시한다.
    const scopes = error.message?.match(/\bapi\.[a-z0-9_.:-]+/gi)?.map(s => s.replace(/\.$/, ''))
    return 'OpenAI 키·프로젝트 권한 부족 · ' + (scopes?.join(', ') || 'missing_scope')
  }
  return 'GPT-Live에서 음성 요청을 처리하지 못했어요.'
}

export async function voiceSession(signal: AbortSignal, sdp?: string, connectionId?: string): Promise<{ limit: number; sdp?: string }> {
  if (sdp !== undefined && !sdp.trim()) throw Error('음성 연결 정보를 다시 만들어 주세요.')
  const headers: Record<string, string> = { 'X-Jay-Voice': '1', 'Content-Type': 'application/sdp' }
  if (sdp) {
    // 마이크 권한과 WebSocket 연결을 기다리는 사이에 세션이 바뀔 수 있다.
    const session = currentSession()
    if (session.status !== 'member' || !session.me.csrfToken?.trim()) {
      throw Error('로그인 상태를 확인한 뒤 음성을 다시 시작해 주세요.')
    }
    headers['X-CSRF-TOKEN'] = session.me.csrfToken
    if (connectionId) headers['X-Jay-Voice-Connection-Id'] = connectionId
  }
  const response = await fetch('/__jay/voice', {
    method: sdp ? 'POST' : 'GET',
    mode: 'same-origin',
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers,
    body: sdp,
    signal,
  })
  if (response.status === 404) throw Error('음성 중계에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.')
  const data = await response.json().catch(() => null)
  if (response.status === 403 && data?.code === 'CSRF_INVALID') {
    // 연결 ID는 일회용이므로 같은 SDP를 자동으로 다시 보내지 않는다.
    void refreshSession()
    throw Error(data.error ?? '로그인 정보가 바뀌었어요. 음성을 다시 시작해 주세요.')
  }
  const validLimit = Number.isFinite(data?.limit) && data.limit > 0
  const validAnswer = sdp === undefined || (typeof data?.sdp === 'string' && data.sdp.trim() !== '')
  if (!response.ok || !validLimit || !validAnswer) {
    throw Error(typeof data?.error === 'string' && data.error ? data.error : '음성 서버 연결을 확인해 주세요.')
  }
  return data
}

function gatherIce(pc: RTCPeerConnection, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const check = () => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', check)
        resolve()
      }
    }
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    pc.addEventListener('icegatheringstatechange', check)
    check()
  })
}

/** 한 번의 클릭으로 시작한 세션에만 마이크와 이벤트 연결를 묶는다. */
export function startLive(ui: UI) {
  const abort = new AbortController()
  const { signal } = abort
  const audio = new Audio()
  let mic: MediaStream | undefined
  let pc: RTCPeerConnection | undefined
  let channel: RTCDataChannel | undefined
  let deadline = 0
  // 새 AI 서버(ai#18)는 GPT-Live에 직접 붙어 전사와 음성 안내를 맡는다. 예전 서버면 브라우저가 중계한다.
  // 연결할 때 한 번만 정하므로 두 길이 같은 명령을 함께 처리하지 않는다
  let sideband = false
  let serverReady = false
  let serverClosed = false
  let started = false
  let live = false
  let lastResult = ''
  const captions = createCaption()
  let voice: ReturnType<typeof watchVoice> | undefined
  const delay = createDelay(() => (sideband ? 'sideband' : 'relay'), () => voice?.startedAt() ?? null, (row) => {
    if (import.meta.env.DEV) console.info('[음성 자막 지연]', JSON.stringify(row))
  })
  let limit: ReturnType<typeof setTimeout>
  const timeout = setTimeout(() => stop('음성 연결 시간이 초과됐어요.'), 45000)
  let events: WebSocket | undefined

  // 이 연결에서 마지막으로 시작한 요청. taken이면 답을 받아 화면에서 처리하는 중이다. 끝났거나 취소되면 비운다
  const none = { id: '', taken: true }
  let request = none
  const seen = new Set<string>()

  /** 준비가 모두 끝나야 말을 받는다. 두 알림은 어느 쪽이 먼저 올지 모른다 */
  function ready() {
    if (live || !started || (sideband && !serverReady)) return
    live = true
    clearTimeout(timeout)
    mic?.getAudioTracks().forEach(track => { track.enabled = true })
    ui.ready(deadline)
  }

  function handleTurn(message: Turn) {
    if (signal.aborted) return
    const { type, text, request_id: requestId, delegation_id: delegation, repeat } = message
    if (sideband && type === 'sideband_ready') {
      serverReady = true
      return ready()
    }
    if (sideband && type === 'session_closed') {
      serverClosed = true
      // 제한 시간은 서버와 브라우저가 함께 재서 어느 쪽이 먼저 끝낼지 모른다
      return stop(deadline && Date.now() > deadline - 1500 ? LIMIT_OVER : '음성 세션이 종료됐어요.')
    }
    if (!live || channel?.readyState !== 'open') return
    // 시작과 취소 이벤트에는 text가 없다
    if (type === 'request_started') {
      if (!requestId || seen.has(requestId)) return
      seen.add(requestId)
      request = { id: requestId, taken: false }
      captions.close()
      return ui.started(requestId)
    }
    if (type === 'request_cancelled') {
      if (!requestId || requestId !== request.id) return
      // 화면에서 처리하던 중이어도 그만둔다. 이미 열린 확인 창은 사람이 닫는다
      request = none
      dropRequest(requestId)
      if (!captions.open()) ui.caption('앞의 요청은 멈췄어요.')
      return
    }
    if (!text) return
    // 전사는 직접 보여 주고 있다. 예전 서버의 자막은 전사가 아닌 안내만 띄운다
    if (type === 'caption' && !sideband) return captions.has(text) ? delay.server() : ui.caption(text)
    if (type !== 'command') return
    // 다시 듣기에는 요청 ID가 없다. 직전 안내만 읽고 아무것도 하지 않는다. 새 서버는 스스로 읽는다
    if (repeat) return sideband ? undefined : answer(lastResult || '아직 안내한 결과가 없어요.', delegation, false)
    // 마지막 요청의 첫 답만 받는다. 요청 ID를 보내지 않던 AI 서버의 차트 답은 그대로 받는다
    if (requestId !== undefined || sideband) {
      if (!requestId || requestId !== request.id || request.taken) return
      request.taken = true
    }
    captions.close()
    const action = !message.status || message.status === 'success' ? message.action : null
    if (action?.type === 'update_chart') return void finish(async () => ui.command(text, action as ChartAction), delegation)
    if (action?.type === 'open_order_review') {
      const response = readAgentResponse(message, request.id)
      if (response) return void finish(() => ui.order(response, text), delegation)
    }
    if (action && sideband) return void finish(async () => ({ status: 'failed', message: '이 동작은 아직 화면에서 할 수 없어요.' }), delegation)
    request = none
    answer(typeof message.answer === 'string' && !action ? message.answer : '다시 말씀해 주세요.', delegation)
  }

  /** 화면에서 할 일이 없는 답. 새 서버는 스스로 읽으므로 보여 주기만 한다 */
  function answer(content: string, delegation?: string | null, keep = true) {
    ui.caption(content)
    if (keep) lastResult = content
    if (!sideband) say(content, delegation)
  }

  /** 화면에서 처리하고, 다 그린 뒤에 결과를 알린다 */
  async function finish(work: () => Promise<ScreenResult>, delegation?: string | null) {
    const { id } = request
    const result = await work().catch((): ScreenResult => ({ status: 'failed', message: '화면에서 처리하지 못했어요.' }))
    if (result.status === 'applied') await painted()
    // 처리하는 동안 취소됐거나 새로 말했거나 연결을 끝냈으면 알리지 않는다
    if (signal.aborted || request.id !== id) return
    request = none
    const message = result.status === 'skipped' ? null : oneLine(result.spoken ?? result.message)
    if (result.status !== 'skipped') {
      ui.caption(result.message)
      lastResult = message!
    }
    if (sideband) events?.send(JSON.stringify({ type: 'action_result', request_id: id, status: result.status, message }))
    else if (message) say(message, delegation)
  }

  /** 예전 서버에서만 쓴다. 새 서버는 결과를 받아 직접 읽는다 */
  function say(content: string, delegation?: string | null) {
    try {
      channel!.send(JSON.stringify({ type: 'session.commentary.append', event_id: crypto.randomUUID(), delegation_id: delegation, content }))
    } catch { stop('음성 응답을 전달하지 못했어요.') }
  }

  /** 받은 전사를 바로 자막으로 보인다 */
  function hear(event: Heard) {
    const line = captions.add(event, Date.now())
    if (!line) return
    ui.caption(line.text)
    if (line.first) void delay.first()
  }

  function connectEvents() {
    return new Promise<string | undefined>((resolve, reject) => {
      const socket = new WebSocket('/__jay/voice/events')
      events = socket
      let known = false
      const settle = (id?: string) => {
        if (known) return
        known = true
        sideband = id !== undefined
        resolve(id)
      }
      const lost = () => {
        serverClosed = true
        reject(Error('AI 음성 서버 연결을 확인해 주세요.'))
        stop('AI 음성 서버 연결이 끊겼어요.')
      }
      socket.onopen = () => { setTimeout(settle, HELLO_WAIT) }
      socket.onerror = socket.onclose = lost
      socket.onmessage = ({ data }) => {
        try {
          const message = JSON.parse(data) as Turn
          if (message.type === 'connection_ready' && message.connection_id) settle(message.connection_id)
          else handleTurn(message)
        }
        catch { stop('음성 명령을 처리하지 못했어요.') }
      }
    })
  }

  function stop(error?: string) {
    if (signal.aborted) return
    abort.abort()
    voice?.stop()
    // 만들던 주문 초안도 그만둔다. 이미 뜬 확인 창은 사람이 닫는다
    if (request.id) dropRequest(request.id)
    clearTimeout(timeout)
    clearTimeout(limit)
    mic?.getTracks().forEach(track => track.stop())
    audio.pause()
    audio.srcObject = null
    if (sideband && events && !serverClosed) {
      // 새 서버는 GPT-Live 세션을 직접 닫고 알려 준다. 마이크는 이미 껐으니 그동안 연결만 둔다
      const late = setTimeout(hangUp, CLOSE_WAIT)
      const bye = () => {
        clearTimeout(late)
        hangUp()
      }
      events.onclose = events.onerror = bye
      events.onmessage = ({ data }) => { if (String(data).includes('session_closed')) bye() }
      try { events.send(JSON.stringify({ type: 'session_stop' })) } catch { bye() }
    } else {
      if (!sideband && channel?.readyState === 'open') {
        try { channel.send(JSON.stringify({ type: 'session.close' })) } catch { /* 이미 끊긴 연결 */ }
      }
      hangUp()
    }
    ui.ended(error)
  }

  function hangUp() {
    events?.close()
    channel?.close()
    pc?.close()
  }

  function play() {
    void audio.play().then(() => ui.blocked(false)).catch(() => {
      if (!signal.aborted) ui.blocked(true)
    })
  }

  async function connect() {
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw Error('localhost에서 Chrome 또는 Edge로 열어 주세요.')
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    if (signal.aborted) {
      mic.getTracks().forEach(track => track.stop())
      return
    }
    voice = watchVoice(mic)
    const track = mic.getAudioTracks()[0]
    track.onended = () => stop('마이크 연결이 끊겼어요.')
    pc = new RTCPeerConnection()
    pc.addTrack(track, mic)
    pc.ontrack = event => {
      if (signal.aborted) return
      audio.srcObject = event.streams[0] ?? new MediaStream([event.track])
      play()
    }
    const lost = () => stop('음성 연결이 끊겼어요. 다시 시작해 주세요.')
    pc.onconnectionstatechange = () => {
      if (pc?.connectionState === 'failed' || pc?.connectionState === 'disconnected') lost()
    }
    channel = pc.createDataChannel('oai-events')
    channel.onclose = lost
    channel.onerror = lost
    channel.onmessage = ({ data }) => {
      if (signal.aborted) return
      try {
        const event = JSON.parse(data)
        if (event.type === 'session.started') {
          started = true
          ready()
        } else if (event.type === 'session.closed') stop('음성 세션이 종료됐어요.')
        else if (event.type === 'session.error' || event.type === 'error') stop(liveError(event.error ?? event))
        else if (live && (event.type === 'session.input_transcript.delta' || event.type === 'session.delegation.created')) {
          if (event.type === 'session.input_transcript.delta') hear(event)
          // 새 서버는 같은 이벤트를 GPT-Live에서 직접 받는다
          if (sideband) return
          const { type, event_id, delta, start_ms, end_ms, offset_ms, delegation } = event
          events?.send(JSON.stringify({ type, event_id, delta, start_ms, end_ms, offset_ms,
            delegation: delegation && { id: delegation.id, target: delegation.target } }))
        }
      } catch { stop('음성 이벤트를 읽지 못했어요.') }
    }
    await pc.setLocalDescription(await pc.createOffer())
    signal.throwIfAborted()
    await gatherIce(pc, signal)
    signal.throwIfAborted()
    const connectionId = await connectEvents()
    signal.throwIfAborted()
    // 서버가 GPT-Live에 붙기 전에 한 말은 놓치므로, 준비될 때까지 소리를 보내지 않는다
    if (sideband) track.enabled = false
    const start = Date.now()
    const session = await voiceSession(signal, pc.localDescription!.sdp, connectionId)
    signal.throwIfAborted()
    deadline = start + session.limit * 1000
    limit = setTimeout(() => stop(LIMIT_OVER), Math.max(0, deadline - Date.now()))
    await pc.setRemoteDescription({ type: 'answer', sdp: session.sdp })
  }

  window.addEventListener('pagehide', () => {
    stop()
    hangUp()
  }, { signal })
  void connect().catch((error: Error) => {
    const hints: Record<string, string> = {
      NotAllowedError: '브라우저에서 마이크를 허용한 뒤 다시 시작해 주세요.',
      NotFoundError: '마이크를 찾을 수 없어요.',
      NotReadableError: '다른 앱에서 마이크를 사용 중인지 확인해 주세요.',
    }
    stop(hints[error.name] ?? (error.name === 'Error' ? error.message : '음성 연결을 확인해 주세요.'))
  })
  return { stop, play }
}
