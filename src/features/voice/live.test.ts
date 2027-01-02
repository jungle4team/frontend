import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cancelRequests, handleResponse, registerAction, trackRequest } from '../agent/actions'
import { liveError, startLive, voiceSession, type ScreenResult } from './live'

const auth = vi.hoisted(() => ({ currentSession: vi.fn(), refreshSession: vi.fn() }))
vi.mock('../auth/session', () => auth)

beforeEach(() => {
  auth.currentSession.mockReturnValue({ status: 'member', me: { csrfToken: 'first' } })
  auth.refreshSession.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const action = { type: 'update_chart', params: {
  stock_name: null, frame: 'week', enable: [], disable: [], clear_all: false, ma_mode: null, periods: [],
} }

function setup() {
  vi.useFakeTimers()
  const ui = {
    ready: vi.fn(), caption: vi.fn(), command: vi.fn((): ScreenResult => ({ status: 'applied', message: '주봉으로 바꿨어요.' })), ended: vi.fn(), blocked: vi.fn(),
    started: vi.fn(trackRequest),
    order: vi.fn<Parameters<typeof startLive>[0]['order']>(async () => ({ status: 'applied', message: '조건을 확인해 주세요.' })),
  }
  const track = { stop: vi.fn(), enabled: true }
  const mic = { getTracks: () => [track], getAudioTracks: () => [track] }
  const dc = { readyState: 'open', send: vi.fn(), close: vi.fn(), onmessage: vi.fn<(event: { data: string }) => void>() }
  const emit = (event: object) => dc.onmessage({ data: JSON.stringify(event) })
  const fetchSession = vi.fn(async () => Response.json({ sdp: 'v=0 answer', limit: 15 }))
  class Peer extends EventTarget {
    iceGatheringState = 'complete'
    localDescription = { sdp: 'v=0 offer' }
    createOffer() { return this.localDescription }
    createDataChannel() { return dc }
    addTrack() {}
    setLocalDescription() {}
    setRemoteDescription() {}
    close() {}
  }
  const pause = vi.fn()
  const setMuted = vi.fn()
  vi.stubGlobal('Audio', class {
    pause = pause
    set muted(value: boolean) { setMuted(value) }
  })
  vi.stubGlobal('window', Object.assign(new EventTarget(), { RTCPeerConnection: Peer }))
  vi.stubGlobal('RTCPeerConnection', Peer)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => mic } })
  const socket = { url: '', onerror: vi.fn(), send: vi.fn(), close: vi.fn(), onopen: vi.fn(), onclose: vi.fn(), onmessage: vi.fn<(event: { data: string }) => void>() }
  const receive = (message: object) => socket.onmessage({ data: JSON.stringify(message) })
  vi.stubGlobal('WebSocket', class {
    constructor(url: string) {
      socket.url = url
      queueMicrotask(() => socket.onopen())
      return socket
    }
  })
  vi.stubGlobal('fetch', fetchSession)
  return { socket, receive, track, emit, ui, dc, fetchSession, pause, setMuted }
}

/** AI #60은 연결 ID를 보내지 않아 브라우저가 전사와 위임을 중계한다. */
const connect = () => vi.advanceTimersByTimeAsync(1000)
/** 약속과 그리기가 끝나게 한다 */
const flush = () => vi.advanceTimersByTimeAsync(0)

it('설정 GET은 그대로 두고 SDP POST 직전의 회원 토큰만 보낸다', async () => {
  const { fetchSession } = setup()
  const signal = new AbortController().signal
  fetchSession.mockResolvedValueOnce(Response.json({ limit: 15 }))
  await expect(voiceSession(signal)).resolves.toEqual({ limit: 15 })
  expect(fetchSession).toHaveBeenNthCalledWith(1, '/__jay/voice', expect.objectContaining({
    method: 'GET', mode: 'same-origin', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    headers: { 'X-Jay-Voice': '1', 'Content-Type': 'application/sdp' },
  }))
  auth.currentSession.mockReturnValue({ status: 'member', me: { csrfToken: 'renewed' } })
  await expect(voiceSession(signal, 'v=0 offer', 'c1')).resolves.toEqual({ sdp: 'v=0 answer', limit: 15 })
  expect(fetchSession).toHaveBeenNthCalledWith(2, '/__jay/voice', expect.objectContaining({
    method: 'POST', body: 'v=0 offer', signal,
    headers: {
      'X-Jay-Voice': '1', 'Content-Type': 'application/sdp',
      'X-Jay-Voice-Connection-Id': 'c1', 'X-CSRF-TOKEN': 'renewed',
    },
  }))
})

