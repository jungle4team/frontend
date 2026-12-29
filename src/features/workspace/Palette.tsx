// 넣을 수 있는 블록 목록. 누르면 첫 빈자리에, 끌면 원하는 자리에 놓는다
import type { PointerEvent } from 'react'
import { BLOCKS, blockInfo, type BlockType, type Item } from './layout'
import { PickBox, SetList, type SetActions } from './SetList'

type Props = {
  items: Item[]
  open: boolean
  onAdd: (type: BlockType) => void
  onRemove: (type: BlockType) => void
  onPress: (event: PointerEvent, type: BlockType) => void
  sets: SetActions
}

const TYPES = Object.keys(BLOCKS) as BlockType[]
const GROUPS = ['꾸미기', '종목', '브리핑', '내 계좌'] as const

export function Palette({ items, open, onAdd, onRemove, onPress, sets }: Props) {
  return (
    <aside className="my-side" aria-label="블록 목록" data-closed={!open || undefined} inert={!open}>
      <div>
        <h2>블록 목록</h2>
        {sets.picked !== null ? (
          <PickBox count={sets.picked} onSave={sets.onSave} onCancel={() => sets.onPicking(false)} />
        ) : (
          <>
            <p className="sub">끌어다 놓거나 넣기를 누르세요</p>
            <SetList items={items} sets={sets} />
            {GROUPS.map((group) => (
              <details key={group} open>
                <summary>{group}</summary>
                <ul>
                  {TYPES.filter((type) => blockInfo(type).group === group).map((type) => {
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
                        <span>
                          <b>
                            {name}
                            {many && count > 0 && <small>{count}개</small>}
                          </b>
                          <small className="sub">{about}</small>
                        </span>
                        <button type="button" aria-label={`${name} ${full ? '빼기' : '넣기'}`} onClick={() => (full ? onRemove(type) : onAdd(type))}>
                          {full ? '빼기' : '넣기'}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </details>
            ))}
          </>
        )}
      </div>
    </aside>
  )
}
