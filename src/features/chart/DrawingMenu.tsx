import { useEffect, useRef, type KeyboardEvent } from 'react'
import { Icon } from '../../shared/ui/Icon'
import { ACTION_ICONS, TOOL_ICONS } from './drawIcons'
import { DRAW_TOOLS } from './types'
import type { Drawer } from './useDrawing'
import './DrawingMenu.css'

const GROUPS = [...new Set(DRAW_TOOLS.map((tool) => tool.group))]

/** 그리기 도구를 고르는 목록과 되돌리기 단추 */
export function DrawingMenu({ drawing }: { drawing: Drawer }) {
  const box = useRef<HTMLDetailsElement>(null)
  const { tool, pick, pen, setPen, list, change, canUndo, undo } = drawing
  const current = DRAW_TOOLS.find((item) => item.key === tool)

  // 바깥을 누르면 닫는다
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) box.current.open = false
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const shut = () => {
    box.current!.open = false
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !box.current?.open) return
    event.preventDefault() // 목록만 닫고 상세 창은 그대로 둔다
    shut()
    box.current.querySelector('summary')!.focus()
  }

  // 목록이 넓어서, 열 때 차트 칸 밖으로 잘리지 않게 자리를 맞춘다
  function fit() {
    if (!box.current?.open) return
    const menu = box.current.querySelector<HTMLElement>('.draw-list')!
    const area = (box.current.closest('section') ?? document.body).getBoundingClientRect()
    menu.style.translate = ''
    menu.style.maxWidth = `${area.width - 16}px`
    const { left, right, top } = menu.getBoundingClientRect()
    const shift = left < area.left + 8 ? area.left + 8 - left : right > area.right - 8 ? area.right - 8 - right : 0
    menu.style.translate = shift ? `${shift}px 0` : ''
    menu.style.maxHeight = `${Math.max(160, area.bottom - top - 8)}px`
  }

  return (
    <>
      <details ref={box} className={current ? 'draw-menu picked' : 'draw-menu'} onKeyDown={onKeyDown} onToggle={fit}>
        <summary>{current?.label ?? '그리기'}</summary>
        <div className="draw-list" role="group" aria-label="그리기 도구">
          {GROUPS.map((group) => (
            <section key={group}>
              <h3>{group}</h3>
              <div className="draw-grid">
                {DRAW_TOOLS.filter((item) => item.group === group).map((item) => (
                  <button
                    type="button"
                    key={item.key}
                    aria-pressed={item.key === tool}
                    onClick={() => {
                      shut()
                      pick(item.key === tool ? null : item.key)
                    }}
                  >
                    <Icon d={TOOL_ICONS[item.key]} />
                    {item.short ?? item.label}
                  </button>
                ))}
              </div>
            </section>
          ))}
          <div className="draw-options">
            <label>
              <input type="checkbox" checked={pen.magnet} onChange={(e) => setPen({ magnet: e.target.checked })} />
              자석<small>시가, 고가, 저가, 종가에 붙이기</small>
            </label>
            <label>
              <input type="checkbox" checked={pen.keep} onChange={(e) => setPen({ keep: e.target.checked })} />
              이어서 그리기<small>Esc를 누를 때까지</small>
            </label>
            <label>
              <input type="checkbox" checked={pen.hidden} onChange={(e) => setPen({ hidden: e.target.checked })} />
              그림 숨기기
            </label>
            <button
              type="button"
              disabled={!list.length}
              onClick={() => {
                shut()
                change([])
              }}
            >
              그림 모두 지우기 {list.length || ''}
            </button>
          </div>
        </div>
      </details>
      <button type="button" className="draw-undo" disabled={!canUndo} onClick={undo} aria-label="되돌리기" title="되돌리기 (Ctrl+Z)">
        <Icon d={ACTION_ICONS.undo} viewBox="0 1 24 24" />
      </button>
    </>
  )
}