it.each([
  { status: 'guest' }, { status: 'pending', me: { csrfToken: 'pending' } },
  { status: 'member', me: { csrfToken: '' } },
])('회원 토큰이 없으면 SDP를 전송하지 않는다 ($status)', async (session) => {
  const { fetchSession } = setup()
  auth.currentSession.mockReturnValue(session)
  await expect(voiceSession(new AbortController().signal, 'v=0 offer', 'c1')).rejects.toThrow('로그인')
  expect(fetchSession).not.toHaveBeenCalled()
})

it.each([undefined, 'c1'])('설정 조회 → 이벤트 연결 → SDP 전송을 한 번씩만 한다 (연결 ID %s)', async id => {
  const { fetchSession, socket, receive, ui } = setup()
  fetchSession.mockResolvedValueOnce(Response.json({ limit: 15 }))
  await voiceSession(new AbortController().signal)
  expect(fetchSession).toHaveBeenCalledWith('/__jay/voice', expect.objectContaining({ method: 'GET' }))
  expect(socket.url).toBe('')
  const call = startLive(ui)
  await flush()
  expect(socket.url).toBe('/__jay/voice/events')
  expect(fetchSession).toHaveBeenCalledOnce()
  if (id) receive({ type: 'connection_ready', connection_id: id })
  // 서버가 ID를 보낸 경우에도 대기 타이머가 끝날 때 SDP를 다시 보내면 안 된다.
  await connect()
  expect(fetchSession).toHaveBeenCalledTimes(2)
  expect(fetchSession).toHaveBeenNthCalledWith(2, '/__jay/voice', expect.objectContaining({
    method: 'POST', body: 'v=0 offer',
    headers: {
      'X-Jay-Voice': '1', 'Content-Type': 'application/sdp', 'X-CSRF-TOKEN': 'first',
      ...(id ? { 'X-Jay-Voice-Connection-Id': id } : {}),
    },
  }))
  call.stop()
})

it('빈 SDP를 설정 조회 요청으로 바꾸지 않는다', async () => {
  const { fetchSession } = setup()
  await expect(voiceSession(new AbortController().signal, ' ')).rejects.toThrow('연결 정보')
  expect(fetchSession).not.toHaveBeenCalled()
})

it('Spring 중계 경로가 없으면 HTML 404도 안내하고 다른 서버로 우회하지 않는다', async () => {
  const { fetchSession } = setup()
  fetchSession.mockResolvedValueOnce(new Response('<html></html>', { status: 404 }))
  await expect(voiceSession(new AbortController().signal)).rejects.toThrow('음성 중계')
  expect(fetchSession).toHaveBeenCalledOnce()
})

it.each([null, { data: { limit: 15, sdp: 'answer' } }, { limit: '15', sdp: 'answer' }, { limit: 15, sdp: ' ' }])(
  '음성 응답의 최상위 limit과 SDP를 확인한다 (%j)', async body => {
    const { fetchSession } = setup()
    fetchSession.mockResolvedValueOnce(Response.json(body))
    await expect(voiceSession(new AbortController().signal, 'v=0 offer')).rejects.toThrow('음성 서버')
    expect(fetchSession).toHaveBeenCalledOnce()
  },
)

it('CSRF 거절 시 로그인 상태만 갱신하고 같은 연결 ID로 음성 세션을 재요청하지 않는다', async () => {
  const { fetchSession } = setup()
  fetchSession.mockResolvedValueOnce(Response.json({ code: 'CSRF_INVALID' }, { status: 403 }))
  await expect(voiceSession(new AbortController().signal, 'v=0 offer', 'c1')).rejects.toThrow('로그인')
  expect(auth.refreshSession).toHaveBeenCalledOnce()
  expect(fetchSession).toHaveBeenCalledOnce()
})

