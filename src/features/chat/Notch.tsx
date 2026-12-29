// 위쪽 가운데에서 펼치는 AI 대화창. 마우스를 올리면 살짝, 누르면 크게 펼치고, 크게 펼친 것은 밖을 누르거나
// 접기·Esc로만 닫는다. 화면은 controls로만 바꾸고 AI가 바꾼 것은 되돌릴 수 있다. 주문 함수는 부르지 않는다
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { sideScroll } from '../../shared/ui/sideScroll'
import { VoiceBar } from '../voice/VoiceBar'
import { voiceChart, type ChartAction } from './voiceChart'
import { before, changed, respond, type Answer } from './commands'
import { countUse, LIMIT, loadChats, saveChats, usedToday } from './history'
import './Notch.css'
import { PastChats } from './PastChats'
import { nameOf } from './stocks'
import { Talk } from './Talk'
import type { Action, Chat, Controls, Message, Reply, Screen, View } from './types'

type Mode = '' | 'peek' | 'msg' | 'open' | 'voice'
type Step = { before: Partial<View>; after: Partial<View> }

/** 되돌리기 단추가 위 줄에 남는 시간 */
const UNDO_FOR = 2 * 60 * 1000

const HOME_ASKS = ['삼성전자 보여줘', '내 계좌 어때?', '성과 리포트 보여줘', '어두운 화면으로 바꿔줘', '예수금 얼마 있어?', '브리핑 열어줘']
const ASKS: Record<Screen, string[]> = {
  home: HOME_ASKS,
  account: ['예수금 얼마 있어?', '보유 종목 알려줘', '성과 리포트 보여줘', '포트폴리오 점검해줘', '행동 로그 보여줘', '밝은 화면으로 바꿔줘'],
  briefing: ['삼성전자 얼마야?', '내 계좌 어때?', '홈으로 가줘', '어두운 화면으로 바꿔줘'],
  my: HOME_ASKS,
  mypage: HOME_ASKS,
  settings: ['어두운 화면으로 바꿔줘', '밝은 화면으로 바꿔줘', '시스템 설정 따라 해줘', '홈으로 가줘'],
  stock: ['일봉으로 바꾸고 20일선 넣어줘', 'RSI 보여줘', '주봉으로 바꿔줘', '볼린저밴드랑 MACD 보여줘', '지표 다 꺼줘', 'SK하이닉스 보여줘', '창 닫아줘'],
}

