// 그림과 그리기 설정의 저장. 그림은 종목마다 따로 둔다
import { DEFAULT_STYLE, DRAW_TOOLS, type Drawing, type DrawStyle } from './types'

export type Pen = { style: DrawStyle; textWidth: number; magnet: boolean; keep: boolean; hidden: boolean }

export const DEFAULT_PEN: Pen = { style: DEFAULT_STYLE, textWidth: 2, magnet: false, keep: false, hidden: false }

const DRAWINGS = 'jay.drawings'
const PEN = 'jay.pen'

const isPoint = (value: unknown) => {
  const p = value as { t?: unknown; p?: unknown } | null
  return !!p && Number.isFinite(p.t) && Number.isFinite(p.p)
}

export function isDrawing(value: unknown): value is Drawing {
  const d = value as Drawing | null
  return (
    !!d &&
    typeof d.id === 'string' &&
    DRAW_TOOLS.some((tool) => tool.key === d.tool) &&
    isPoint(d.a) &&
    isPoint(d.b) &&
    (d.c === undefined || isPoint(d.c)) &&
    (d.pts === undefined || (Array.isArray(d.pts) && d.pts.every(isPoint))) &&
    typeof d.color === 'string' &&
    typeof d.width === 'number'
  )
}

// 저장한 값이 깨졌거나 저장소를 못 쓰면 빈 값으로 본다
function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 저장을 못 해도 이번 화면에서는 그대로 쓴다
  }
}

const allDrawings = (): Record<string, unknown> => {
  const all = read(DRAWINGS)
  return all && typeof all === 'object' && !Array.isArray(all) ? (all as Record<string, unknown>) : {}
}

export function loadDrawings(symbol: string): Drawing[] {
  const list = allDrawings()[symbol]
  return Array.isArray(list) ? list.filter(isDrawing) : []
}

export function storeDrawings(symbol: string, list: Drawing[]) {
  write(DRAWINGS, { ...allDrawings(), [symbol]: list })
}

export function loadPen(): Pen {
  const saved = read(PEN) as Partial<Pen> | null
  return { ...DEFAULT_PEN, ...saved, style: { ...DEFAULT_STYLE, ...saved?.style } }
}

export const storePen = (pen: Pen) => write(PEN, pen)