it('연결 ID가 만료되면 로그인 갱신 없이 음성 서버의 오류를 그대로 전달한다', async () => {
  const { fetchSession } = setup()
  const error = '음성 연결이 만료됐어요. 다시 시작해 주세요.'
  fetchSession.mockResolvedValueOnce(Response.json({ error }, { status: 409 }))
  await expect(voiceSession(new AbortController().signal, 'v=0 offer', 'c1')).rejects.toThrow(error)
  expect(auth.refreshSession).not.toHaveBeenCalled()
  expect(fetchSession).toHaveBeenCalledOnce()
})

it('GPT-Live 답변 중 새 발화나 중단 요청이 와도 프론트가 재생을 제어하지 않는다', async () => {
  const { receive, socket, emit, ui, pause, setMuted } = setup()
  const call = startLive(ui)
  await connect()
  emit({ type: 'session.started' })
  emit({ type: 'session.output_transcript.delta', delta: '삼성전자 차트를' })
  emit({ type: 'session.input_transcript.delta', delta: '잠깐만!' })
  vi.advanceTimersByTime(500)
  emit({ type: 'session.input_transcript.delta', delta: '아니, 하이닉스 주봉 보여 줘.' })
  vi.advanceTimersByTime(1500)
  expect(socket.send).toHaveBeenCalledTimes(2)
  expect(ui.command).not.toHaveBeenCalled()
  // 전사는 서버를 기다리지 않고 바로 보이고, 멈추라는 말 다음은 새 자막이다
  expect(ui.caption.mock.calls).toEqual([['잠깐만!'], ['아니, 하이닉스 주봉 보여 줘.']])
  receive({ type: 'caption', text: '아니, 하이닉스' })
  expect(ui.caption).toHaveBeenCalledTimes(2)
  receive({ type: 'command', action, text: '아니, 하이닉스 주봉 보여 줘.' })
  expect(ui.command).toHaveBeenCalledWith('아니, 하이닉스 주봉 보여 줘.', action)
  expect(setMuted).not.toHaveBeenCalled()
  expect(pause).not.toHaveBeenCalled()
  call.stop()
  expect(pause).toHaveBeenCalledOnce()
})

it('세션 시작 후 차트 처리 결과를 같은 위임에 전달하고 제한 시간에 마이크를 끈다', async () => {
  const { receive, track, emit, ui, dc, fetchSession } = setup()
  startLive(ui)
  await connect()
  expect(fetchSession).toHaveBeenCalledWith('/__jay/voice', expect.objectContaining({ method: 'POST', body: 'v=0 offer' }))
  emit({ type: 'session.started' })
  emit({ type: 'session.input_transcript.delta', delta: '주봉으로 바꿔 줘.' })
  emit({ type: 'session.delegation.created', delegation: { target: 'client', id: 'a' } })
  vi.advanceTimersByTime(500)
  receive({ type: 'command', action, text: '주봉으로 바꿔 줘.', delegation_id: 'a' })
  await flush()
  expect(ui.command).toHaveBeenCalledWith('주봉으로 바꿔 줘.', action)
  expect(JSON.parse(dc.send.mock.calls[0][0])).toMatchObject({
    type: 'session.commentary.append', delegation_id: 'a', content: '주봉으로 바꿨어요.',
  })
  vi.advanceTimersByTime(14500)
  expect(JSON.parse(dc.send.mock.calls[1][0]).type).toBe('session.close')
  expect(track.stop).toHaveBeenCalledOnce()
  expect(ui.ended).toHaveBeenCalledOnce()
})

