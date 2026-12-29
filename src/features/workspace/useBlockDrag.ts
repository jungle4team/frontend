// 블록을 끌어 옮기거나 크기를 바꾼다. 끄는 동안에는 놓으면 될 배치만 보여 주고, 손을 뗄 때 한 번에 바꾼다
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { dragTo, resizeTo, type Edge } from './edit'
import { absOf, areaOf, GX, GY, type Item } from './layout'

export type Drag = {
  id: string
  /** 놓으면 될 배치. 목록에서 끌어 온 블록이 격자 밖에 있으면 null */
  items: Item[] | null
  /** 손에 들려 따라오는 블록의 왼쪽 위(격자 기준 px). 옮길 때만 */
  free?: { left: number; top: number }
  hint: string
  /** 마우스 자리. 안내 글을 옆에 띄운다 */
  x: number
  y: number
}

/** 이보다 적게 움직이면 누르기만 한 것으로 본다 */
const SLACK = 4
export const NARROW = '(max-width: 56rem)'

export function useBlockDrag(plane: RefObject<HTMLDivElement | null>, onDrop: (items: Item[], id: string) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])

  /** moving이 items에 없으면 목록에서 새로 끌어 온 블록이다. edge가 있으면 크기를 바꾼다 */
  const start = (event: ReactPointerEvent, items: Item[], moving: Item, edge?: Edge) => {
    const board = plane.current
    // 좁은 화면에서는 읽는 순서대로 쌓여 있어 끌 자리가 없다
    if (!board || event.button !== 0 || stop.current || window.matchMedia(NARROW).matches) return
    event.preventDefault()
    const measure = () => {
      const rect = board.getBoundingClientRect()
      return { rect, cw: rect.width / GX, ch: board.clientHeight / GY }
    }
    const isNew = !items.some((item) => item.id === moving.id)
    const first = measure()
    // 영역 안의 블록은 화면 격자의 자리로 바꿔 잡는다
    const area = areaOf(items, moving)
    const spot = isNew ? moving : absOf(items, moving)
    // 누른 자리가 블록의 왼쪽 위(크기를 바꿀 때는 끄는 변)에서 떨어진 만큼
    const offX = isNew ? (moving.w * first.cw) / 2 : event.clientX - first.rect.left - (edge?.includes('e') ? spot.x + spot.w : spot.x) * first.cw
    const offY = isNew ? first.ch / 2 : event.clientY - first.rect.top - (edge?.includes('s') ? spot.y + spot.h : spot.y) * first.ch
    const { clientX: fromX, clientY: fromY } = event
    let last: Drag | null = null

    const move = (to: PointerEvent) => {
      if (!last && Math.hypot(to.clientX - fromX, to.clientY - fromY) < SLACK) return
      const { rect, cw, ch } = measure()
      const px = to.clientX - rect.left
      const py = to.clientY - rect.top
      const at = { id: moving.id, x: to.clientX, y: to.clientY }
      const grid = board.parentElement!
      const view = grid.getBoundingClientRect()
      if (edge) {
        const next = resizeTo(items, moving.id, edge, Math.round((px - offX) / cw) - (area?.x ?? 0), Math.round((py - offY) / ch) - (area?.y ?? 0))
        const sized = next.find((item) => item.id === moving.id)!
        last = { ...at, items: next, hint: `${sized.w} × ${sized.h}` }
      } else {
        const inside = !isNew || (to.clientX >= view.left && to.clientX < view.right && to.clientY >= view.top && to.clientY < view.bottom)
        const result = inside ? dragTo(items, moving, { x: px / cw, y: py / ch }, { x: (px - offX) / cw, y: (py - offY) / ch }) : null
        last = {
          ...at,
          items: result?.items ?? null,
          hint: result ? result.hint || (isNew ? '놓으면 추가돼요' : '') : '격자 위에 놓으세요',
          free: isNew ? undefined : { left: px - offX, top: py - offY },
        }
      }
      setDrag(last)
      // 위아래 끝에 닿으면 넘긴다
      if (to.clientY > view.bottom - 40) grid.scrollTop += 14
      else if (to.clientY < view.top + 40) grid.scrollTop -= 14
    }
    const end = (drop: boolean) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', escape, true)
      stop.current = undefined
      setDrag(null)
      if (drop && last?.items) onDrop(last.items, moving.id)
    }
    const up = () => end(true)
    const cancel = () => end(false)
    const escape = (key: KeyboardEvent) => {
      if (key.key !== 'Escape') return
      key.preventDefault()
      key.stopImmediatePropagation()
      end(false)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', escape, true)
    stop.current = cancel
  }

  return { drag, start }
}
