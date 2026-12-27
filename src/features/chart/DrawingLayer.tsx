import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Icon } from '../../shared/ui/Icon'
import type { ChartEngine } from './ChartEngine'
import { ACTION_ICONS, DASHES } from './drawIcons'
import type { XY } from './shapes'
import { DEFAULT_STYLE, DRAW_COLORS, DRAW_TOOLS, TEXT_SIZES, type Drawing, type DrawStyle } from './types'
import type { Drawer } from './useDrawing'
import './DrawingLayer.css'

type Picked = { id: string; x: number; y: number }
type Typing = { d: Drawing; at: XY; fresh: boolean }
type Menu = 'color' | 'width' | 'dash'

// 기본 먹색은 화면 밝기에 따라 보이는 색이 다르다
const ink = (color: string) => (color === DEFAULT_STYLE.color ? 'var(--ink)' : color)

/** 차트 위의 안내 글, 선택한 그림의 도구 막대, 글 입력. 엔진과 그리기 상태를 잇는다 */
export function DrawingLayer({ engine, drawing }: { engine: ChartEngine; drawing: Drawer }) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const [typing, setTyping] = useState<Typing | null>(null)
  const { list, tool, pen } = drawing

  // 아래 효과들이 엔진을 건드리기 전에 최신 함수를 물려준다
  useEffect(() => {
    engine.listen({
      onDrawings: drawing.change,
      onTool: () => drawing.pick(null),
      onPick: (id, x, y) => setPicked(id ? { id, x, y } : null),
      onUndo: drawing.undo,
      onText: (d, at, fresh) => {
        engine.setEditing(d.id)
        setTyping({ d, at, fresh })
      },
    })
  })
  useEffect(
    () => () => {
      engine.listen()
      engine.setEditing(null)
      engine.unpick()
      engine.setTool(null)
    },
    [engine],
  )
  useEffect(() => engine.setDrawings(list), [engine, list])
  useEffect(() => engine.setTool(tool), [engine, tool])
  useEffect(() => engine.setPen(pen), [engine, pen])

  const put = (next: Drawing[]) => {
    engine.setDrawings(next)
    drawing.change(next)
  }

  // 새 글은 내용이 있을 때만 남기고, 있던 글은 비우면 지운다. value가 null이면 그만두기
  const endText = (value: string | null, reselect: boolean) => {
    if (!typing) return
    const { d, fresh } = typing
    setTyping(null)
    engine.setEditing(null)
    const text = value?.trim()
    let next: Drawing[] | null = null
    if (text !== undefined && text !== (d.text ?? '')) {
      if (fresh) next = text ? [...list, { ...d, text }] : null
      else next = text ? list.map((x) => (x.id === d.id ? { ...x, text } : x)) : list.filter((x) => x.id !== d.id)
    }
    if (next) put(next)
    if (!reselect) return
    engine.focusCanvas()
    if ((next ?? list).some((x) => x.id === d.id)) engine.select(d.id)
  }

  const selected = list.find((d) => d.id === picked?.id)
  const hint = DRAW_TOOLS.find((item) => item.key === tool)?.hint

  return (
    <>
      <p className="draw-tip" role="status">
        {hint && `${hint}. 그만두려면 Esc`}
      </p>
      {picked && selected && !typing && <DrawingBar key={`${picked.id} ${picked.x} ${picked.y}`} d={selected} start={picked} engine={engine} drawing={drawing} put={put} />}
      {typing && <DrawingText key={typing.d.id} {...typing} onEnd={endText} />}
    </>
  )
}

function Line({ width, dash }: { width: number; dash: DrawStyle['dash'] }) {
  return (
    <svg className="draw-line" viewBox="0 0 30 12" aria-hidden="true">
      <path d="M2 6H28" stroke="currentColor" strokeWidth={width} strokeDasharray={DASHES.find((item) => item.value === dash)?.array} />
    </svg>
  )
}

type BarProps = { d: Drawing; start: Picked; engine: ChartEngine; drawing: Drawer; put: (list: Drawing[]) => void }

