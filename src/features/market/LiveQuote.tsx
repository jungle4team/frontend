import { changeClass, formatNumber, formatSigned } from '../../shared/format'
import type { Quote } from '../stock/quotes'
import { referencePrice, type MarketState } from './state'
import '../stock/StockHeader.css'
import './market.css'

/** 현재가·등락률과 방금 체결. 실시간 체결이 아직 없으면 조회한 현재가(quote)를 적는다. 값이 없으면 비우고, 0은 0으로 적는다 */
export function LiveQuote({ state, name, quote }: { state: MarketState; name?: string; quote?: Quote }) {
  const { tick } = state
  const price = tick?.price ?? quote?.price ?? null
  const change = tick ? tick.changePercent : quote ? (quote.price / quote.prevClose - 1) * 100 : null
  const volume = tick?.cumulativeVolume ?? quote?.volume
  const old = tick !== null && referencePrice(state) === null
  // 체결강도는 참고가를 쓸 수 있을 때만 보인다. 늦거나 끊기면 대시
  const strength = old ? null : (tick?.tradeStrengthPercent ?? null)

  return (
    <div className="live-quote" data-old={old || undefined}>
      <header className="stock-header">
        {name && (
          <>
            <h1>{name}</h1>
            <span className="sub">{state.want.symbol}</span>
            {quote?.flags?.map((flag) => (
              <span key={flag} className="stock-flag">
                {flag}
              </span>
            ))}
          </>
        )}
        <strong>
          {price === null ? '–' : formatNumber(price)}
          <small>원</small>
        </strong>
        <span className={change === null ? '' : changeClass(change)}>{change === null ? '–' : `${formatSigned(change, 2)}%`}</span>
        {state.source && <span className="mock-tag">{state.source === 'REPLAY' ? '재생 데이터' : '실시간'}</span>}
      </header>
      <dl className="live-numbers">
        <div>
          <dt>체결</dt>
          <dd>{tick ? `${formatNumber(tick.quantity)}주` : '–'}</dd>
        </div>
        <div>
          <dt>거래량</dt>
          <dd>{volume === undefined ? '–' : formatNumber(volume)}</dd>
        </div>
        <div>
          <dt>체결강도</dt>
          <dd>{strength === null ? '–' : `${strength.toFixed(2)}%`}</dd>
        </div>
      </dl>
    </div>
  )
}
