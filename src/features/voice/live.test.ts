import { afterEach, expect, it, vi } from 'vitest'
import { liveError, startLive } from './live'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const action = { type: 'update_chart', params: {
  stock_name: null, frame: 'week', enable: [], disable: [], clear_all: false, ma_mode: null, periods: [],
} }

function setup() {
  vi.useFakeTimers()
  const ui = { ready: vi.fn(), caption: vi.fn(), command: vi.fn(() => '주봉으로 바꿨어요.'), ended: vi.fn(), blocked: vi.fn() }
  const track = { stop: vi.fn() }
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
  const socket = { send: vi.fn(), close: vi.fn(), onopen: vi.fn(), onclose: vi.fn(), onmessage: vi.fn<(event: { data: string }) => void>() }
  const receive = (message: object) => socket.onmessage({ data: JSON.stringify(message) })
  vi.stubGlobal('WebSocket', class {
    constructor() {
      queueMicrotask(() => socket.onopen())
      return socket
    }
  })
  vi.stubGlobal('fetch', fetchSession)
  return { socket, receive, track, emit, ui, dc, fetchSession, pause, setMuted }
}

it('GPT-Live 답변 중 새 발화나 중단 요청이 와도 프론트가 재생을 제어하지 않는다', async () => {
  const { receive, socket, emit, ui, pause, setMuted } = setup()
  const call = startLive(ui)
  await vi.advanceTimersByTimeAsync(0)
  emit({ type: 'session.started' })
  emit({ type: 'session.output_transcript.delta', delta: '삼성전자 차트를' })
  emit({ type: 'session.input_transcript.delta', delta: '잠깐만!' })
  vi.advanceTimersByTime(500)
  emit({ type: 'session.input_transcript.delta', delta: '아니, 하이닉스 주봉 보여 줘.' })
  vi.advanceTimersByTime(1500)
  expect(socket.send).toHaveBeenCalledTimes(2)
  expect(ui.command).not.toHaveBeenCalled()
  receive({ type: 'caption', text: '아니, 하이닉스' })
  expect(ui.caption).toHaveBeenCalledWith('아니, 하이닉스')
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
  await vi.advanceTimersByTimeAsync(0)
  expect(fetchSession).toHaveBeenCalledWith('/__jay/voice', expect.objectContaining({ method: 'POST', body: 'v=0 offer' }))
  emit({ type: 'session.started' })
  emit({ type: 'session.input_transcript.delta', delta: '주봉으로 바꿔 줘.' })
  emit({ type: 'session.delegation.created', delegation: { target: 'client', id: 'a' } })
  vi.advanceTimersByTime(500)
  receive({ type: 'command', action, text: '주봉으로 바꿔 줘.', delegation_id: 'a' })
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
  await vi.advanceTimersByTimeAsync(0)
  emit({ type: 'session.started' })
  emit({ type: 'session.input_transcript.delta', delta: '주봉으로 바꿔 줘.' })
  vi.advanceTimersByTime(1500)
  receive({ type: 'command', action, text: '주봉으로 바꿔 줘.' })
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
  await vi.advanceTimersByTimeAsync(0)
  emit({ type: 'error', error })
  expect(ui.ended).toHaveBeenCalledWith(liveError(error))
  expect(track.stop).toHaveBeenCalledOnce()
})

it('AI 연결이 끊기면 마이크를 끄고 늦게 온 명령을 무시한다', async () => {
  const { socket, receive, track, emit, ui } = setup()
  startLive(ui)
  await vi.advanceTimersByTimeAsync(0)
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
  await vi.advanceTimersByTimeAsync(0)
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
  await vi.advanceTimersByTimeAsync(0)
  emit({ type: 'session.started' })
  receive({ type: 'command', action, text: '주봉으로' })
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
