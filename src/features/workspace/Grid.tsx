// 탭의 블록을 놓은 격자. 편집할 때는 블록 안을 잠그고 이름 줄과 손잡이를 얹는다
import { useRef, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { stockView, subscribeStockView } from '../../pages/stockView'
import { Icon } from '../../shared/ui/Icon'
import type { AccountData } from '../account/live'
import type { Market } from '../market/useMarket'
import { useStockNames } from '../stock/catalog'
import { useWatched } from '../stock/watch'
import { Block } from './Blocks'
import { isDeco, type Deco } from './deco'
import { DecoTools, type PaneActions } from './DecoTools'
import { EDGES, type Edge } from './edit'
import { CLOSE, COPY, GRIP } from './icons'
import { absOf, blockInfo, childrenOf, inReadingOrder, isShown, rowsOf, type Item, type Rect } from './layout'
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
  /** 고른 글·구분선. 도구 줄이 붙는다 */
  selected: string
  onSelect: (id: string) => void
  onDeco: (id: string, patch: Partial<Deco>) => void
  onTurn: (id: string, dir: 'h' | 'v') => void
  /** 고른 탭 나누기의 도구 줄에 건네는 것 */
  pane: (area: Item) => PaneActions
  /** 내 모음을 만들려고 블록을 고르는 중이면 고른 번호들 */
  picked: string[] | null
  onPick: (id: string) => void
}

export type GridProps = {
  items: Item[]
  market: Market | null
  account: AccountData
  plane: RefObject<HTMLDivElement | null>
  /** 편집 중일 때만 */
  editor?: Editor
  onFrame: (id: string, frame: string) => void
  onPane: (id: string, pane: number) => void
  onOpenStock: (symbol: string) => void
}

const place = ({ x, y, w, h }: Rect) => ({ '--x': x, '--y': y, '--w': w, '--h': h }) as CSSProperties

