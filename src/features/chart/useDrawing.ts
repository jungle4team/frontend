import { useState } from 'react'
import { loadDrawings, loadPen, storeDrawings, storePen, type Pen } from './drawings'
import type { Drawing, DrawTool } from './types'

const KEEP = 60 // 되돌릴 수 있는 횟수

/** 보는 종목의 그림, 고른 도구, 그리기 설정 */
export function useDrawing(symbol: string) {
  const open = () => ({ symbol, list: loadDrawings(symbol), past: [] as Drawing[][] })
  const [tool, setTool] = useState<DrawTool | null>(null)
  const [pen, setPenState] = useState(loadPen)
  const [state, setState] = useState(open)

  // 종목이 바뀌면 그 종목의 그림으로 바꾸고 도구는 내려놓는다
  if (state.symbol !== symbol) {
    setState(open())
    setTool(null)
  }

  const setPen = (next: Partial<Pen>) => {
    const merged = { ...pen, ...next }
    storePen(merged)
    setPenState(merged)
  }
  const change = (list: Drawing[]) => {
    storeDrawings(symbol, list)
    setState((now) => ({ symbol, list, past: [...now.past, now.list].slice(-KEEP) }))
  }
  const undo = () => {
    const list = state.past.at(-1)
    if (!list) return
    storeDrawings(symbol, list)
    setState({ symbol, list, past: state.past.slice(0, -1) })
  }

  return {
    symbol: state.symbol,
    list: state.list,
    canUndo: state.past.length > 0,
    change,
    undo,
    tool,
    /** 숨겨 둔 채 도구를 고르면 다시 보인다 */
    pick: (next: DrawTool | null) => {
      if (next && pen.hidden) setPen({ hidden: false })
      setTool(next)
    },
    pen,
    setPen,
  }
}

export type Drawer = ReturnType<typeof useDrawing>