it('다시 말해 주세요는 직전 결과만 읽고 차트를 다시 조작하지 않는다', async () => {
  const { receive, emit, ui, dc, track } = setup()
  const call = startLive(ui)
  await connect()
  emit({ type: 'session.started' })
  emit({ type: 'session.input_transcript.delta', delta: '주봉으로 바꿔 줘.' })
  vi.advanceTimersByTime(1500)
  receive({ type: 'command', action, text: '주봉으로 바꿔 줘.' })
  await flush()
  emit({ type: 'session.output_transcript.delta', delta: '주봉으로' })
  emit({ type: 'session.input_transcript.delta', delta: '다시 말해주세요.' })
  emit({ type: 'session.delegation.created', delegation: { target: 'client', id: 'repeat' } })
  vi.advanceTimersByTime(500)
  receive({ type: 'command', text: '다시 말해주세요.', repeat: true, delegation_id: 'repeat' })
  expect(ui.command).toHaveBeenCalledOnce()
  expect(JSON.parse(dc.send.mock.calls[1][0])).toMatchObject({ delegation_id: 'repeat', content: '주봉으로 바꿨어요.' })
  expect(track.stop).not.toHaveBeenCalled()
  call.stop()
})

it('마이크 권한 대기 중 취소하면 뒤늦게 허용돼도 세션을 만들지 않는다', async () => {
  const { track, ui, fetchSession } = setup()
  const call = startLive(ui)
  call.stop()
  await vi.advanceTimersByTimeAsync(0)
  expect(fetchSession).not.toHaveBeenCalled()
  expect(track.stop).toHaveBeenCalledOnce()
})

it('권한 실패 시 필요한 권한만 보여주고 연결을 닫는다', async () => {
  const { ui, emit, track } = setup()
  const error = { code: 'missing_scope', message: 'account details: missing api.responses.write.' }
  expect(liveError(error)).toBe('OpenAI 키·프로젝트 권한 부족 · api.responses.write')
  startLive(ui)
  await connect()
  emit({ type: 'error', error })
  expect(ui.ended).toHaveBeenCalledWith(liveError(error))
  expect(track.stop).toHaveBeenCalledOnce()
})

it('AI 연결이 끊기면 마이크를 끄고 늦게 온 명령을 무시한다', async () => {
  const { socket, receive, track, emit, ui } = setup()
  startLive(ui)
  await connect()
  emit({ type: 'session.started' })
  socket.onclose()
  receive({ type: 'command', action, text: '월봉으로' })
  expect(ui.command).not.toHaveBeenCalled()
  expect(track.stop).toHaveBeenCalledOnce()
  expect(socket.close).toHaveBeenCalledOnce()
})

it('다른 동작과 서버 오류를 차트 명령으로 재해석하지 않는다', async () => {
  const { receive, emit, ui, dc } = setup()
  const call = startLive(ui)
  await connect()
  emit({ type: 'session.started' })
  receive({ type: 'command', text: '주봉 보여줘', action: { type: 'open_order_review' } })
  receive({ type: 'command', text: '주봉 보여줘', answer: '모델 설정이 필요해요.', delegation_id: 'b' })
  expect(ui.command).not.toHaveBeenCalled()
  expect(JSON.parse(dc.send.mock.calls[1][0])).toMatchObject({ delegation_id: 'b', content: '모델 설정이 필요해요.' })
  call.stop()
})

it('성공 뒤 서버가 실패를 안내하면 연속 다시 듣기도 그 실패를 읽는다', async () => {
  const { receive, emit, ui, dc } = setup()
  const call = startLive(ui)
  await connect()
  emit({ type: 'session.started' })
  receive({ type: 'command', action, text: '주봉으로' })
  await flush()
  const answer = '차트 요청을 처리하지 못했어요.'
  receive({ type: 'command', answer, text: '월봉으로' })
  for (const id of ['first', 'second']) {
    receive({ type: 'command', text: '다시 말해 줘', repeat: true, delegation_id: id })
    expect(JSON.parse(dc.send.mock.calls.at(-1)![0])).toMatchObject({
      type: 'session.commentary.append', delegation_id: id, content: answer,
    })
    expect(ui.caption).toHaveBeenLastCalledWith(answer)
  }
  expect(ui.command).toHaveBeenCalledOnce()
  call.stop()
})

