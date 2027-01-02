// 주요 일정 달력. 날짜를 누르면 그날 일정이 아래에 나온다
import { useState } from 'react'
import { koreaToday, monthCells, monthOf, monthTitle, pickDay, shiftMonth } from './calendar'
import { monthDay, weekday } from './feed'
import { Toggles } from './Toggles'
import type { MarketEvent } from './types'
import './Briefing.css'

const SCOPES = [
  { value: 'all', label: '전체' },
  { value: 'mine', label: '보유·관심' },
] as const

/** 한 칸에 이름까지 보여 줄 일정 수. 넘으면 '+1'처럼 센다 */
const IN_CELL = 2

type Props = {
  events: MarketEvent[]
  held: string[]
  watched: string[]
  onOpenStock: (symbol: string) => void
}

export function EventList({ events, held, watched, onOpenStock }: Props) {
  const [scope, setScope] = useState<(typeof SCOPES)[number]['value']>('all')
  const today = koreaToday()
  // 달을 넘길 수 있는 범위를 정하려고 오늘과 일정 날짜를 빠른 날부터 늘어놓는다
  const dates = [today, ...events.map((event) => event.date)].sort()
  const first = monthOf(dates[0])
  const last = monthOf(dates.at(-1)!)
  const [month, setMonth] = useState(() => monthOf(events.map((event) => event.date).sort().find((date) => date >= today) ?? today))
  const [picked, setPicked] = useState<string | null>(null)

  const mine = new Set([...held, ...watched])
  const shown = scope === 'all' ? events : events.filter((event) => event.symbol && mine.has(event.symbol))
  const on = (date: string) => shown.filter((event) => event.date === date)
  // 고른 날이 보이는 달에 없으면 다시 정한다
  const day = picked && monthOf(picked) === month ? picked : pickDay(shown.map((event) => event.date).sort(), month, today)
  const list = day ? on(day) : []

  return (
    <section className="br-panel br-event-panel" aria-labelledby="br-events-title">
      <header>
        <h2 id="br-events-title">주요 일정</h2>
        <span className="br-meta">
          <Toggles label="종목" options={SCOPES} value={scope} onChange={setScope} />
        </span>
        <span className="mock-tag">예시 데이터</span>
      </header>

      <div className="br-month">
        <button type="button" aria-label="이전 달" disabled={month <= first} onClick={() => setMonth(shiftMonth(month, -1))}>
          ‹
        </button>
        <h3 aria-live="polite">{monthTitle(month)}</h3>
        <button type="button" aria-label="다음 달" disabled={month >= last} onClick={() => setMonth(shiftMonth(month, 1))}>
          ›
        </button>
      </div>

      <div className="br-grid">
        {['일', '월', '화', '수', '목', '금', '토'].map((name) => (
          <span key={name} className="br-weekday sub" aria-hidden="true">
            {name}
          </span>
        ))}
        {monthCells(month).map((date, i) => {
          if (!date) return <span key={i} />
          const items = on(date)
          // 일요일과 국내 휴장일은 붉게. '보유·관심'으로 걸러도 휴장일 표시는 남는다
          const closed = weekday(date) === '일' || events.some((event) => event.date === date && event.kind === '휴장' && event.title.startsWith('국내'))
          return (
            <button
              key={date}
              type="button"
              className="br-cell"
              aria-pressed={date === day}
              aria-current={date === today ? 'date' : undefined}
              aria-label={`${monthDay(date)} ${weekday(date)}요일, 일정 ${items.length}건`}
              onClick={() => setPicked(date)}
            >
              <b className={closed ? 'closed' : undefined}>{Number(date.slice(8))}</b>
              {items.slice(0, IN_CELL).map((event) => (
                <span key={event.title} className="br-chip-event" data-mine={event.symbol && mine.has(event.symbol) ? '' : undefined}>
                  {event.title}
                </span>
              ))}
              {items.length > IN_CELL && <span className="br-more sub">+{items.length - IN_CELL}</span>}
            </button>
          )
        })}
      </div>

      {list.length === 0 ? (
        <p className="br-day-none sub">{shown.some((event) => monthOf(event.date) === month) ? '이 날은 일정이 없어요.' : '이 달에는 일정이 없어요.'}</p>
      ) : (
        <>
          <h3 className="br-day">
            {monthDay(day!)} ({weekday(day!)})
          </h3>
          <ul className="br-calendar">
            {list.map((event) => (
              <li key={event.title}>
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
        </>
      )}
    </section>
  )
}
