import { useEffect, useRef, useState } from 'react'
import { ChartEngine, setTheme } from './ChartEngine'
import { DrawingLayer } from './DrawingLayer'
import { extrasOf, type ExtraKey } from './extras'
import { REGULAR, type Frame, type Session } from './frames'
import { CHART_THEME } from './palette'
import type { Bar, ChartType, IndicatorKey } from './types'
import type { Drawer } from './useDrawing'
import './CandleChart.css'

const FONT = '12px "Wanted Sans Variable", "Wanted Sans", "Malgun Gothic", sans-serif'
const INDICATORS: IndicatorKey[] = ['ma', 'vol']
const MAS = [5, 20, 60]
const NO_EXTRAS: ExtraKey[] = []

type Props = {
  /** 화면 읽기 도구가 읽을 이름. 예: "삼성전자 일봉" */
  label: string
  bars: Bar[]
  frame?: Frame
  type?: ChartType
  indicators?: IndicatorKey[]
  /** 엔진 밖에서 계산해 얹는 지표 */
  extras?: ExtraKey[]
  mas?: number[]
  dark?: boolean
  /** 실시간 봉일 때 그 흐름의 이름. 같은 흐름이면 확대·이동 위치를 두고 값만 바꾼다 */
  stream?: string
  /** 봉이 적어도 이만큼 들어갈 너비로 시작한다 */
  minBars?: number
  /** 분봉의 하루 장 시간 */
  session?: Session
  /** 가진 봉의 맨 앞까지 봤을 때 */
  onEdge?: () => void
  /** 주면 차트에 그림을 그리고 고칠 수 있다 */
  drawing?: Drawer
}

/** 직접 만든 캔버스 차트. 크기는 감싼 요소를 따라간다. */
export function CandleChart({ label, bars, frame = 'day', type = 'candle', indicators = INDICATORS, extras = NO_EXTRAS, mas = MAS, dark = false, stream, minBars = 0, session = REGULAR, onEdge, drawing }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<ChartEngine | null>(null)
  const shown = useRef<string | undefined>(undefined)
  // 그리기 층은 엔진이 생긴 뒤에 붙는다
  const [engine, setEngine] = useState<ChartEngine | null>(null)

  // 아래 효과들보다 먼저 있어야 한다. 엔진을 만들고, 사라질 때 관찰자와 그리기 예약을 정리한다
  useEffect(() => {
    const made = new ChartEngine(box.current!)
    chart.current = made
    setEngine(made)
    return () => {
      made.destroy()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    const { mas: _, soft: __, ...colors } = CHART_THEME[dark ? 'dark' : 'light']
    setTheme({ ...colors, font: FONT })
    chart.current?.repaint()
  }, [dark])

  useEffect(() => {
    if (chart.current) chart.current.onEdge = onEdge
  }, [onEdge])

  // 새 자료를 넣으면 확대·이동 위치가 처음으로 돌아간다. 같은 실시간 흐름은 위치를 두고 이어 그린다
  useEffect(() => {
    const engine = chart.current
    if (!engine) return
    engine.fitBars = minBars
    engine.session = session
    if (stream !== undefined && stream === shown.current) engine.sync(bars, frame)
    else engine.setData(bars, frame)
    shown.current = stream
  }, [bars, frame, stream, minBars, session])

  useEffect(() => {
    chart.current?.setType(type)
  }, [type])

  useEffect(() => {
    chart.current?.setIndicators(indicators)
  }, [indicators])

  useEffect(() => {
    const { fast, slow, up, down, soft } = CHART_THEME[dark ? 'dark' : 'light']
    const { lines, panes } = extrasOf(bars, extras, [], { a: fast!, b: slow!, up: up!, down: down!, soft })
    chart.current?.setExtras(lines, panes)
  }, [bars, extras, dark])

  useEffect(() => {
    const { mas: colors } = CHART_THEME[dark ? 'dark' : 'light']
    chart.current?.setMas(mas.map((n, i) => ({ n, color: colors[i % colors.length] })))
  }, [mas, dark])

  return (
    <div className="candle-chart" role="group" aria-label={label}>
      <div ref={box} className="candle-canvas" />
      {drawing && engine && <DrawingLayer key={drawing.symbol} engine={engine} drawing={drawing} />}
    </div>
  )
}
