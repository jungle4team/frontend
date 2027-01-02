// 위쪽 가운데에서 펼치는 AI 대화창. 마우스를 올리면 살짝, 누르면 크게 펼치고, 크게 펼친 것은 밖을 누르거나
// 접기·Esc로만 닫는다. 화면은 controls로만 바꾸고 AI가 바꾼 것은 되돌릴 수 있다.
// 주문 조건은 AI 서버가 읽고, 화면은 확인 창까지만 연다. 주문 함수는 부르지 않는다
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { sideScroll } from '../../shared/ui/sideScroll'
import { cancelRequests, handleResponse, trackRequest } from '../agent/actions'
import { askAgent, type AgentResponse, type AgentResult } from '../agent/api'
import type { ScreenResult } from '../voice/live'
import { VoiceBar } from '../voice/VoiceBar'
import { before, changed, forAgent, respond, type Answer } from './commands'
import { voiceChart, type ChartAction } from './voiceChart'
import { workspaceRequest } from '../workspace/workspaceRequest'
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

const OVER_LIMIT = `오늘 쓸 수 있는 ${LIMIT}번을 모두 썼어요.\n시세와 주문은 그대로 쓸 수 있어요.`

/** AI 서버의 답을 못 쓰는 까닭. 서버가 없으면 정해 둔 규칙의 답에 덧붙인다 */
const NO_AGENT: Record<Exclude<Extract<AgentResult, { ok: false }>['reason'], 'unreachable' | 'stopped'>, string> = {
  timeout: 'AI 서버의 답이 늦어 멈췄어요. 다시 말해 주세요.',
  rejected: 'AI 서버가 이 말을 받지 못했어요. 더 짧게 말해 주세요.',
  invalid: 'AI 서버의 답을 읽지 못했어요.',
}