export function Notch({ controls, owner }: { controls: Controls; owner?: number }) {
  const [mode, setMode] = useState<Mode>('')
  const [chats, setChats] = useState(() => loadChats(owner))
  const [currentId, setCurrentId] = useState<string | null>(null)
  // 펼칠 때의 화면. 제목과 추천 말에 쓴다
  const [view, setView] = useState<View>(controls.read)
  const [draft, setDraft] = useState('')
  const [find, setFind] = useState('')
  const [used, setUsed] = useState(usedToday)
  const [done, setDone] = useState<Step[]>([])
  const [undone, setUndone] = useState<Step[]>([])
  const [undoUntil, setUndoUntil] = useState(0)
  const [focus, setFocus] = useState<{ on: 'input' | 'find' }>()
  // 답 띠 위에 마우스가 있어 닫기를 미룬 횟수
  const [linger, setLinger] = useState(0)

  const root = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const finder = useRef<HTMLInputElement>(null)
  const leaving = useRef(0)
  const peekedAt = useRef(0)
  const movedOver = useRef(false)

  const messages = chats.find((chat) => chat.id === currentId)?.messages ?? []
  const last = messages.at(-1)
  // 골라야 하는 답은 저절로 닫지 않는다
  const waiting = !!last?.actions?.some((action) => action.kind === 'ask')
  const turn = `${currentId}:${messages.length}`
  const name = view.screen === 'stock' ? nameOf(view.symbol) : ''

  const show = (next: Mode) => {
    if (next === 'peek' || next === 'open') {
      setView(controls.read())
      setUsed(usedToday())
    }
    if (next === 'msg') {
      movedOver.current = false
      setLinger(0)
    }
    setMode(next)
  }
  const open = () => {
    show('open')
    setFocus({ on: 'input' })
  }

  const add = (now: View, said: Message[]) => {
    const at = Date.now()
    const found = chats.find((chat) => chat.id === currentId)
    const chat: Chat = found
      ? { ...found, at, messages: [...found.messages, ...said] }
      : { id: `c${at.toString(36)}`, at, symbol: now.screen === 'stock' ? now.symbol : undefined, messages: said }
    const next = [chat, ...chats.filter((other) => other.id !== chat.id)]
    setChats(next)
    saveChats(next, owner)
    setCurrentId(chat.id)
  }

  const apply = (now: View, change?: Partial<View>) => {
    const real = changed(now, change)
    if (!real) return false
    controls.apply(real)
    setDone([...done, { before: before(now, real), after: real }].slice(-30))
    setUndone([])
    setUndoUntil(Date.now() + UNDO_FOR)
    return true
  }

  const stepBack = (redo: boolean): Reply => {
    const step = (redo ? undone : done).at(-1)
    if (!step) return { text: '되돌릴 것이 없어요.', failed: true }
    controls.apply(redo ? step.after : step.before)
    setDone(redo ? [...done, step] : done.slice(0, -1))
    setUndone(redo ? undone.slice(0, -1) : [...undone, step])
    if (redo) setUndoUntil(Date.now() + UNDO_FOR)
    return redo
      ? { text: '다시 바꿨어요.', actions: [{ label: '되돌리기', kind: 'undo' }] }
      : { text: '바꾸기 전으로 되돌렸어요.', actions: [{ label: '다시 바꾸기', kind: 'redo' }] }
  }

  const run = (text: string, voice?: ChartAction) => {
    // 모달이 뒤쪽 클릭을 막아도 이미 연결된 음성 명령은 계속 들어온다.
    if (voice && document.querySelector('dialog[open]')) return '주문 확인 창을 닫은 뒤 다시 말씀해 주세요.'
    const now = controls.read()
    let answer: Answer = { reply: { text: `오늘 쓸 수 있는 ${LIMIT}번을 모두 썼어요.\n시세와 주문은 그대로 쓸 수 있어요.`, failed: true } }
    if (usedToday() < LIMIT) {
      setUsed(countUse())
      answer = voice ? voiceChart(voice, now, text) : respond(text, now)
    }
    let reply = answer.back ? stepBack(answer.back === 'redo') : answer.reply
    if (!answer.back && apply(now, answer.change)) reply = { ...reply, actions: [{ label: '되돌리기', kind: 'undo' }, ...(reply.actions ?? [])] }
    add(now, [{ text, me: true }, reply])
    if (answer.past) {
      show('open')
      setFocus({ on: 'find' })
      return reply.text
    }
    setView({ ...now, ...answer.change })
    if (mode !== 'open' && !voice) show('msg')
    return reply.text
  }

  const applyHistory = (redo: boolean) => {
    const now = controls.read()
    const reply = stepBack(redo)
    add(now, [reply])
    return reply.text
  }

  const act = (action: Action) => {
    if (action.kind === 'ask') return run(action.text)
    // 단추로 고른 것은 사람이 한 일이라 되돌리기에 쌓지 않는다. 바뀐 화면이 보이게 접는다
    if (action.kind === 'apply') {
      controls.apply(action.change)
      return show('')
    }
    applyHistory(action.kind === 'redo')
    if (mode !== 'open') show('msg')
  }

  const remove = (id: string) => {
    const next = chats.filter((chat) => chat.id !== id)
    setChats(next)
    saveChats(next, owner)
    if (id === currentId) setCurrentId(null)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const text = draft.trim()
    setDraft('')
    if (text) run(text)
  }

  const enter = () => {
    clearTimeout(leaving.current)
    if (mode) return
    peekedAt.current = performance.now()
    show('peek')
  }
  // 마우스를 내리면 닫는다. 크게 펼친 것, 적던 글이 있는 것, 골라야 하는 답은 둔다. 80ms는 가장자리를 스쳐도 깜빡이지 않는 틈
  const leave = (event: MouseEvent) => {
    if (!mode || mode === 'voice' || mode === 'open' || event.buttons || (mode === 'msg' && (waiting || !movedOver.current))) return
    leaving.current = window.setTimeout(() => {
      if (input.current?.value || (mode === 'peek' && document.activeElement === input.current)) return
      setMode('')
    }, 80)
  }
  // 펼쳐지는 0.3초 사이의 누름은 아래 칸이 마우스 밑을 지나가는 중이라, 접힌 창을 누른 것으로 본다
  const early = (event: MouseEvent) => {
    if (mode !== 'peek' || performance.now() - peekedAt.current > 320) return
    event.preventDefault()
    event.stopPropagation()
    open()
  }

  useEffect(() => {
    if (!mode || mode === 'voice') return
    const away = (event: PointerEvent) => {
      if (!root.current!.contains(event.target as Node)) setMode('')
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [mode])

  // Esc는 상세 창보다 먼저 받아서 대화창만 닫고, /는 대화창의 적는 칸으로 간다
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing || document.querySelector('dialog[open]')) return
      if (event.key === 'Escape' && mode) {
        event.preventDefault()
        setMode('')
      } else if (mode !== 'voice' && event.key === '/' && !event.ctrlKey && !event.metaKey && !(event.target as HTMLElement).closest('input, textarea, select')) {
        event.preventDefault()
        if (mode !== 'open') show('peek')
        setFocus({ on: 'input' })
      }
    }
    addEventListener('keydown', onKey, true)
    return () => removeEventListener('keydown', onKey, true)
  })

  useEffect(() => {
    if (focus) (focus.on === 'find' ? finder : input).current?.focus()
  }, [focus])

  useLayoutEffect(() => {
    body.current!.scrollTop = body.current!.scrollHeight
  }, [mode, turn])

  // 답 띠는 6.5초 뒤에 닫고, 그때 마우스가 올라가 있으면 조금 뒤에 다시 본다
  useEffect(() => {
    if (mode !== 'msg' || waiting) return
    const timer = setTimeout(
      () => {
        if (root.current!.matches(':hover')) setLinger((n) => n + 1)
        else setMode('')
      },
      linger ? 900 : 6500,
    )
    return () => clearTimeout(timer)
  }, [mode, turn, linger, waiting])

  useEffect(() => {
    if (!undoUntil) return
    const timer = setTimeout(() => setUndoUntil(0), undoUntil - Date.now())
    return () => clearTimeout(timer)
  }, [undoUntil])

  const [first, second] = (last?.text ?? '').split('\n')
  const detail =
    second ?? (last?.rows ? last.rows.slice(0, 3).map(([label, value]) => `${label} ${value}`).join(', ') : (last?.note ?? '누르면 대화 전체를 볼 수 있어요'))
  const bandActions = (last?.actions ?? []).slice(0, waiting ? 4 : 2)

  return (
    <div
      ref={root}
      className="notch"
      data-s={mode}
      onMouseEnter={enter}
      onMouseMove={() => {
        if (mode === 'msg') movedOver.current = true
      }}
      onMouseLeave={leave}
      onClickCapture={early}
    >
      {mode === 'voice' && (
        <VoiceBar command={run} close={open} undo={done.length ? () => applyHistory(false) : undefined} />
      )}
      <div className="notch-bar" inert={mode === 'msg' || mode === 'voice'}>
        <span className="wave" aria-hidden="true">
          <b />
          <b />
          <b />
          <b />
        </span>
        <button type="button" className="notch-title" onClick={open}>
          {mode === 'open' ? (name ? `AI 대화, ${name}` : 'AI 대화') : 'AI에게 말하기'}
        </button>
        {done.length > 0 && undoUntil > 0 && (
          <button type="button" className="notch-undo" onClick={() => act({ label: '되돌리기', kind: 'undo' })}>
            되돌리기
          </button>
        )}
        {mode === 'open' && (
          <button type="button" className="notch-close" onClick={() => setMode('')}>
            접기
          </button>
        )}
      </div>
      <aside className="notch-side" aria-label="지난 대화" inert={mode !== 'open'}>
        <PastChats
          chats={chats}
          currentId={currentId}
          used={used}
          find={find}
          findRef={finder}
          onFind={setFind}
          onNew={() => {
            setCurrentId(null)
            setFocus({ on: 'input' })
          }}
          onPick={setCurrentId}
          onDelete={remove}
        />
      </aside>
      <div className="notch-msg" role="status" inert={mode !== 'msg'}>
        {mode === 'msg' && last && (
          <>
            <button type="button" className="notch-answer" onClick={open}>
              <b>{first}</b>
              <small>{detail}</small>
            </button>
            <span>
              {bandActions.map((action) => (
                <button key={action.label} type="button" onClick={() => act(action)}>
                  {action.label}
                </button>
              ))}
              {!bandActions.length && (
                <button type="button" onClick={open}>
                  자세히
                </button>
              )}
            </span>
          </>
        )}
      </div>
      <div ref={body} className="notch-body" inert={mode !== 'open'}>
        <Talk
          messages={messages}
          hello={`${name ? `${name}에 대해` : '궁금한 것을'} 물어보거나, 화면을 바꿔 달라고 해 보세요.`}
          onAct={act}
        />
      </div>
      <div className="notch-foot" inert={mode !== 'peek' && mode !== 'open'}>
        <div className="notch-asks" ref={sideScroll}>
          {ASKS[view.screen].slice(0, mode === 'open' ? undefined : 4).map((text) => (
            <button key={text} type="button" onClick={() => run(text)}>
              {text}
            </button>
          ))}
        </div>
        <form onSubmit={submit}>
          <input
            ref={input}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="차트나 화면에 대해 물어보세요"
            aria-label="AI에게 말하기"
            autoComplete="off"
          />
          {import.meta.env.DEV && (
            <button type="button" className="voice-toggle" onClick={() => show('voice')} aria-label="음성 차트 열기">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <rect x="9" y="2" width="6" height="12" rx="3" />
                <path d="M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6" />
              </svg>
              음성
            </button>
          )}
          <button type="submit" className="send">
            보내기
          </button>
        </form>
      </div>
    </div>
  )
}
