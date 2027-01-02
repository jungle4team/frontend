// 블록 목록의 '블록 모음' 묶음과, 블록을 골라 내 모음을 만드는 칸
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { SureButton } from '../../shared/ui/SureButton'
import { Icon } from '../../shared/ui/Icon'
import { insertSet } from './edit'
import { TRASH } from './icons'
import type { Item } from './layout'
import { kindOf, SETS, type BlockSet } from './sets'
import { NAME_LENGTH } from './tabs'
import './Sets.css'

export type SetActions = {
  /** 내가 저장한 것 */
  own: BlockSet[]
  /** 방금 저장한 것 */
  fresh: string
  onInsert: (set: BlockSet) => void
  onDrop: (id: string) => void
  /** 고르는 중이면 고른 수 */
  picked: number | null
  onPicking: (on: boolean) => void
  onSave: (name: string) => void
}

type ListProps = {
  items: Item[]
  sets: SetActions
  /** 블록 찾기에 적은 말 */
  word: string
  open: boolean
  onToggle: (open: boolean) => void
}

export function SetList({ items, sets, word, open, onToggle }: ListProps) {
  const box = useRef<HTMLDetailsElement>(null)
  const { own, fresh } = sets
  const shown = [...own, ...SETS].filter((set) => `블록 모음 ${set.name} ${set.about ?? ''}`.toLowerCase().includes(word))

  // 저장하면 어디에 생겼는지 보여 준다
  useEffect(() => {
    // 찾는 말에 걸려 묶음이 없을 수 있다
    if (!fresh || !box.current) return
    box.current.open = true
    box.current.querySelector('[data-fresh]')?.scrollIntoView({ block: 'nearest' })
  }, [fresh])

  if (!shown.length) return null
  return (
    <details ref={box} open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary onClick={(event) => word && event.preventDefault()}>
        <b>블록 모음</b>
        <span>{shown.length}개</span>
      </summary>
      <ul>
        {shown.map((set) => {
          const mine = own.includes(set)
          const full = !insertSet(items, set.items)
          return (
            <li key={set.id} data-set data-fresh={set.id === fresh || undefined}>
              <span>
                <b>{set.name}</b>
                <small className="sub">{full ? '블록이 이미 다 있어요' : (set.about ?? `${kindOf(set)} · 블록 ${set.items.length}개`)}</small>
              </span>
              {mine && (
                <SureButton label={`${set.name} 지우기`} onSure={() => sets.onDrop(set.id)}>
                  <Icon d={TRASH} />
                </SureButton>
              )}
              <button type="button" aria-label={`${set.name} 넣기`} disabled={full} onClick={() => sets.onInsert(set)}>
                + 넣기
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" className="my-make-set" disabled={items.length === 0} onClick={() => sets.onPicking(true)}>
        블록을 골라 내 모음 만들기
      </button>
    </details>
  )
}

export function PickBox({ count, onSave, onCancel }: { count: number; onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (count) onSave(name.trim())
  }
  return (
    <form
      className="my-pick-box"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onCancel()
      }}
    >
      <p>
        화면의 블록을 눌러 골라 주세요 <b>{count > 0 && `${count}개`}</b>
      </p>
      <input value={name} onChange={(event) => setName(event.target.value)} maxLength={NAME_LENGTH} placeholder="모음 이름" aria-label="모음 이름" autoComplete="off" autoFocus />
      <footer>
        <button type="button" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className="ok" disabled={!count}>
          저장
        </button>
      </footer>
    </form>
  )
}