// AI 레포 README와 연동 안내서의 이벤트 예시. 주문은 어디에도 보내지 않는다
const buyText = '삼성전자 한 주를 주당 십오만 원에 지정가로 매수해 줘'
const command = (id: string, side: 'BUY' | 'SELL', text = buyText) => ({
  type: 'command', request_id: id, delegation_id: 'd-' + id, text, repeat: false, status: 'success', answer: '삼성전자 1주 주당 150,000원 지정가 조건을 확인해 주세요.',
  action: { type: 'open_order_review', params: { symbol: '005930', side, quantity: 1, order_type: 'LIMIT', limit_price: 150000 } },
})
const begin = (id: string) => ({ type: 'request_started', request_id: id, delegation_id: 'd-' + id })

async function live() {
  const kit = setup()
  const call = startLive(kit.ui)
  await connect()
  kit.emit({ type: 'session.started' })
  const said = () => kit.dc.send.mock.calls.map(([raw]) => JSON.parse(raw)).filter(({ type }) => type === 'session.commentary.append')
  return { ...kit, call, said }
}

it('시작한 요청의 주문을 전사 문장과 함께 한 번만 넘기고, 창이 열린 뒤에 같은 위임으로 안내한다', async () => {
  const { receive, ui, said, call } = await live()
  let open: (text: string) => void = () => {}
  ui.order.mockImplementationOnce(() => new Promise(resolve => { open = message => resolve({ status: 'applied', message }) }))
  receive(begin('r1'))
  expect(ui.started).toHaveBeenCalledExactlyOnceWith('r1')
  receive(command('r1', 'BUY'))
  receive(command('r1', 'BUY'))
  expect(ui.order).toHaveBeenCalledOnce()
  expect(ui.order.mock.calls[0]).toEqual([
    { request_id: 'r1', status: 'success', answer: expect.any(String), action: command('r1', 'BUY').action },
    buyText,
  ])
  expect(said()).toEqual([])
  open('조건을 확인해 주세요.')
  await vi.advanceTimersByTimeAsync(0)
  expect(said()).toMatchObject([{ delegation_id: 'd-r1', content: '조건을 확인해 주세요.' }])

  receive(begin('r2'))
  receive(command('r2', 'SELL', '전부 매도해 줘'))
  expect(ui.order).toHaveBeenLastCalledWith(expect.objectContaining({ request_id: 'r2' }), '전부 매도해 줘')
  expect(ui.command).not.toHaveBeenCalled()
  call.stop()
})

it('시작하지 않았거나 밀려났거나 취소된 요청의 답은 버린다', async () => {
  const { receive, ui, said, call } = await live()
  receive(command('never', 'BUY'))
  receive(begin('old'))
  receive(begin('new'))
  receive(command('old', 'BUY'))
  // 옛 요청의 취소는 새 요청을 건드리지 않는다
  receive({ type: 'request_cancelled', request_id: 'old' })
  expect(ui.order).not.toHaveBeenCalled()
  receive(command('new', 'BUY'))
  expect(ui.order).toHaveBeenCalledOnce()

  receive(begin('r5'))
  receive({ type: 'request_cancelled', request_id: 'r5' })
  receive(command('r5', 'BUY'))
  // 이미 본 ID는 다시 시작하지 않는다
  receive(begin('new'))
  receive(command('new', 'BUY'))
  await vi.advanceTimersByTimeAsync(0)
  expect(ui.order).toHaveBeenCalledOnce()
  expect(ui.started).toHaveBeenCalledTimes(3)
  expect(said()).toEqual([])
  call.stop()
})

it('되물음과 다시 듣기는 안내만 하고 주문을 열지 않는다', async () => {
  const { receive, ui, said, call } = await live()
  receive(begin('r3'))
  receive({ type: 'command', request_id: 'r3', delegation_id: 'd3', text: '삼성전자 지정가로 매수해 줘', repeat: false, status: 'needs_clarification', answer: '몇 주인가요?', action: null })
  receive({ type: 'command', text: '다시 읽어 줘', delegation_id: 'd4', repeat: true })
  expect(said()).toMatchObject([{ delegation_id: 'd3', content: '몇 주인가요?' }, { delegation_id: 'd4', content: '몇 주인가요?' }])
  expect(ui.order).not.toHaveBeenCalled()
  expect(ui.started).toHaveBeenCalledOnce()
  call.stop()
})

