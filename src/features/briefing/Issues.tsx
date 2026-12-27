// 같은 일의 기사와 공시를 묶은 카드
import { useState } from 'react'
import { changeClass, formatSigned } from '../../shared/format'
import { monthDay, type Lookup, type RankedIssue } from './feed'
import './Briefing.css'

const FIRST_SHOWN = 6

type Props = {
  issues: RankedIssue[]
  lookup: Lookup
  /** 오늘 등락률(%) */
  rateOf: (symbol: string) => number
  onOpenStock: (symbol: string) => void
}

export function IssueCards({ issues, lookup, rateOf, onOpenStock }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  const [more, setMore] = useState(false)
  const shown = more ? issues : issues.slice(0, FIRST_SHOWN)
  return (
    <section className="br-panel br-issue-panel" aria-labelledby="br-issues-title">
      <header>
        <i className="br-ai" aria-hidden="true" />
        <h2 id="br-issues-title">이슈</h2>
        <span className="br-meta sub">{issues.some((issue) => issue.weight > 0) ? '내 보유 비중이 큰 것부터' : '기사와 공시가 많은 것부터'}</span>
      </header>
      <ul className="br-issues">
        {shown.map((issue) => {
          const counts = (['기사', '공시'] as const)
            .map((kind) => [kind, issue.news.filter((item) => item.kind === kind).length] as const)
            .filter(([, count]) => count > 0)
            .map(([kind, count]) => `${kind} ${count}건`)
            .join(', ')
          return (
            <li key={issue.id} className="br-card">
              <p className="br-chips">
                {issue.symbols.map((symbol) => {
                  const stock = lookup(symbol)
                  if (!stock) return null
                  const rate = rateOf(symbol)
                  return (
                    <button key={symbol} type="button" onClick={() => onOpenStock(symbol)}>
                      {stock.name} <b className={changeClass(rate)}>{formatSigned(rate, 2)}%</b>
                    </button>
                  )
                })}
                {issue.weight >= 0.5 && <span className="br-mine">내 비중 {Math.round(issue.weight) || 1}%</span>}
              </p>
              <h3>{issue.title}</h3>
              <p className="sub">{issue.line}</p>
              <button type="button" className="br-link" aria-expanded={open === issue.id} onClick={() => setOpen(open === issue.id ? null : issue.id)}>
                {counts} {open === issue.id ? '접기' : '보기'}
              </button>
              {open === issue.id && (
                <ul className="br-sources">
                  {issue.news.map((item) => (
                    <li key={item.id}>
                      <p>
                        <em className="sub">{item.kind}</em>
                        {item.title}
                      </p>
                      <p className="sub">
                        {monthDay(item.date)} {item.time}, {item.source}. {item.text}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      {issues.length > FIRST_SHOWN && (
        <button type="button" className="br-all" aria-expanded={more} onClick={() => setMore(!more)}>
          {more ? '접기' : `이슈 ${issues.length - FIRST_SHOWN}개 더 보기`}
        </button>
      )}
    </section>
  )
}
