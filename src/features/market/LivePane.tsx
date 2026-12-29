import type { ComponentProps, ReactNode } from 'react'
import { Segmented } from '../../shared/ui/Segmented'
import { useStockNames } from '../stock/catalog'
import { useRecent, useWatched } from '../stock/watch'
import { FeedStatus } from './FeedStatus'
import { LiveChart } from './LiveChart'
import { LiveQuote } from './LiveQuote'
import { PairBook } from './PairBook'
import { visibleBook } from './state'
import type { Venue } from './types'
import type { Market } from './useMarket'
import { MINUTE_FRAMES, VENUES, type MinuteFrame } from './view'
import './market.css'

type Props = {
  market: Market
  onSymbol: (symbol: string) => void
  onVenue: (venue: Venue) => void
  frame: MinuteFrame
  onFrame: (frame: MinuteFrame) => void
  chart: Omit<ComponentProps<typeof LiveChart>, 'state' | 'label' | 'drawing' | 'frame' | 'onOlder'>
  /** 윗줄 끝에 놓을 단추 */
  children?: ReactNode
}

/** 두 종목 보기의 한 칸. 칸마다 소켓이 따로여서 값이 섞이지 않는다 */
export function LivePane({ market, onSymbol, onVenue, frame, onFrame, chart, children }: Props) {
  const { state } = market
  const { symbol, venue } = state.want
  // 보고 있는 종목, 관심 종목, 최근 본 종목 차례
  const choices = [...new Set([symbol, ...useWatched().symbols, ...useRecent()])]
  const nameOf = useStockNames()
  const name = nameOf(symbol)
  const frameLabel = MINUTE_FRAMES.find((item) => item.value === frame)!.label

  return (
    <section className="live-pane" aria-label={`${name} 시세`}>
      <div className="pane-bar">
        <select aria-label="종목" value={symbol} onChange={(event) => onSymbol(event.target.value)}>
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {nameOf(choice)}
            </option>
          ))}
        </select>
        <Segmented label={`${name} 시장`} options={VENUES} value={venue} onChange={onVenue} />
        <select aria-label={`${name} 봉 주기`} value={frame} onChange={(event) => onFrame(event.target.value as MinuteFrame)}>
          {MINUTE_FRAMES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        {children}
      </div>
      <LiveQuote state={state} />
      <FeedStatus market={market} />
      <div className="pane-chart">
        <LiveChart {...chart} state={state} frame={frame} onOlder={market.loadOlder} label={`${name} ${frameLabel}봉 차트`} />
      </div>
      {!state.unavailable && state.link !== 'off' && <PairBook book={visibleBook(state)} name={name} />}
    </section>
  )
}