it('차트 답도 요청 ID를 확인하고 한 번만 바꾼다', async () => {
  const { receive, ui, call } = await live()
  const chart = { type: 'command', request_id: 'c1', text: '하이닉스 주봉 다시 알려 줘', repeat: false, status: 'success', answer: '', action }
  receive(chart)
  expect(ui.command).not.toHaveBeenCalled()
  receive(begin('c1'))
  receive(chart)
  receive(chart)
  expect(ui.command).toHaveBeenCalledExactlyOnceWith('하이닉스 주봉 다시 알려 줘', action)
  call.stop()
})

it('초안을 만드는 동안 새로 말하거나 연결을 끝내면 늦은 결과를 안내하지 않는다', async () => {
  const halt = vi.fn()
  registerAction('open_order_review', async () => null, halt)
  for (const interrupt of ['speak', 'stop'] as const) {
    halt.mockClear()
    const { receive, ui, said, call } = await live()
    let open: (text: string) => void = () => {}
    ui.order.mockImplementationOnce(() => new Promise(resolve => { open = message => resolve({ status: 'applied', message }) }))
    const id = 'late-' + interrupt
    receive(begin(id))
    receive(command(id, 'BUY'))
    if (interrupt === 'speak') receive(begin('next'))
    else call.stop()
    expect(halt).toHaveBeenCalled()
    open('조건을 확인해 주세요.')
    await vi.advanceTimersByTimeAsync(0)
    expect(said()).toEqual([])
    call.stop()
    // 끝난 연결의 요청은 뒤늦게 처리되지 않는다
    expect((await handleResponse({ request_id: id, status: 'success', answer: '네', action: { type: 'open_order_review', params: {} } }, '')).kind).toBe('skipped')
    vi.useRealTimers()
  }
  cancelRequests()
})

// ───────── Sideband(ai#19). 서버가 GPT-Live에 직접 붙고, 브라우저는 자막을 바로 보이고 화면 결과만 알린다 ─────────
async function sideband() {
  const kit = setup()
  const call = startLive(kit.ui)
  await flush()
  kit.receive({ type: 'connection_ready', connection_id: 'c1' })
  await flush()
  const sent = () => kit.socket.send.mock.calls.map(([raw]) => JSON.parse(raw))
  return { ...kit, call, sent }
}
async function listening() {
  const kit = await sideband()
  kit.receive({ type: 'sideband_ready' })
  kit.emit({ type: 'session.started' })
  return kit
}

it.each([['서버', 'WebRTC'], ['WebRTC', '서버']])('연결 ID를 넘기고, %s 준비가 먼저 와도 둘 다 끝나야 마이크를 연다', async (first) => {
  const { receive, emit, ui, track, socket, fetchSession, call } = await sideband()
  expect(socket.url).toBe('/__jay/voice/events')
  expect(fetchSession).toHaveBeenCalledWith('/__jay/voice', expect.objectContaining({
    headers: expect.objectContaining({ 'X-Jay-Voice-Connection-Id': 'c1', 'X-CSRF-TOKEN': 'first' }),
  }))
  expect(track.enabled).toBe(false)
  const steps = [() => receive({ type: 'sideband_ready' }), () => emit({ type: 'session.started' })]
  if (first === 'WebRTC') steps.reverse()
  steps[0]()
  expect(ui.ready).not.toHaveBeenCalled()
  expect(track.enabled).toBe(false)
  steps[1]()
  expect(ui.ready).toHaveBeenCalledOnce()
  expect(track.enabled).toBe(true)
  call.stop()
})

