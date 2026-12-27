// 행동 로그의 아래쪽: 분석이 나온 기록 원본과 기록 관리
import { useState } from 'react'
import { STOCKS } from '../stock/mock'
import { percent } from './format'
import { monthDay } from './history'
import { clearRecords, RECORDS, SCREEN_NAMES, setRecording, type Buy, type RecordKind, type Records, type Screen } from './log'
import { Panel } from './Panel'
import type { Reasons } from './reasons'

const nameOf = (symbol: string) => STOCKS.find((stock) => stock.symbol === symbol)?.name ?? symbol

const FILTERS = ['전체', '종목 조회', '주문 전에 본 화면', '급등락 때 접속·주문', '매수 이유'] as const
type Filter = (typeof FILTERS)[number]

/** 적은 글을 따옴표로 옮기고, 마지막 글자에 받침이 있으면 '이라고'를 붙인다 */
function quoted(text: string) {
  const last = text.match(/[가-힣](?=[^가-힣]*$)/)?.[0]
  return `“${text}”${last && (last.charCodeAt(0) - 0xac00) % 28 ? '이라고' : '라고'}`
}

type Entry = { time: number; when: string; kind: Filter; tag: string; text: string }

/** 지운 뒤에는 그 뒤에 연 종목만 남는다 */
function entries(records: Records, buys: Buy[], reasons: Reasons['list']): Entry[] {
  const { on, views } = records
  const out: Entry[] = []
  if (on.views)
    for (const view of views.slice(0, 20)) {
      const when = new Date(view.time).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      out.push({ time: view.time, when, kind: '종목 조회', tag: '조회', text: `${nameOf(view.symbol)} 화면을 봄` })
    }
  for (const buy of buys.slice(0, 40)) {
    const when = `${monthDay(buy.day)} ${buy.time.slice(0, 5)}`
    const seen = (Object.keys(SCREEN_NAMES) as Screen[]).filter((key) => buy.near[key]).map((key) => SCREEN_NAMES[key])
    if (on.screens)
      out.push({ time: buy.day, when, kind: '주문 전에 본 화면', tag: '주문 전', text: `${nameOf(buy.symbol)} 매수, ${seen.length ? seen.join(', ') : '아무 화면도'} 보고 주문` })
    if (on.surge && Math.abs(buy.change) >= 5) out.push({ time: buy.day + 1, when, kind: '급등락 때 접속·주문', tag: '급등락', text: `${nameOf(buy.symbol)} ${percent(buy.change, 1)}일 때 매수` })
  }
  if (on.why)
    for (const [symbol, reason] of Object.entries(reasons))
      out.push({ time: Date.parse(`2026-${reason.at.replace('.', '-')}`) || 0, when: reason.at.replace('.', '/'), kind: '매수 이유', tag: '매수 이유', text: `${nameOf(symbol)}에 ${quoted(reason.text)} 적음` })
  return out.sort((a, b) => b.time - a.time)
}

export function RecordList({ records, buys, reasons }: { records: Records; buys: Buy[]; reasons: Reasons['list'] }) {
  const [filter, setFilter] = useState<Filter>('전체')
  const [more, setMore] = useState(false)
  const all = entries(records, buys, reasons)
  const found = filter === '전체' ? all : all.filter((entry) => entry.kind === filter)
  const shown = more ? found : found.slice(0, 8)
  return (
    <Panel title="기록 원본" meta="위 분석이 나온 근거, 최근순">
      <div className="an-chips" role="group" aria-label="기록 종류">
        {FILTERS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={filter === name}
            onClick={() => {
              setFilter(name)
              setMore(false)
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {shown.length ? (
        <ul className="an-entries">
          {shown.map((entry, i) => (
            <li key={i}>
              <span className="sub">{entry.when}</span>
              <em className="an-badge">{entry.tag}</em>
              <span>{entry.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="an-void sub">이 종류의 기록이 없어요</p>
      )}
      {found.length > 8 && (
        <button type="button" className="an-button an-more" onClick={() => setMore(!more)}>
          {more ? '접기' : `더 보기 ${found.length - 8}개`}
        </button>
      )}
    </Panel>
  )
}

export function Manage({ on, cleared }: { on: Record<RecordKind, boolean>; cleared: boolean }) {
  // 지우기는 두 번 눌러야 한다
  const [asked, setAsked] = useState(false)
  return (
    <Panel title="기록 관리" offLimits>
      <p className="sub">본인만 볼 수 있고 내 계좌의 분석에만 써요. 끄면 그때부터 모으지 않아요.</p>
      <ul className="an-toggles">
        {RECORDS.map(([kind, label]) => (
          <li key={kind}>
            <label>
              {label}
              <input type="checkbox" checked={on[kind]} onChange={(event) => setRecording(kind, event.target.checked)} />
            </label>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="an-button an-clear"
        data-ask={asked || undefined}
        disabled={cleared}
        onBlur={() => setAsked(false)}
        onClick={() => {
          if (!asked) return setAsked(true)
          setAsked(false)
          clearRecords()
        }}
      >
        {cleared ? '쌓인 기록을 지웠어요' : asked ? '한 번 더 누르면 지워요' : '쌓인 기록 지우기'}
      </button>
    </Panel>
  )
}
