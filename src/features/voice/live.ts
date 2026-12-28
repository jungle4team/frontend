import { chartTurns, repeatRequest } from './turns'

type UI = {
  ready: (deadline: number) => void
  caption: (text: string) => void
  command: (text: string) => string
  ended: (error?: string) => void
  blocked: (value: boolean) => void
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
  const data = await response.json()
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

/** 한 번의 클릭으로 시작한 세션에만 마이크와 전사 버퍼를 묶는다. */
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
  const turns = chartTurns(ui.caption, (text, id) => {
    if (signal.aborted || !started || channel?.readyState !== 'open') return
    const repeat = repeatRequest(text)
    const content = repeat ? lastResult || '아직 안내한 차트 결과가 없어요.' : ui.command(text)
    if (!repeat) lastResult = content
    ui.caption(content)
    try {
      channel.send(JSON.stringify({ type: 'session.commentary.append', event_id: crypto.randomUUID(), delegation_id: id, content }))
    } catch { stop('음성 응답을 전달하지 못했어요.') }
  })

  function stop(error?: string) {
    if (signal.aborted) return
    abort.abort()
    clearTimeout(timeout)
    clearTimeout(limit)
    turns.close()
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
        else if (started) turns.accept(event)
      } catch { stop('음성 이벤트를 읽지 못했어요.') }
    }
    await pc.setLocalDescription(await pc.createOffer())
    signal.throwIfAborted()
    await gatherIce(pc, signal)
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
