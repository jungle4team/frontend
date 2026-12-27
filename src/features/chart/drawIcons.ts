// 그리기 메뉴와 도구 막대에 쓰는 그림 (24×24 선 그림의 path)
import type { DrawDash, DrawTool } from './types'

const dot = (x: number, y: number) => `M${x - 2} ${y}a2 2 0 1 0 4 0a2 2 0 1 0-4 0`

export const TOOL_ICONS: Record<DrawTool, string> = {
  trend: `M6.5 17.5l11-11${dot(5, 19)}${dot(19, 5)}`,
  ray: `M6.5 17.5L21 3${dot(5, 19)}${dot(13, 11)}`,
  ext: `M3 21L21 3${dot(9, 15)}${dot(15, 9)}`,
  arrow: 'M5 19L19 5M10 5h9v9',
  hline: `M2 12h8M14 12h8${dot(12, 12)}`,
  vline: `M12 2v8M12 14v8${dot(12, 12)}`,
  cross: 'M12 3v18M3 12h18',
  curve: `M5 17C5 9 9 5 17 5${dot(5, 19)}${dot(19, 5)}`,
  channel: 'M3 15L15 3M9 21L21 9',
  pitchfork: 'M3 21l6-6M6 12l6 6M6 12l9-9M9 15l10-10M12 18l9-9',
  reg: `M3 19L21 7${dot(7, 11)}${dot(12, 18)}${dot(17, 6)}`,
  fib: 'M3 5h18M3 10h18M3 14h18M3 19h18',
  fibext: 'M3 20l5-10 4 6M14 15h7M14 10h7M14 5h7',
  fibch: 'M2 13L13 2M4 19L19 4M9 22L22 9',
  fibfan: 'M4 20V4M4 20L20 4M4 20l16-9M4 20h16',
  rect: 'M4 6h16v12H4z',
  ellipse: 'M3 12a9 6 0 1 0 18 0a9 6 0 1 0-18 0',
  brush: 'M3 17c2-6 6-8 7-5s1 7 4 6 3-8 7-12',
  text: 'M5 7V5h14v2M12 5v14M9 19h6',
  measure: 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2',
  position: 'M4 4h16v16H4zM4 13h16M12 10.5V6.5M9.5 8.5L12 6l2.5 2.5',
  avwap: `M4 4v16M4 14c4 0 5-6 9-6s4 3 7 1${dot(4, 14)}`,
}

export const ACTION_ICONS = {
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12h-1',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  locked: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  unlocked: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2',
  remove: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
}

export const DASHES: { value: DrawDash; label: string; array: string }[] = [
  { value: 'solid', label: '실선', array: '' },
  { value: 'dash', label: '긴 점선', array: '6 4' },
  { value: 'dot', label: '점선', array: '2 3' },
]
