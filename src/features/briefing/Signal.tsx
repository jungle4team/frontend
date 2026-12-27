// 종합 시그널의 위쪽 세 칸: 시장 지표, 투자자별 순매수, 장 마감 요약
import { useState } from 'react'
import { changeClass, formatSigned } from '../../shared/format'
import { closingSummary, monthDay, signedEok } from './feed'
import { Toggles } from './Toggles'
import type { FlowSpan, Investors, MarketIndex } from './types'
import './Briefing.css'

export function IndexGrid({ indexes, lastDay }: { indexes: MarketIndex[]; lastDay: string }) {
  return (
    <section className="br-panel br-index" aria-labelledby="br-index-title">
      <header>
        <h2 id="br-index-title">시장 지표</h2>
        <span className="br-meta sub">{monthDay(lastDay)} 마감 기준</span>
        <span className="mock-tag">예시 데이터</span>
      </header>
      <ul>
        {indexes.map((index) => (
          <li key={index.name}>
            <span className="sub">{index.name}</span>
            <b>{index.value}</b>
            <small className={index.changePct === null ? undefined : changeClass(index.changePct)}>
              {index.changePct === null ? '\u00a0' : `${formatSigned(index.changePct, 2)}%`}
            </small>
          </li>
        ))}
      </ul>
    </section>
  )
}

const SPANS = [
  { value: '1', label: '하루' },
  { value: '5', label: '5일' },
  { value: '20', label: '20일' },
] as const

// 0을 가운데에 두고 산 것은 오른쪽, 판 것은 왼쪽
function FlowBars({ market, amounts }: { market: string; amounts: Investors }) {
  const max = Math.max(1, ...Object.values(amounts).map(Math.abs))
  const width = (value: number) => ({ width: `${((Math.abs(value) / max) * 100).toFixed(1)}%` })
  return (
    <div>
      <h3>{market}</h3>
      <ul>
        {Object.entries(amounts).map(([who, value]) => (
          <li key={who}>
            <span>{who}</span>
            <em className="sold">{value < 0 && <i style={width(value)} />}</em>
            <em>{value > 0 && <i style={width(value)} />}</em>
            <b className={changeClass(value)}>{signedEok(value)}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function InvestorFlows({ spans, lastDay }: { spans: FlowSpan[]; lastDay: string }) {
  const [days, setDays] = useState<(typeof SPANS)[number]['value']>('1')
  const span = spans.find((item) => String(item.days) === days) ?? spans[0]
  return (
    <section className="br-panel br-flows" aria-labelledby="br-flows-title">
      <header>
        <h2 id="br-flows-title">투자자별 순매수</h2>
        <span className="br-meta sub">{span.days === 1 ? monthDay(lastDay) : `${monthDay(span.from)}부터`}</span>
        <Toggles label="기간" options={SPANS} value={days} onChange={setDays} />
      </header>
      <div className="br-flow-columns">
        <FlowBars market="코스피" amounts={span.kospi} />
        <FlowBars market="코스닥" amounts={span.kosdaq} />
      </div>
    </section>
  )
}

type SummaryProps = { indexes: MarketIndex[]; kospi: Investors; sectorNote: string; lastDay: string }

export function ClosingSummary({ indexes, kospi, sectorNote, lastDay }: SummaryProps) {
  return (
    <section className="br-panel br-summary" aria-labelledby="br-summary-title">
      <header>
        <i className="br-ai" aria-hidden="true" />
        <h2 id="br-summary-title">장 마감 요약</h2>
        <span className="br-meta sub">{monthDay(lastDay)}, AI</span>
      </header>
      <ul>
        {closingSummary(indexes, kospi, sectorNote).map((line, i) => (
          <li key={i}>
            {line.map((part, j) =>
              typeof part === 'string' ? (
                part
              ) : (
                <span key={j} className={changeClass(part.tone)}>
                  {part.text}
                </span>
              ),
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