it('전사를 바로 쌓아 보이고, 같은 조각은 한 번만, 다음 발화는 새 자막으로 시작한다', async () => {
  const { receive, emit, ui, dc, sent, call } = await listening()
  const heard = (event_id: string, delta: string, end_ms: number) => emit({ type: 'session.input_transcript.delta', event_id, delta, start_ms: end_ms - 300, end_ms })
  heard('1', '하이닉스', 500)
  heard('2', ' 주봉으로', 900)
  heard('2', ' 주봉으로', 900)
  expect(ui.caption.mock.calls.map(([text]) => text)).toEqual(['하이닉스', '하이닉스 주봉으로'])
  receive(begin('r1'))
  heard('3', '아니 일봉', 1300)
  expect(ui.caption).toHaveBeenLastCalledWith('아니 일봉')
  heard('4', '삼성전자', 4000)
  expect(ui.caption).toHaveBeenLastCalledWith('삼성전자')
  emit({ type: 'session.delegation.created', delegation: { target: 'client', id: 'a' } })
  // 전사와 위임을 서버로 중계하지도, 음성 안내를 직접 보내지도 않는다
  expect(sent()).toEqual([])
  expect(dc.send).not.toHaveBeenCalled()
  call.stop()
})

it('차트와 주문의 결과를 요청마다 한 번만, 화면에서 끝난 뒤에 알린다', async () => {
  const { receive, ui, dc, sent, call } = await listening()
  receive(begin('c1'))
  receive({ type: 'command', request_id: 'c1', status: 'success', text: '주봉으로', answer: '', action })
  receive({ type: 'command', request_id: 'c1', status: 'success', text: '주봉으로', answer: '', action })
  await flush()
  expect(ui.command).toHaveBeenCalledOnce()
  expect(sent()).toEqual([{ type: 'action_result', request_id: 'c1', status: 'applied', message: '주봉으로 바꿨어요.' }])

  for (const [id, side] of [['r1', 'BUY'], ['r2', 'SELL']] as const) {
    let open: (result: ScreenResult) => void = () => {}
    ui.order.mockImplementationOnce(() => new Promise(resolve => { open = resolve }))
    const before = sent().length
    receive(begin(id))
    receive(command(id, side))
    await flush()
    expect(sent()).toHaveLength(before)
    open({ status: 'applied', message: '조건을 확인해 주세요.' })
    await flush()
    expect(sent().at(-1)).toEqual({ type: 'action_result', request_id: id, status: 'applied', message: '조건을 확인해 주세요.' })
  }
  expect(dc.send).not.toHaveBeenCalled()
  call.stop()
})

it('못 한 까닭은 한 줄로 보내고, 화면에만 둘 말은 보내지 않으며, 건너뛰면 말을 비운다', async () => {
  const { receive, ui, sent, call } = await listening()
  const results: ScreenResult[] = [
    { status: 'failed', message: '오늘 쓸 수 있는 횟수를 모두 썼어요.\n시세와 주문은 그대로 쓸 수 있어요.' },
    { status: 'failed', message: '팔 수 있는 수량은 3주예요.', spoken: '까닭은 화면에 적어 두었어요.' },
    { status: 'skipped' },
  ]
  for (const [i, result] of results.entries()) {
    ui.order.mockResolvedValueOnce(result)
    receive(begin('f' + i))
    receive(command('f' + i, 'SELL'))
    await flush()
  }
  ui.order.mockRejectedValueOnce(Error('내부 오류 원문'))
  receive(begin('f3'))
  receive(command('f3', 'BUY'))
  await flush()
  receive(begin('f4'))
  receive({ type: 'command', request_id: 'f4', status: 'success', text: '메일 보내 줘', answer: '네', action: { type: 'send_mail', params: {} } })
  await flush()
  expect(sent().map(({ status, message }) => [status, message])).toEqual([
    ['failed', '오늘 쓸 수 있는 횟수를 모두 썼어요. 시세와 주문은 그대로 쓸 수 있어요.'],
    ['failed', '까닭은 화면에 적어 두었어요.'],
    ['skipped', null],
    ['failed', '화면에서 처리하지 못했어요.'],
    ['failed', '이 동작은 아직 화면에서 할 수 없어요.'],
  ])
  expect(ui.caption).toHaveBeenCalledWith('팔 수 있는 수량은 3주예요.')
  call.stop()
})

it('화면에서 할 일이 없는 답은 보여 주기만 하고 회신하지 않는다', async () => {
  const { receive, ui, dc, sent, call } = await listening()
  receive(begin('q1'))
  receive({ type: 'command', request_id: 'q1', status: 'needs_clarification', text: '매수해 줘', answer: '몇 주인가요?', action: null })
  await flush()
  expect(ui.caption).toHaveBeenLastCalledWith('몇 주인가요?')
  expect([sent(), dc.send.mock.calls]).toEqual([[], []])
  call.stop()
})

