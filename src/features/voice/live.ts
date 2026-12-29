import { dropRequest } from '../agent/actions'
import { readAgentResponse, type AgentResponse } from '../agent/api'
import type { ChartAction } from '../chat/voiceChart'

type UI = {
  ready: (deadline: number) => void
  caption: (text: string) => void
  /** 서버가 발화 하나를 확정하고 처리를 시작했다 */
  started: (requestId: string) => void
  command: (text: string, action: ChartAction) => string
  /** 주문은 확인 창까지만 연다. 읽어 줄 말을 돌려주고, 새 요청에 밀렸으면 null */
  order: (response: AgentResponse, transcript: string) => Promise<string | null>
  ended: (error?: string) => void
  blocked: (value: boolean) => void
}

/** AI 서버의 /__jay/voice/events가 보내는 이벤트 (ai 레포 README의 WebSocket 이벤트 순서) */
type Turn = {
  type: string
  text?: string
  request_id?: string
  delegation_id?: string | null
  repeat?: boolean
  action?: { type: string } | null
  answer?: string
}

export function liveError(error?: { code?: string; message?: string }) {
  if (error?.code === 'missing_scope') {
    // 오류 원문에는 계정 정보가 포함될 수 있어 누락된 권한 이름만 표시한다.
    const scopes = error.message?.match(/\bapi\.[a-z0-9_.:-]+/gi)?.map(s => s.replace(/\.$/, ''))
    return 'OpenAI 키·프로젝트 권한 부족 · ' + (scopes?.join(', ') || 'missing_scope')
  }
  return 'GPT-Live에서 음성 요청을 처리하지 못했어요.'
}

export async function voiceSession(signal: AbortSignal, sdp?: string): Promise<{ limit: number; sdp?: string }> {
  const response = await fetch('/__jay/voice', {
    method: sdp ? 'POST' : 'GET',
    headers: { 'X-Jay-Voice': '1', 'Content-Type': 'application/sdp' },
    body: sdp,
    signal,
  })
  const data = await response.json().catch(() => {
    throw Error('AI 음성 서버 연결을 확인해 주세요.')
  })
  if (!response.ok || !data.limit || (sdp && !data.sdp)) throw Error(data.error ?? '로컬 음성 서버를 확인해 주세요.')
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
  let started = false
  let lastResult = ''
  let limit: ReturnType<typeof setTimeout>
  const timeout = setTimeout(() => stop('음성 연결 시간이 초과됐어요.'), 45000)
  let events: WebSocket | undefined

  // 이 연결에서 마지막으로 시작한 요청. taken이면 답을 이미 받았다
  let request = { id: '', taken: true }
  const seen = new Set<string>()

  function handleTurn(message: Turn) {
    if (signal.aborted || !started || channel?.readyState !== 'open') return
    const { type, text, request_id: requestId, delegation_id: delegation, repeat, action } = message
    // 시작과 취소 이벤트에는 text가 없다
    if (type === 'request_started') {
      if (!requestId || seen.has(requestId)) return
      seen.add(requestId)
      request = { id: requestId, taken: false }
      return ui.started(requestId)
    }
    if (type === 'request_cancelled') {
      if (!requestId || requestId !== request.id) return
      request.taken = true
      return dropRequest(requestId)
    }
    if (!text) return
    if (type === 'caption') return ui.caption(text)
    if (type !== 'command') return
    // 다시 듣기에는 요청 ID가 없다. 직전 안내만 읽고 아무것도 하지 않는다
    if (repeat) return say(lastResult || '아직 안내한 결과가 없어요.', delegation)
    // 마지막 요청의 첫 답만 받는다. 요청 ID를 보내지 않던 AI 서버의 차트 답은 그대로 받는다
    if (requestId !== undefined) {
      if (requestId !== request.id || request.taken) return
      request.taken = true
    }
    if (action?.type === 'open_order_review') {
      const response = readAgentResponse(message, request.id)
      if (response) return void order(response, text, delegation)
    }
    let content = '다시 말씀해 주세요.'
    if (action?.type === 'update_chart') content = ui.command(text, action as ChartAction)
    else if (typeof message.answer === 'string') content = message.answer
    lastResult = content
    say(content, delegation)
  }

  async function order(response: AgentResponse, transcript: string, delegation?: string | null) {
    const content = await ui.order(response, transcript).catch(() => '주문 확인을 열지 못했어요.')
    // 초안을 만드는 동안 새로 말했거나 연결을 끝냈으면 안내하지 않는다
    if (content === null || response.request_id !== request.id) return
    lastResult = content
    if (!signal.aborted) say(content, delegation)
  }

  function say(content: string, delegation?: string | null) {
    ui.caption(content)
    try {
      channel!.send(JSON.stringify({ type: 'session.commentary.append', event_id: crypto.randomUUID(), delegation_id: delegation, content }))
    } catch { stop('음성 응답을 전달하지 못했어요.') }
  }

  function connectEvents() {
    return new Promise<void>((resolve, reject) => {
      const socket = new WebSocket('/__jay/voice/events')
      events = socket
      const lost = () => {
        reject(Error('AI 음성 서버 연결을 확인해 주세요.'))
        stop('AI 음성 서버 연결이 끊겼어요.')
      }
      socket.onopen = () => resolve()
      socket.onerror = socket.onclose = lost
      socket.onmessage = ({ data }) => {
        try { handleTurn(JSON.parse(data)) }
        catch { stop('음성 명령을 처리하지 못했어요.') }
      }
    })
  }

  function stop(error?: string) {
    if (signal.aborted) return
    abort.abort()
    // 만들던 주문 초안도 그만둔다. 이미 뜬 확인 창은 사람이 닫는다
    if (request.id) dropRequest(request.id)
    clearTimeout(timeout)
    clearTimeout(limit)
    events?.close()
    mic?.getTracks().forEach(track => track.stop())
    audio.pause()
    audio.srcObject = null
    if (channel?.readyState === 'open') {
      try { channel.send(JSON.stringify({ type: 'session.close' })) } catch { /* 이미 끊긴 연결 */ }
    }
    channel?.close()
    pc?.close()
    ui.ended(error)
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
          clearTimeout(timeout)
          ui.ready(deadline)
        } else if (event.type === 'session.closed') stop('음성 세션이 종료됐어요.')
        else if (event.type === 'session.error' || event.type === 'error') stop(liveError(event.error ?? event))
        else if (started && (event.type === 'session.input_transcript.delta' || event.type === 'session.delegation.created')) {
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
    await connectEvents()
    signal.throwIfAborted()
    const start = Date.now()
    const answer = await voiceSession(signal, pc.localDescription!.sdp)
    signal.throwIfAborted()
    deadline = start + answer.limit * 1000
    limit = setTimeout(() => stop('제한 시간에 도달해 마이크를 껐어요.'), Math.max(0, deadline - Date.now()))
    await pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp })
  }

  window.addEventListener('pagehide', () => stop(), { signal })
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
