import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AgentResponse } from '../agent/api'
import type { ChartAction } from '../chat/voiceChart'
import { startLive, voiceSession, type ScreenResult } from './live'
import './voice.css'

type Props = {
  started: (requestId: string) => void
  command: (text: string, action: ChartAction) => ScreenResult
  order: (response: AgentResponse, transcript: string) => Promise<ScreenResult>
  close: () => void
  undo?: () => string
}

export function VoiceBar({ started, command, order, close, undo }: Props) {
  const [phase, setPhase] = useState<'check' | 'idle' | 'connecting' | 'live' | 'error'>('check')
  const [caption, setCaption] = useState('음성 설정 확인 중…')
  const [blocked, setBlocked] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [deadline, setDeadline] = useState(0)
  const session = useRef<ReturnType<typeof startLive> | null>(null)
  // 연결은 한 번 열어 두고, 부를 때마다 지금 화면의 함수를 쓴다
  const latest = useRef({ started, command, order })
  useLayoutEffect(() => { latest.current = { started, command, order } })

  useEffect(() => {
    const check = new AbortController()
    voiceSession(check.signal).then(({ limit }) => {
      if (check.signal.aborted) return
      setCaption('OpenAI로 음성 전송 · 유료 · 최대 ' + limit + '초')
      setPhase('idle')
    }).catch(error => {
      if (check.signal.aborted) return
      setCaption(error.name === 'Error' ? error.message : '음성 서버 연결을 확인해 주세요.')
      setPhase('error')
    })
    return () => {
      check.abort()
      session.current?.stop()
    }
  }, [])

  useEffect(() => {
    if (!deadline) return
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
    tick()
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [deadline])

  function start() {
    if (session.current) return
    setPhase('connecting')
    setCaption('마이크와 GPT-Live 연결 중…')
    session.current = startLive({
      ready(end) {
        setDeadline(end)
        setPhase('live')
        setCaption('“하이닉스 주봉 보여주고 RSI 켜 줘”')
      },
      started: (id) => latest.current.started(id),
      command: (text, action) => latest.current.command(text, action),
      order: (response, transcript) => latest.current.order(response, transcript),
      caption: setCaption,
      blocked: setBlocked,
      ended(error) {
        session.current = null
        setDeadline(0)
        setBlocked(false)
        if (error) {
          setCaption(error)
          setPhase('idle')
        }
      },
    })
  }

  const active = phase === 'connecting' || phase === 'live'
  return (
    <div className="voice-bar">
      <div role="status">
        <strong>{phase === 'live' ? '듣는 중 · ' + seconds + '초 남음' : 'GPT-Live · 차트와 주문 확인'}</strong>
        <span title={caption}>{caption}</span>
      </div>
      {blocked && <button type="button" onClick={() => session.current?.play()}>소리 켜기</button>}
      {phase === 'idle' && <button type="button" className="send" onClick={start}>마이크 켜기</button>}
      {undo && <button type="button" onClick={() => setCaption(undo())}>되돌리기</button>}
      <button type="button" className={active ? 'voice-end' : ''} onClick={() => { session.current?.stop(); close() }}>
        {active ? '종료' : '닫기'}
      </button>
    </div>
  )
}
