import { useMemo, type ComponentProps } from 'react'
import { CandleChart } from '../chart/CandleChart'
import type { MarketState } from './state'
import { toBars } from './view'
import './market.css'

type Props = Omit<ComponentProps<typeof CandleChart>, 'bars' | 'frame' | 'stream' | 'minBars'> & { state: MarketState }

/** 당일 1분봉. 봉이 갱신돼도 보던 확대·위치는 그대로다 */
export function LiveChart({ state, ...chart }: Props) {
  const bars = useMemo(() => toBars(state.tradingDay, state.candles), [state.tradingDay, state.candles])
  // 빈 차트는 띄우지 않는다
  if (!bars.length) return <p className="live-empty sub">{state.unavailable || state.link === 'off' ? '' : '분봉을 기다리는 중이에요.'}</p>
  return <CandleChart {...chart} bars={bars} frame="1m" stream={`${state.want.symbol}:${state.want.venue}`} minBars={60} />
}