it.each(['취소', '새 요청'])('초안을 만드는 동안 %s 오면 멈추고, 늦은 결과를 보내지 않는다', async (kind) => {
  const halt = vi.fn()
  registerAction('open_order_review', async () => null, halt)
  const { receive, ui, sent, call } = await listening()
  let open: (result: ScreenResult) => void = () => {}
  ui.order.mockImplementationOnce(() => new Promise(resolve => { open = resolve }))
  receive(begin('slow-' + kind))
  receive(command('slow-' + kind, 'BUY'))
  await flush()
  halt.mockClear()
  receive({ type: 'request_cancelled', request_id: 'other' })
  expect(halt).not.toHaveBeenCalled()
  receive({ type: 'request_cancelled', request_id: 'slow-' + kind })
  if (kind === '새 요청') receive(begin('next-' + kind))
  expect(halt).toHaveBeenCalled()
  open({ status: 'applied', message: '조건을 확인해 주세요.' })
  await flush()
  expect(sent()).toEqual([])
  expect(ui.caption).not.toHaveBeenCalledWith('조건을 확인해 주세요.')
  call.stop()
  cancelRequests()
})

it('종료하면 마이크를 바로 끄고 서버가 닫았다고 할 때까지만 연결을 둔다', async () => {
  for (const answer of [true, false]) {
    const { receive, socket, sent, track, ui, dc, call } = await listening()
    call.stop()
    expect(track.stop).toHaveBeenCalledOnce()
    expect(ui.ended).toHaveBeenCalledOnce()
    expect(sent()).toEqual([{ type: 'session_stop' }])
    expect(dc.send).not.toHaveBeenCalled()
    expect(socket.close).not.toHaveBeenCalled()
    if (answer) receive({ type: 'session_closed' })
    else await vi.advanceTimersByTimeAsync(3000)
    expect(socket.close).toHaveBeenCalled()
    expect(dc.close).toHaveBeenCalled()
    expect(ui.ended).toHaveBeenCalledOnce()
    vi.useRealTimers()
  }
})

it('서버가 먼저 끝내면 까닭을 보이고 다시 종료를 보내지 않는다', async () => {
  const { receive, sent, track, ui, socket } = await listening()
  receive({ type: 'session_closed' })
  expect(ui.ended).toHaveBeenCalledExactlyOnceWith('음성 세션이 종료됐어요.')
  expect(track.stop).toHaveBeenCalledOnce()
  expect(sent()).toEqual([])
  expect(socket.close).toHaveBeenCalled()
})

it('AI #60에서는 연결 ID 없이 같은 출처로 중계하고, 되돌아온 전사 자막은 또 띄우지 않는다', async () => {
  const { receive, emit, socket, fetchSession, ui, call } = await live()
  expect(socket.url).toBe('/__jay/voice/events')
  expect(fetchSession).toHaveBeenCalledOnce()
  expect(fetchSession).toHaveBeenCalledWith('/__jay/voice', expect.objectContaining({
    method: 'POST', mode: 'same-origin', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    headers: { 'X-Jay-Voice': '1', 'Content-Type': 'application/sdp', 'X-CSRF-TOKEN': 'first' },
    body: 'v=0 offer',
  }))
  emit({ type: 'session.input_transcript.delta', delta: '주봉으로' })
  emit({ type: 'session.input_transcript.delta', delta: ' 바꿔 줘' })
  expect(socket.send).toHaveBeenCalledTimes(2)
  const shown = ui.caption.mock.calls.length
  receive({ type: 'caption', text: '주봉으로 바꿔 줘' })
  expect(ui.caption).toHaveBeenCalledTimes(shown)
  receive({ type: 'caption', text: '듣고 있어요. 이어서 말씀하세요.' })
  expect(ui.caption).toHaveBeenLastCalledWith('듣고 있어요. 이어서 말씀하세요.')
  call.stop()
})
