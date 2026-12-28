import { useEffect, useMemo, type ComponentProps } from 'react'
import { CandleChart } from '../chart/CandleChart'
import { perDay } from '../chart/frames'
import type { MarketState } from './state'
import { minuteBars, sessionOf, type MinuteFrame } from './view'
import './market.css'

type Props = Omit<ComponentProps<typeof CandleChart>, 'bars' | 'frame' | 'stream' | 'minBars' | 'session' | 'onEdge'> & {
  state: MarketState
  frame?: MinuteFrame
  /** 앞의 1분봉을 더 청한다 */
  onOlder: () => void
}

/** 당일 분봉. 봉이 갱신돼도 보던 확대·위치는 그대로다 */
export function LiveChart({ state, frame = '1m', onOlder, ...chart }: Props) {
  const { symbol, venue } = state.want
  const bars = useMemo(() => minuteBars(state.tradingDay, state.candles, frame, venue), [state.tradingDay, state.candles, frame, venue])
  const session = sessionOf(venue)

  // 여러 분 봉은 1분봉 몇백 개가 있어야 하루가 보인다. 더 없다고 할 때까지 이어 받는다
  useEffect(() => {
    if (frame !== '1m') onOlder()
  }, [frame, state.candles, state.older, onOlder])

  // 빈 차트는 띄우지 않는다
  if (!bars.length) return <p className="live-empty sub">{state.unavailable || state.link === 'off' ? '' : '분봉을 기다리는 중이에요.'}</p>
  // 처음 너비는 1분봉은 한 시간, 여러 분 봉은 하루가 들어가게 잡는다
  return <CandleChart {...chart} bars={bars} frame={frame} session={session} stream={`${symbol}:${venue}`} minBars={Math.min(60, perDay(frame, session))} onEdge={onOlder} />
}
