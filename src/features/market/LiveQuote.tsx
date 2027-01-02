import { changeClass, formatNumber, formatSigned } from '../../shared/format'
import { referencePrice, type MarketState } from './state'
import '../stock/StockHeader.css'
import './market.css'

/** 현재가·등락률과 방금 체결. 값이 없으면 비우고, 0은 0으로 적는다 */
export function LiveQuote({ state, name, flags }: { state: MarketState; name?: string; flags?: string[] }) {
  const { tick } = state
  const change = tick?.changePercent ?? null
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
            {flags?.map((flag) => (
              <span key={flag} className="stock-flag">
                {flag}
              </span>
            ))}
          </>
        )}
        <strong>
          {tick ? formatNumber(tick.price) : '–'}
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
          <dd>{tick ? formatNumber(tick.cumulativeVolume) : '–'}</dd>
        </div>
        <div>
          <dt>체결강도</dt>
          <dd>{strength === null ? '–' : `${strength.toFixed(2)}%`}</dd>
        </div>
      </dl>
    </div>
  )
}
