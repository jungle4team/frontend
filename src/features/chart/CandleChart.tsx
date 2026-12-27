import { useEffect, useRef } from 'react'
import { ChartEngine, setTheme } from './ChartEngine'
import { extrasOf, type ExtraKey } from './extras'
import type { Frame } from './frames'
import { CHART_THEME } from './palette'
import type { Bar, ChartType, IndicatorKey } from './types'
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
}

/** 직접 만든 캔버스 차트. 크기는 감싼 요소를 따라간다. */
export function CandleChart({ label, bars, frame = 'day', type = 'candle', indicators = INDICATORS, extras = NO_EXTRAS, mas = MAS, dark = false }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<ChartEngine | null>(null)

  // 아래 효과들보다 먼저 있어야 한다. 엔진을 만들고, 사라질 때 관찰자와 그리기 예약을 정리한다
  useEffect(() => {
    const engine = new ChartEngine(box.current!)
    chart.current = engine
    return () => {
      engine.destroy()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    const { mas: _, soft: __, ...colors } = CHART_THEME[dark ? 'dark' : 'light']
    setTheme({ ...colors, font: FONT })
    chart.current?.repaint()
  }, [dark])

  // 새 자료를 넣으면 확대·이동 위치가 처음으로 돌아간다. 실시간 갱신은 engine.update로 붙일 예정
  useEffect(() => {
    chart.current?.setData(bars, frame)
  }, [bars, frame])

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

  return <div ref={box} className="candle-chart" role="group" aria-label={label} />
}
