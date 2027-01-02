import type { Action, Message } from './types'

type Props = { messages: Message[]; hello: string; onAct: (action: Action) => void }

/** 주고받은 말. 단추는 마지막 답에만 눌리게 둔다 */
export function Talk({ messages, hello, onAct }: Props) {
  if (!messages.length)
    return (
      <div className="talk">
        <div className="bubble">
          <p>{hello}</p>
          <small>주문은 확인 창까지만 열어요. 매수·매도는 직접 눌러 주세요.</small>
        </div>
      </div>
    )

  return (
    <div className="talk">
      {messages.map((message, i) => (
        <Bubble key={i} message={message} onAct={i === messages.length - 1 ? onAct : undefined} />
      ))}
    </div>
  )
}

function Bubble({ message, onAct }: { message: Message; onAct?: (action: Action) => void }) {
  if (message.me) return <div className="bubble me">{message.text}</div>

  return (
    <div className="bubble">
      <p>{message.text}</p>
      {message.rows && (
        <dl className={message.rows.some(([, value]) => value.length > 24) ? 'long' : undefined}>
          {message.rows.map(([label, value, tone], i) => (
            <div key={i}>
              <dt>{label}</dt>
              <dd className={tone || undefined}>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {message.note && <small>{message.note}</small>}
      {onAct && message.actions && (
        <div className="bubble-acts">
          {message.actions.map((action) => (
            <button key={action.label} type="button" onClick={() => onAct(action)}>
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
