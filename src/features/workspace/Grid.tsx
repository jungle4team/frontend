// 탭의 블록을 놓은 격자. 편집할 때는 블록 안을 잠그고 이름 줄과 손잡이를 얹는다
import { useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { stockView, subscribeStockView } from '../../pages/stockView'
import { Icon } from '../../shared/ui/Icon'
import type { AccountData } from '../account/live'
import type { Market } from '../market/useMarket'
import { quote } from '../stock/mock'
import { useList, watchList } from '../stock/watch'
import { Block } from './Blocks'
import { EDGES, type Edge } from './edit'
import { CLOSE, COPY, GRIP } from './icons'
import { blockInfo, inReadingOrder, rowsOf, type Item, type Rect } from './layout'
import type { Drag } from './useBlockDrag'

export type Editor = {
  drag: Drag | null
  /** 방금 넣은 블록. 잠깐 밝혀 둔다 */
  fresh: string
  onPress: (event: PointerEvent, item: Item, edge?: Edge) => void
  onKey: (event: KeyboardEvent, id: string) => void
  onCopy: (id: string) => void
  onRemove: (id: string) => void
  onSymbol: (id: string, symbol: string | undefined) => void
}

export type GridProps = {
  items: Item[]
  market: Market | null
  account: AccountData
  plane: RefObject<HTMLDivElement | null>
  /** 편집 중일 때만 */
  editor?: Editor
  onFrame: (id: string, frame: string) => void
  onOpenStock: (symbol: string) => void
}

const place = ({ x, y, w, h }: Rect) => ({ '--x': x, '--y': y, '--w': w, '--h': h }) as CSSProperties

function Head({ item, editor }: { item: Item; editor: Editor }) {
  const watched = useList(watchList)
  const { name, many } = blockInfo(item.type)
  const symbols = item.symbol && !watched.includes(item.symbol) ? [item.symbol, ...watched] : watched
  return (
    <div className="my-head">
      <Icon d={GRIP} />
      <b>{name}</b>
      {(item.type === 'chart' || item.type === 'book') && (
        <select aria-label={`${name} 종목`} value={item.symbol ?? ''} onChange={(event) => editor.onSymbol(item.id, event.target.value || undefined)}>
          <option value="">연동</option>
          {symbols.map((symbol) => (
            <option key={symbol} value={symbol}>
              {quote(symbol).name}
            </option>
          ))}
        </select>
      )}
      <span />
      {many && (
        <button type="button" className="my-icon" aria-label={`${name} 하나 더 놓기`} onClick={() => editor.onCopy(item.id)}>
          <Icon d={COPY} />
        </button>
      )}
      <button type="button" className="my-icon" aria-label={`${name} 빼기`} onClick={() => editor.onRemove(item.id)}>
        <Icon d={CLOSE} />
      </button>
    </div>
  )
}

export function Grid({ items, market, account, plane, editor, onFrame, onOpenStock }: GridProps) {
  const followed = useSyncExternalStore(subscribeStockView, stockView).symbol
  const ordered = inReadingOrder(items)
  // 그림은 종목마다 첫 차트에서만 그린다
  const drawn = new Map<string, string>()
  for (const item of ordered) {
    if (item.type === 'chart' && !drawn.has(item.symbol ?? followed)) drawn.set(item.symbol ?? followed, item.id)
  }
  const drag = editor?.drag
  const next = drag?.items
  const drop = drag && !items.some((item) => item.id === drag.id && !drag.free) ? next?.find((item) => item.id === drag.id) : undefined

  return (
    <div className="my-grid">
      <div className="my-plane" ref={plane} style={{ '--rows': rowsOf(next ?? items) } as CSSProperties}>
        {/* 끄는 동안에도 순서를 바꾸지 않는다. 블록이 다시 만들어지지 않게 */}
        {ordered.map((item) => {
          const held = drag?.id === item.id ? drag.free : undefined
          const shown = held ? item : (next?.find((each) => each.id === item.id) ?? item)
          return (
            <div
              key={item.id}
              className="my-cell"
              data-id={item.id}
              data-held={held ? true : undefined}
              data-fresh={editor?.fresh === item.id || undefined}
              role="group"
              aria-label={blockInfo(item.type).name}
              tabIndex={editor ? 0 : undefined}
              style={{ ...place(shown), ...held }}
              onPointerDown={
                editor &&
                ((event) => {
                  if ((event.target as Element).closest('button,select')) return
                  event.currentTarget.focus({ preventScroll: true })
                  editor.onPress(event, item)
                })
              }
              onKeyDown={editor && ((event) => editor.onKey(event, item.id))}
            >
              <div className="my-block" data-type={item.type} inert={editor !== undefined}>
                <Block item={item} market={market} account={account} drawable={drawn.get(item.symbol ?? followed) === item.id} onOpenStock={onOpenStock} onFrame={(frame) => onFrame(item.id, frame)} />
              </div>
              {editor && (
                <>
                  <Head item={item} editor={editor} />
                  {EDGES.map((edge) => (
                    <i
                      key={edge}
                      className="my-rz"
                      data-edge={edge}
                      aria-hidden="true"
                      onPointerDown={(event) => {
                        event.stopPropagation()
                        editor.onPress(event, item, edge)
                      }}
                    />
                  ))}
                </>
              )}
            </div>
          )
        })}
        {drop && (
          <div className="my-cell my-drop" style={place(drop)} aria-hidden="true">
            <i />
          </div>
        )}
      </div>
    </div>
  )
}
