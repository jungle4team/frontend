import { Fragment, type Ref } from 'react'
import { LIMIT, when } from './history'
import { nameOf } from './stocks'
import type { Chat } from './types'

type Props = {
  chats: Chat[]
  currentId: string | null
  used: number
  find: string
  findRef: Ref<HTMLInputElement>
  onFind: (text: string) => void
  onNew: () => void
  onPick: (id: string) => void
  onDelete: (id: string) => void
}

/** 왼쪽 칸. 새 대화, 지난 대화 찾기, 날짜별 목록, 오늘 쓴 횟수 */
export function PastChats({ chats, currentId, used, find, findRef, onFind, onNew, onPick, onDelete }: Props) {
  const word = find.trim()
  const list = chats.filter(
    (chat) => !word || chat.messages.some((message) => message.text.includes(word)) || (chat.symbol && nameOf(chat.symbol).includes(word)),
  )

  return (
    <>
      <button type="button" className="notch-new" onClick={onNew}>
        새 대화
      </button>
      <input
        ref={findRef}
        className="notch-find"
        value={find}
        onChange={(event) => onFind(event.target.value)}
        placeholder="지난 대화에서 찾기"
        aria-label="지난 대화에서 찾기"
        autoComplete="off"
      />
      <div className="notch-list">
        <ul className="past">
          {list.map((chat, i) => {
            const [day, time] = when(chat.at)
            return (
              <Fragment key={chat.id}>
                {(i === 0 || when(list[i - 1].at)[0] !== day) && <li className="day">{day}</li>}
                <li>
                  <button type="button" aria-current={chat.id === currentId} onClick={() => onPick(chat.id)}>
                    <b>{(chat.messages.find((message) => message.me) ?? chat.messages[0])?.text}</b>
                    <span>{chat.symbol ? `${nameOf(chat.symbol)}, ${time}` : time}</span>
                  </button>
                  <button type="button" className="x" aria-label="이 대화 지우기" onClick={() => onDelete(chat.id)}>
                    ×
                  </button>
                </li>
              </Fragment>
            )
          })}
          {!list.length && <li className="none">{word ? '찾는 대화가 없어요' : '아직 대화가 없어요'}</li>}
        </ul>
      </div>
      <small className="notch-use" title="오늘 AI를 쓴 횟수예요. 한도는 예시예요">
        오늘 {used} / {LIMIT}번
      </small>
    </>
  )
}
