// 넣을 수 있는 블록 목록. 누르면 첫 빈자리에, 끌면 원하는 자리에 놓는다
import { useState, type PointerEvent } from 'react'
import { BLOCKS, blockInfo, type BlockType, type Item } from './layout'
import { PickBox, SetList, type SetActions } from './SetList'

type Props = {
  items: Item[]
  open: boolean
  onAdd: (type: BlockType) => void
  onRemove: (type: BlockType) => void
  onPress: (event: PointerEvent, type: BlockType) => void
  onClose: () => void
  sets: SetActions
}

const TYPES = Object.keys(BLOCKS) as BlockType[]
const GROUPS = ['꾸미기', '종목', '브리핑', '내 계좌'] as const
const GROUP_NAME: Partial<Record<(typeof GROUPS)[number], string>> = { 종목: '종목 상세' }
const SETS_GROUP = '블록 모음'

export function Palette({ items, open, onAdd, onRemove, onPress, onClose, sets }: Props) {
  const [find, setFind] = useState('')
  // 처음에는 꾸미기와 종목만 펼친다. 찾는 동안에는 모두 펼친다
  const [opened, setOpened] = useState<readonly string[]>(['꾸미기', '종목'])
  const word = find.trim().toLowerCase()
  const toggle = (group: string, on: boolean) => {
    if (!word) setOpened((now) => (now.includes(group) === on ? now : on ? [...now, group] : now.filter((each) => each !== group)))
  }
  const groups = GROUPS.map((group) => {
    const all = TYPES.filter((type) => blockInfo(type).group === group)
    const shown = all.filter((type) => `${blockInfo(type).name} ${blockInfo(type).about} ${GROUP_NAME[group] ?? group}`.toLowerCase().includes(word))
    return { group, shown, total: all.length, used: all.filter((type) => items.some((item) => item.type === type)).length }
  }).filter(({ shown }) => shown.length > 0)

  return (
    <aside className="my-side" aria-label="블록 목록" data-closed={!open || undefined} inert={!open}>
      <div>
        <header>
          <h2>블록 목록</h2>
          <button type="button" className="my-side-close" aria-label="블록 목록 닫기" title="블록 목록 닫기" onClick={onClose}>
            ×
          </button>
          <p className="sub">잡아서 화면으로 끌어 놓으세요</p>
        </header>
        {sets.picked !== null ? (
          <PickBox count={sets.picked} onSave={sets.onSave} onCancel={() => sets.onPicking(false)} />
        ) : (
          <>
            <input
              type="search"
              className="my-find"
              value={find}
              onChange={(event) => setFind(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !find) return
                event.preventDefault()
                setFind('')
              }}
              placeholder="블록 찾기"
              aria-label="블록 찾기"
              autoComplete="off"
            />
            <div className="my-groups">
            <SetList items={items} sets={sets} word={word} open={!!word || opened.includes(SETS_GROUP)} onToggle={(on) => toggle(SETS_GROUP, on)} />
            {groups.map(({ group, shown, total, used }) => (
              <details key={group} open={!!word || opened.includes(group)} onToggle={(event) => toggle(group, event.currentTarget.open)}>
                {/* 찾는 동안에는 접지 않는다 */}
                <summary onClick={(event) => word && event.preventDefault()}>
                  <b>{GROUP_NAME[group] ?? group}</b>
                  <span>
                    {used > 0 && <em>{used}개 사용 / </em>}
                    {total}개
                  </span>
                </summary>
                <ul>
                  {shown.map((type) => {
                    const { name, about, many } = blockInfo(type)
                    const count = items.filter((item) => item.type === type).length
                    // 하나만 두는 블록이 이미 있으면 빼기로 바뀐다
                    const full = !many && count > 0
                    return (
                      <li
                        key={type}
                        data-full={full || undefined}
                        onPointerDown={(event) => {
                          if (!full && !(event.target as Element).closest('button')) onPress(event, type)
                        }}
                      >
                        <i className="my-grip" aria-hidden="true" />
                        <span>
                          <b>
                            {name}
                            {many && count > 0 && <small>{count}개</small>}
                          </b>
                          <small className="sub">{about}</small>
                        </span>
                        <button type="button" aria-label={`${name} ${full ? '빼기' : '넣기'}`} onClick={() => (full ? onRemove(type) : onAdd(type))}>
                          {full ? '빼기' : '+ 넣기'}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </details>
            ))}
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
