// 성과 리포트: 끝난 기간에 팔아서 얼마를 벌었는지
import { useMemo, useState } from 'react'
import { balance, todayOrders } from '../account/mock'
import { Breakdown, Calendar, Curve, Kpis, Summary, Swing } from './Detail'
import { buildHistory, change, monthDay, periodLabel, periods, steps, swing } from './history'
import { LOSS_LIMIT } from './mock'
import { Panel } from './Panel'
import { setPrefs, usePrefs } from './prefs'
import { ReportList } from './ReportList'

export function Report() {
  const history = useMemo(() => {
    const account = balance()
    return buildHistory({ holdings: account.holdings, orders: todayOrders(), cashKrw: account.d2EstimatedDepositKrw })
  }, [])
  const { kind, alerts } = usePrefs()
  const [picked, setPicked] = useState<string | null>(null)
  const { rows, next } = useMemo(() => {
    const { list, next } = periods(history, kind)
    return { rows: list.map((period) => ({ period, result: change(history, period.start, period.last) })), next }
  }, [history, kind])
  const record = useMemo(() => swing(history, LOSS_LIMIT), [history])

  if (!rows.length)
    return (
      <Panel title="성과 리포트">
        <p className="an-void sub">아직 발행한 리포트가 없어요. 체결이 생기면 기간이 끝난 뒤에 만들어져요.</p>
      </Panel>
    )

  const found = rows.findIndex((row) => row.period.key === picked)
  const index = found < 0 ? rows.length - 1 : found
  const { period, result } = rows[index]
  const parts = steps(history, period)
  const move = (by: number) => setPicked(rows[index + by].period.key)

  return (
    <>
      <ReportList
        rows={rows}
        selected={period}
        next={next}
        kind={kind}
        onKind={(value) => {
          setPicked(null)
          setPrefs({ kind: value })
        }}
        onSelect={setPicked}
        alert={alerts[kind] ?? false}
        onAlert={(on) => setPrefs({ alerts: { ...alerts, [kind]: on } })}
      />
      <div className="an-head">
        <h2>{periodLabel(period)} 리포트</h2>
        <span className="sub">
          {monthDay(period.start)} ~ {monthDay(period.last)}, {monthDay(period.published)} 발행
        </span>
        <span className="mock-tag">예시 데이터</span>
        <span className="an-nav">
          <button type="button" className="an-button" disabled={index === 0} onClick={() => move(-1)}>
            이전
          </button>
          <button type="button" className="an-button" disabled={index === rows.length - 1} onClick={() => move(1)}>
            다음
          </button>
        </span>
      </div>
      <Kpis result={result} />
      <Summary period={period} result={result} before={rows[index - 1]} />
      <div className="an-two">
        <Curve steps={parts} />
        <Calendar steps={parts} kind={kind} />
      </div>
      <Breakdown result={result} />
      <Swing record={record} lossLimit={LOSS_LIMIT} />
    </>
  )
}