function DrawingBar({ d, start, engine, drawing, put }: BarProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: start.x, y: start.y })
  const [menu, setMenu] = useState<{ kind: Menu; up: boolean } | null>(null)
  const words = d.tool === 'text'
  const tinted = d.tool !== 'measure' // 재기는 오르면 빨강, 내리면 파랑이라 색을 고르지 않는다

  const area = () => ref.current!.offsetParent as HTMLElement
  const inside = (x: number, y: number) => ({
    x: Math.max(4, Math.min(x, area().clientWidth - ref.current!.offsetWidth - 4)),
    y: Math.max(4, Math.min(y, area().clientHeight - ref.current!.offsetHeight - 4)),
  })
  // 막대가 차트 밖으로 나가지 않게 한다
  useLayoutEffect(() => {
    const { x, y } = inside(pos.x, pos.y)
    ref.current!.style.left = `${x}px`
    ref.current!.style.top = `${y}px`
  })

  const change = (patch: Partial<Drawing>) => put(drawing.list.map((x) => (x.id === d.id ? { ...x, ...patch } : x)))
  // 고른 모양은 다음에 그릴 때도 쓴다
  const set = (patch: Partial<DrawStyle>) => {
    change(patch)
    if (words && patch.width) drawing.setPen({ textWidth: patch.width })
    else drawing.setPen({ style: { ...drawing.pen.style, ...patch } })
    setMenu(null)
  }
  const toggle = (kind: Menu) => setMenu(menu?.kind === kind ? null : { kind, up: ref.current!.offsetTop > area().clientHeight / 2 })

  const drag = (e: ReactPointerEvent<HTMLSpanElement>) => {
    e.preventDefault()
    const grip = e.currentTarget
    const dx = e.clientX - ref.current!.offsetLeft
    const dy = e.clientY - ref.current!.offsetTop
    const move = (event: PointerEvent) => setPos(inside(event.clientX - dx, event.clientY - dy))
    grip.setPointerCapture(e.pointerId)
    grip.addEventListener('pointermove', move)
    grip.addEventListener('lostpointercapture', () => grip.removeEventListener('pointermove', move), { once: true })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault() // 상세 창은 그대로 둔다
      if (menu) return setMenu(null)
      engine.unpick()
      engine.focusCanvas()
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      drawing.undo()
    }
  }

  return (
    <div ref={ref} className="draw-bar" role="toolbar" aria-label="선택한 그림" style={{ left: pos.x, top: pos.y }} onKeyDown={onKeyDown}>
      <span className="draw-grip" title="옮기기" onPointerDown={drag}>
        <Icon d={ACTION_ICONS.grip} />
      </span>
      {words && (
        <button type="button" title="글 고치기" aria-label="글 고치기" onClick={() => engine.editText(d)}>
          <Icon d={ACTION_ICONS.edit} />
        </button>
      )}
      {tinted && (
        <>
          <button type="button" title="색" aria-label="색" aria-expanded={menu?.kind === 'color'} onClick={() => toggle('color')}>
            <i className="draw-swatch" style={{ background: ink(d.color) }} />
          </button>
          <button type="button" title={words ? '글자 크기' : '굵기'} aria-label={words ? '글자 크기' : '굵기'} aria-expanded={menu?.kind === 'width'} onClick={() => toggle('width')}>
            <b>{words ? TEXT_SIZES[d.width - 1] : `${d.width}px`}</b>
          </button>
        </>
      )}
      {tinted && !words && (
        <button type="button" title="선 모양" aria-label="선 모양" aria-expanded={menu?.kind === 'dash'} onClick={() => toggle('dash')}>
          <Line width={2} dash={d.dash} />
        </button>
      )}
      <button
        type="button"
        title="복제"
        aria-label="복제"
        onClick={() => {
          const copy = engine.copyOf(d)
          put([...drawing.list, copy])
          engine.select(copy.id)
        }}
      >
        <Icon d={ACTION_ICONS.copy} />
      </button>
      <button type="button" title={d.locked ? '잠금 풀기' : '잠그기'} aria-label={d.locked ? '잠금 풀기' : '잠그기'} onClick={() => change({ locked: !d.locked })}>
        <Icon d={d.locked ? ACTION_ICONS.locked : ACTION_ICONS.unlocked} />
      </button>
      <button type="button" title="지우기" aria-label="지우기" onClick={() => put(drawing.list.filter((x) => x.id !== d.id))}>
        <Icon d={ACTION_ICONS.remove} />
      </button>
      {menu && (
        <div className={`draw-pop ${menu.kind}${menu.up ? ' up' : ''}`}>
          {menu.kind === 'color' &&
            DRAW_COLORS.map((color) => (
              <button type="button" key={color.hex} aria-label={color.hex === DEFAULT_STYLE.color ? '기본색' : color.name} aria-pressed={color.hex === d.color} onClick={() => set({ color: color.hex })}>
                <i className="draw-swatch" style={{ background: ink(color.hex) }} />
              </button>
            ))}
          {menu.kind === 'width' &&
            [1, 2, 3, 4].map((width) => (
              <button type="button" key={width} aria-pressed={width === d.width} onClick={() => set({ width })}>
                {words ? (
                  TEXT_SIZES[width - 1]
                ) : (
                  <>
                    <Line width={width} dash="solid" />
                    {width}px
                  </>
                )}
              </button>
            ))}
          {menu.kind === 'dash' &&
            DASHES.map((dash) => (
              <button type="button" key={dash.value} aria-pressed={dash.value === d.dash} onClick={() => set({ dash: dash.value })}>
                <Line width={2} dash={dash.value} />
                {dash.label}
              </button>
            ))}
        </div>
      )}
    </div>
  )
}

/** 차트에 글 넣기: Enter 저장, Shift+Enter 줄바꿈, Esc 그만두기. 밖을 눌러도 저장 */
function DrawingText({ d, at, onEnd }: Typing & { onEnd: (value: string | null, reselect: boolean) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const done = useRef(false)
  const [value, setValue] = useState(d.text ?? '')
  const end = (next: string | null, reselect: boolean) => {
    if (done.current) return
    done.current = true
    onEnd(next, reselect)
  }

  useLayoutEffect(() => {
    const box = ref.current!
    const area = box.offsetParent as HTMLElement
    box.style.left = `${Math.max(4, Math.min(at.x - 1, area.clientWidth - box.offsetWidth - 4))}px`
    box.style.top = `${Math.max(4, at.y - box.offsetHeight / 2)}px`
    box.focus({ preventScroll: true })
  }, [at])

  return (
    <textarea
      ref={ref}
      className="draw-text"
      aria-label="차트에 넣을 글"
      placeholder="글을 적고 Enter"
      spellCheck={false}
      rows={value.split('\n').length}
      value={value}
      style={{ fontSize: TEXT_SIZES[d.width - 1] ?? 14, color: ink(d.color) }}
      onChange={(e) => setValue(e.target.value)}
      onBlur={(e) => end(e.currentTarget.value, false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          end(null, true)
          return
        }
        if (e.key !== 'Enter' || e.shiftKey) return
        e.preventDefault()
        const box = e.currentTarget
        const save = () => end(box.value, true)
        // 한글을 조합하는 중이면 마지막 글자가 들어간 뒤에 저장한다
        if (e.nativeEvent.isComposing) box.addEventListener('compositionend', () => setTimeout(save), { once: true })
        else save()
      }}
    />
  )
}
