// 리포트 모아보기: 실현 수익률 막대와 목록. 막대를 누르면 아래에 그 리포트가 나온다
import { useLayoutEffect, useRef, useState } from 'react'
import { changeClass } from '../../shared/format'
import { Segmented } from '../../shared/ui/Segmented'
import { percent, signedWon } from './format'
import { monthDay, periodLabel, type change, type Kind, type Period } from './history'
import { Panel } from './Panel'

const KINDS = [
  { value: 'week', label: '주간' },
  { value: 'month', label: '월간' },
  { value: 'quarter', label: '분기' },
  { value: 'year', label: '연간' },
] as const

export type Row = { period: Period; result: ReturnType<typeof change> }

type Props = {
  rows: Row[]
  selected: Period
  next: Period | null
  kind: Kind
  onKind: (kind: Kind) => void
  onSelect: (key: string) => void
  alert: boolean
  onAlert: (on: boolean) => void
}

export function ReportList({ rows, selected, next, kind, onKind, onSelect, alert, onAlert }: Props) {
  const [table, setTable] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const gains = rows.filter((row) => row.result.confirmed > 0).length
  const losses = rows.filter((row) => row.result.confirmed < 0).length
  const peak = Math.max(0.01, ...rows.map((row) => Math.abs(row.result.rate)))
  // 가장 좋았던 것, 나빴던 것, 고른 것만 숫자를 적는다
  const rates = rows.map((row) => row.result.rate)
  const best = Math.max(...rates)
  const worst = Math.min(...rates)

  // 고른 막대가 보이게. 옆으로만 옮겨서 화면은 밀리지 않는다
  useLayoutEffect(() => {
    const bar = strip.current
    const on = bar?.querySelector('[aria-pressed="true"]')
    if (!bar || !on) return
    const inside = bar.getBoundingClientRect()
    const item = on.getBoundingClientRect()
    if (item.right > inside.right) bar.scrollLeft += item.right - inside.right
    else if (item.left < inside.left) bar.scrollLeft += item.left - inside.left
  }, [selected.key, kind])

  return (
    <Panel title="리포트 모아보기" meta={<Segmented label="리포트 종류" options={KINDS} value={kind} onChange={onKind} />}>
      <p className="sub">
        {rows.length}개 가운데 이익 {gains}개, 손실 {losses}개. 막대는 실현 수익률이에요.
      </p>
      <div className="an-strip" ref={strip}>
        {rows.map(({ period, result }) => {
          const { rate } = result
          const on = period.key === selected.key
          const height = `${((Math.abs(rate) / peak) * 100).toFixed(1)}%`
          return (
            <button
              key={period.key}
              type="button"
              aria-pressed={on}
              aria-label={`${periodLabel(period)} ${percent(rate)}`}
              title={`${periodLabel(period)} ${percent(rate)}, ${signedWon(result.confirmed)}`}
              onClick={() => onSelect(period.key)}
            >
              <span className={`an-value ${changeClass(rate)}`} data-off={!on && rate !== best && rate !== worst}>
                {percent(rate)}
              </span>
              <span className="an-rise">{rate > 0 && <i style={{ height }} />}</span>
              <span className="an-fall">{rate < 0 && <i style={{ height }} />}</span>
              <span>{periodLabel(period, true)}</span>
            </button>
          )
        })}
      </div>
      {table && (
        <div className="an-scroll">
          <table className="an-table">
            <thead>
              <tr>
                {['리포트', '발행일', '실현 수익률', '실현손익', '승률', '체결', '계좌 전체 변화'].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map(({ period, result }) => {
                const all = result.confirmed + result.unrealized
                return (
                  <tr key={period.key} data-on={period.key === selected.key}>
                    <th scope="row">
                      <button type="button" onClick={() => onSelect(period.key)}>
                        {periodLabel(period)}
                      </button>
                    </th>
                    <td>{monthDay(period.published)}</td>
                    <td className={changeClass(result.rate)}>{percent(result.rate)}</td>
                    <td className={changeClass(result.realized)}>{signedWon(result.realized)}</td>
                    <td>{result.win === null ? '–' : `${result.win.toFixed(0)}%`}</td>
                    <td>{result.count}건</td>
                    <td className={changeClass(all)}>{signedWon(all)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="an-foot">
        <button type="button" className="an-button" aria-expanded={table} onClick={() => setTable(!table)}>
          {table ? '목록 접기' : '목록으로 비교하기'}
        </button>
        {next && (
          <span className="sub">
            다음 리포트는 {periodLabel(next)}, {monthDay(next.published)} {kind === 'week' ? '장 마감 뒤 ' : ''}발행 예정
          </span>
        )}
        <button type="button" className="an-button" aria-pressed={alert} onClick={() => onAlert(!alert)}>
          {alert ? '알림 신청됨' : '새 리포트 알림 받기'}
        </button>
      </div>
    </Panel>
  )
}