const HOME_ASKS = ['삼성전자 보여줘', '내 계좌 어때?', '보유 종목 알려줘', '어두운 화면으로 바꿔줘', '예수금 얼마 있어?', '주문 내역 보여줘']
const ASKS: Record<Screen, string[]> = {
  home: HOME_ASKS,
  briefing: ['홈으로 가줘', '내 계좌 보여줘', '내 탭으로 가줘'],
  account: ['예수금 얼마 있어?', '보유 종목 알려줘', '주문 내역 보여줘', '홈으로 가줘', '밝은 화면으로 바꿔줘'],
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
  // 지금 AI 답을 기다리는 요청. 새 말을 하면 멈춘다
  const asking = useRef<{ stop: AbortController; chat: string; id: string } | null>(null)

  const messages = chats.find((chat) => chat.id === currentId)?.messages ?? []
  const last = messages.at(-1)
  // 골라야 하는 답과 기다리는 중인 답은 저절로 닫지 않는다
  const waiting = !!last?.pending || !!last?.actions?.some((action) => action.kind === 'ask')
  const turn = `${currentId}:${messages.length}:${last?.pending ?? ''}`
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

  useEffect(() => saveChats(chats, owner), [chats, owner])

  /** 지금 대화에 덧붙이고 그 대화의 id를 돌려준다 */
  const add = (now: View, said: Message[]) => {
    const at = Date.now()
    // 대화 id는 AI 서버의 conversation_id가 되므로 다른 사람과 겹치지 않게 한다
    const id = chats.find((chat) => chat.id === currentId)?.id ?? `c${at.toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    setChats((prev) => {
      const found = prev.find((chat) => chat.id === id)
      const chat: Chat = found
        ? { ...found, at, messages: [...found.messages, ...said] }
        : { id, at, symbol: now.screen === 'stock' ? now.symbol : undefined, messages: said }
      return [chat, ...prev.filter((other) => other.id !== id)]
    })
    setCurrentId(id)
    return id
  }

  /** 기다리던 자리에 답을 넣는다. 그사이 대화를 지웠으면 버린다 */
  const settle = (chat: string, id: string, ...said: Message[]) =>
    setChats((prev) =>
      prev.map((item) => (item.id === chat ? { ...item, messages: item.messages.flatMap((message) => (message.pending === id ? said : [message])) } : item)),
    )

  const stopAsking = () => {
    cancelRequests()
    const now = asking.current
    if (!now) return
    asking.current = null
    now.stop.abort()
    settle(now.chat, now.id, { text: '새로 말해서 앞의 요청은 멈췄어요.' })
  }

  // 대화창이 없어지면(로그아웃 등) 늦게 온 답이 화면을 바꾸지 못하게 한다
  useEffect(
    () => () => {
      cancelRequests()
      asking.current?.stop.abort()
    },
    [],
  )

  // 답이 왔을 때. 크게 펼쳐 두었으면 그대로 두고, 되물은 것은 바로 적을 수 있게 펼친다
  const answered = (asks: boolean) => {
    movedOver.current = false
    setLinger(0)
    if (asks) {
      setMode('open')
      setFocus({ on: 'input' })
    } else {
      setMode((now) => (now === 'open' ? now : 'msg'))
    }
  }

  const ask = async (text: string, now: View, local: Answer) => {
    const id = crypto.randomUUID()
    const chat = add(now, [{ text, me: true }, { text: '확인하고 있어요', pending: id }])
    const stop = new AbortController()
    asking.current = { stop, chat, id }
    trackRequest(id)
    setView(now)
    if (mode !== 'open') show('msg')

    const result = await askAgent({ request_id: id, conversation_id: chat, input_type: 'text', text }, stop.signal)
    if (asking.current?.id !== id) return
    asking.current = null

    if (!result.ok) {
      if (result.reason === 'stopped') return
      if (result.reason !== 'unreachable') {
        settle(chat, id, { text: NO_AGENT[result.reason], failed: true })
        return answered(false)
      }
      // AI 서버가 없으면 정해 둔 규칙으로 답한다. 주문은 열지 않는다
      let reply = local.reply
      if (!local.back && apply(now, local.change)) reply = { ...reply, actions: [{ label: '되돌리기', kind: 'undo' }, ...(reply.actions ?? [])] }
      settle(chat, id, { ...reply, note: 'AI 서버에 연결되지 않아 정해 둔 말로만 답해요.' })
      return answered(false)
    }

    const { response } = result
    const asks = response.status === 'needs_clarification'
    settle(chat, id, { text: response.answer, asks: asks || undefined, failed: response.status === 'error' || undefined })
    answered(asks)
    const outcome = await handleResponse(response, text)
    if (outcome.kind === 'failed') {
      setChats((prev) =>
        prev.map((item) => (item.id === chat ? { ...item, messages: [...item.messages, { text: outcome.message, failed: true }] } : item)),
      )
      answered(false)
    }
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

  const run = (text: string, voice?: ChartAction): Reply => {
    // 모달이 뒤쪽 클릭을 막아도 이미 연결된 음성 명령은 계속 들어온다.
    if (voice && document.querySelector('dialog[open]')) return { text: '주문 확인 창을 닫은 뒤 다시 말씀해 주세요.', failed: true }
    const now = controls.read()
    const asked = !!last?.asks
    stopAsking()
    let answer: Answer = { reply: { text: OVER_LIMIT, failed: true } }
    if (usedToday() < LIMIT) {
      setUsed(countUse())
      const layout = voice ? null : workspaceRequest(text, () => owner !== undefined && !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], .my-page[data-editing]'))
      if (!layout) {
        answer = voice ? voiceChart(voice, now, text) : respond(text, now)
        if (!voice && forAgent(text, now, asked)) {
          void ask(text, now, answer)
          return { text: '' }
        }
      } else if (!layout.ok) {
        answer = { reply: { text: layout.message, failed: true } }
      } else {
        if (now.screen !== 'my') controls.apply({ screen: 'my' })
        answer = { reply: { text: '내 탭에 적용했어요.' } }
      }
    }
    let reply = answer.back ? stepBack(answer.back === 'redo') : answer.reply
    if (!answer.back && apply(now, answer.change)) reply = { ...reply, actions: [{ label: '되돌리기', kind: 'undo' }, ...(reply.actions ?? [])] }
    add(now, [{ text, me: true }, reply])
    if (answer.past) {
      show('open')
      setFocus({ on: 'find' })
      return reply
    }
    setView({ ...now, ...answer.change })
    if (mode !== 'open' && !voice) show('msg')
    return reply
  }

  const voiceCommand = (text: string, action: ChartAction): ScreenResult => {
    const reply = run(text, action)
    return { status: reply.failed ? 'failed' : 'applied', message: reply.text }
  }

  // 음성은 마이크가 켜진 막대를 그대로 두고 대화 기록에만 남긴다
  const voiceStarted = (requestId: string) => {
    stopAsking()
    trackRequest(requestId)
  }

  const voiceOrder = async (response: AgentResponse, transcript: string): Promise<ScreenResult> => {
    const id = response.request_id
    const chat = add(controls.read(), [{ text: transcript, me: true }, { text: '확인하고 있어요', pending: id }])
    const done = (message: string, failed?: boolean): ScreenResult => {
      settle(chat, id, { text: message, failed })
      if (!failed) return { status: 'applied', message }
      // 못 연 까닭에는 팔 수 있는 수량 같은 계좌 값이 들어 있을 수 있다. 숫자가 있으면 화면에만 적고 AI 서버로 보내지 않는다
      return { status: 'failed', message, spoken: /\d/.test(message) ? '주문 확인을 열지 못했어요. 까닭은 화면에 적어 두었어요.' : undefined }
    }
    // 떠 있는 확인 창의 조건을 바꾸지 않는다. 누르려던 주문이 다른 주문이 되면 안 된다
    if (document.querySelector('dialog[open]')) return done('주문 확인 창을 닫은 뒤 다시 말씀해 주세요.', true)
    if (usedToday() >= LIMIT) return done(OVER_LIMIT, true)
    setUsed(countUse())
    const outcome = await handleResponse(response, transcript)
    if (outcome.kind === 'failed') return done(outcome.message, true)
    if (outcome.kind !== 'skipped') return done(response.answer)
    done('이 요청은 멈췄어요.')
    return { status: 'skipped' }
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
    if (asking.current?.chat === id) stopAsking()
    setChats((prev) => prev.filter((chat) => chat.id !== id))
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
        <VoiceBar started={voiceStarted} command={voiceCommand} order={voiceOrder} close={open} undo={done.length ? () => applyHistory(false) : undefined} />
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
            <button type="button" className="voice-toggle" onClick={() => show('voice')} aria-label="음성으로 말하기">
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