function Head({ item, editor }: { item: Item; editor: Editor }) {
  const watched = useWatched().symbols
  const { name, many } = blockInfo(item.type)
  const symbols = item.symbol && !watched.includes(item.symbol) ? [item.symbol, ...watched] : watched
  const nameOf = useStockNames()
  return (
    <div className="my-head">
      <Icon d={GRIP} />
      <b>{name}</b>
      {(item.type === 'chart' || item.type === 'book') && (
        <select aria-label={`${name} 종목`} value={item.symbol ?? ''} onChange={(event) => editor.onSymbol(item.id, event.target.value || undefined)}>
          <option value="">연동</option>
          {symbols.map((symbol) => (
            <option key={symbol} value={symbol}>
              {nameOf(symbol)}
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

/** 누른 자리에서 이만큼 안에서 뗐으면 끌지 않고 누른 것 */
const CLICK = 4

export function Grid({ items, market, account, plane, editor, onFrame, onPane, onOpenStock }: GridProps) {
  const followed = useSyncExternalStore(subscribeStockView, stockView).symbol
  const pressed = useRef({ x: 0, y: 0 })
  const drag = editor?.drag
  const next = drag?.items
  // 끄는 동안에도 순서를 바꾸지 않는다. 블록이 다시 만들어지지 않게
  const ordered = inReadingOrder(items).filter((item) => isShown(items, item))
  // 그림은 종목마다 첫 차트에서만 그린다
  const drawn = new Map<string, string>()
  for (const item of ordered) {
    if (item.type === 'chart' && !drawn.has(item.symbol ?? followed)) drawn.set(item.symbol ?? followed, item.id)
  }
  const drop = drag && !items.some((item) => item.id === drag.id && !drag.free) ? next?.find((item) => item.id === drag.id) : undefined

  const picked = editor?.picked
  const chosen = editor && !drag && !picked ? items.find((item) => item.id === editor.selected && isDeco(item.type)) : undefined

  return (
    <div className="my-grid" data-picking={picked ? true : undefined} onPointerDown={editor && ((event) => !(event.target as Element).closest('.my-cell,.my-float-tools') && editor.onSelect(''))}>
      <div className="my-plane" ref={plane} style={{ '--rows': rowsOf(next ?? items) } as CSSProperties}>
        {ordered.map((item) => {
          const held = drag?.id === item.id ? drag.free : undefined
          const moved = !held && next?.find((each) => each.id === item.id)
          const shown = moved ? absOf(next!, moved) : absOf(items, item)
          const inner = item.inside ? (moved ? moved.inside : item.inside) : undefined
          return (
            <div
              key={item.id}
              className="my-cell"
              data-id={item.id}
              data-held={held ? true : undefined}
              data-fresh={editor?.fresh === item.id || undefined}
              data-selected={chosen?.id === item.id || undefined}
              data-inside={inner ? true : undefined}
              data-pick={picked?.includes(item.id) || undefined}
              role="group"
              aria-label={picked?.includes(item.id) ? `${blockInfo(item.type).name} 고름` : blockInfo(item.type).name}
              tabIndex={editor ? 0 : undefined}
              style={{ ...place(shown), ...held }}
              onPointerDown={
                editor &&
                ((event) => {
                  const target = event.target as Element
                  pressed.current = { x: event.clientX, y: event.clientY }
                  // 적고 있는 글 칸 안에서는 커서를 옮긴다
                  if (target.closest('button,select') || (target.tagName === 'TEXTAREA' && target === document.activeElement)) return
                  event.currentTarget.focus({ preventScroll: true })
                  if (!picked) editor.onPress(event, item)
                })
              }
              onKeyDown={editor && ((event) => editor.onKey(event, item.id))}
              onFocus={editor && ((event) => event.target === event.currentTarget && !picked && editor.onSelect(item.id))}
              onClick={
                editor &&
                ((event) => {
                  // 고르는 동안에도 안쪽 탭은 눌러 바꾼다
                  if (picked) return (event.target as Element).closest('[role=tab]') ? undefined : editor.onPick(item.id)
                  if (Math.hypot(event.clientX - pressed.current.x, event.clientY - pressed.current.y) >= CLICK) return
                  editor.onSelect(item.id)
                  event.currentTarget.querySelector('textarea')?.focus({ preventScroll: true })
                })
              }
            >
              <div className="my-block" data-type={item.type}
                data-block={editor ? undefined : `my.${item.type}.${item.id}`}
                data-example={(editor || (item.type.startsWith('br') && item.type !== 'brNews') ||
                  (item.type.startsWith('ac') && account.kind !== 'live') ||
                  (['chart', 'book', 'watch'].includes(item.type) && !market?.live)) ? true : undefined}
                inert={editor !== undefined && item.type !== 'txt' && item.type !== 'tabs'}>
                <Block item={item} selected={editor?.selected === item.id} onText={editor && ((text) => editor.onDeco(item.id, { text: text || undefined }))} market={market} account={account} drawable={drawn.get(item.symbol ?? followed) === item.id} empty={editor !== undefined && !childrenOf(items, item.id).some((child) => child.inside!.pane === item.panes?.current)} onPane={(pane) => onPane(item.id, pane)} onTake={editor && (() => editor.pane(item).onTaking(true))} onOpenStock={onOpenStock} onFrame={(frame) => onFrame(item.id, frame)} />
              </div>
              {editor && (
                <>
                  {!isDeco(item.type) && <Head item={item} editor={editor} />}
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
        {chosen && (
          <DecoTools
            key={chosen.id}
            item={{ ...chosen, ...absOf(items, chosen) }}
            pane={editor!.pane(chosen)}
            onDeco={(patch) => editor!.onDeco(chosen.id, patch)}
            onTurn={(dir) => editor!.onTurn(chosen.id, dir)}
            onCopy={() => editor!.onCopy(chosen.id)}
            onRemove={() => editor!.onRemove(chosen.id)}
          />
        )}
        {drop && (
          <div className="my-cell my-drop" style={place(absOf(next!, drop))} aria-hidden="true">
            <i />
          </div>
        )}
      </div>
    </div>
  )
}
