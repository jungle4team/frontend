// 다가오는 주요 일정
import { useState } from 'react'
import { monthDay, weekday } from './feed'
import { Toggles } from './Toggles'
import type { MarketEvent } from './types'
import './Briefing.css'

const SCOPES = [
  { value: 'all', label: '전체' },
  { value: 'mine', label: '보유·관심' },
] as const

type Props = {
  events: MarketEvent[]
  held: string[]
  watched: string[]
  onOpenStock: (symbol: string) => void
}

export function EventList({ events, held, watched, onOpenStock }: Props) {
  const [scope, setScope] = useState<(typeof SCOPES)[number]['value']>('all')
  const mine = new Set([...held, ...watched])
  const shown = scope === 'all' ? events : events.filter((event) => event.symbol && mine.has(event.symbol))
  return (
    <section className="br-panel br-event-panel" aria-labelledby="br-events-title">
      <header>
        <h2 id="br-events-title">주요 일정</h2>
        <span className="br-meta">
          <Toggles label="종목" options={SCOPES} value={scope} onChange={setScope} />
        </span>
        <span className="mock-tag">예시 데이터</span>
      </header>
      {shown.length === 0 ? (
        <div className="br-empty sub">다가오는 일정이 없어요.</div>
      ) : (
        <ul className="br-calendar">
          {shown.map((event, i) => (
            <li key={`${event.date} ${event.title}`}>
              {shown[i - 1]?.date !== event.date && (
                <h3 className="br-day">
                  {monthDay(event.date)} ({weekday(event.date)})
                </h3>
              )}
              <div className="br-event">
                <em className="sub">{event.kind}</em>
                {event.symbol ? (
                  <button type="button" onClick={() => onOpenStock(event.symbol!)}>
                    {event.title}
                  </button>
                ) : (
                  <span>{event.title}</span>
                )}
                {event.symbol && held.includes(event.symbol) && <span className="br-mine">보유</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
