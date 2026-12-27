// 행동 로그의 분석 칸: 성향, 조회, 주문 전에 본 화면, 급등락, 보유 기간, 산 뒤 성과, 최근 매수
import type { KeyboardEvent } from 'react'
import { changeClass } from '../../shared/format'
import { STOCKS } from '../stock/mock'
import { percent } from './format'
import { monthDay } from './history'
import { median, SCREEN_NAMES, stopKept, viewCounts, visits, type Buy, type Screen, type styleOf } from './log'
import { Panel } from './Panel'
import { GOALS } from './reasons'
import type { Row } from './risk'

const nameOf = (symbol: string) => STOCKS.find((stock) => stock.symbol === symbol)?.name ?? symbol
const off = (on: boolean) => (on ? undefined : '지금은 모으지 않아요')

function Bars({ items }: { items: [label: string, width: number, value: string][] }) {
  return (
    <ul className="an-rank an-short">
      {items.map(([label, width, value]) => (
        <li key={label}>
          <span>{label}</span>
          <em>
            <i style={{ width: `${Math.min(100, width).toFixed(0)}%` }} />
          </em>
          <b>{value}</b>
        </li>
      ))}
    </ul>
  )
}

export function Style({ style, filled }: { style: NonNullable<ReturnType<typeof styleOf>>; filled: number }) {
  return (
    <Panel title={style.name} className="an-style" meta={`매일 장 마감 뒤 갱신, 체결 ${filled}건 누적`}>
      <p className="an-lead">{style.line}</p>
      <p>
        근거: 매수 {style.total}번 가운데 재무·공시를 본 건 {style.finance.toFixed(0)}%, 뉴스를 본 건 {style.news.toFixed(0)}%예요. 보유 기간은 가운데 값으로 {style.hold.toFixed(0)}거래일이에요.
      </p>
      <p className="sub">
        닮은 투자자 <b>{style.who}</b>. {style.fact}
        <br />
        다른 점: {style.diff}
      </p>
    </Panel>
  )
}

export function Sectors({ opened, rows, on }: { opened: { symbol: string }[]; rows: Row[]; on: boolean }) {
  const views = viewCounts(opened)
  const all = views.reduce((sum, view) => sum + view.count, 0) || 1
  const seen = new Map<string, number>()
  for (const view of views) seen.set(view.sector, (seen.get(view.sector) ?? 0) + view.count)
  const stock = rows.reduce((sum, row) => sum + row.value, 0) || 1
  const mine = new Map<string, number>()
  for (const row of rows) mine.set(row.sector, (mine.get(row.sector) ?? 0) + row.value)
  const top = [...seen].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const seenShare = (sector: string) => ((seen.get(sector) ?? 0) / all) * 100
  const heldShare = (sector: string) => ((mine.get(sector) ?? 0) / stock) * 100
  const notBought = views.find((view) => !rows.some((row) => row.symbol === view.symbol))
  const rarely = rows.map((row) => ({ row, count: views.find((view) => view.symbol === row.symbol)?.count ?? 0 })).sort((a, b) => a.count - b.count)[0]
  const [first] = top[0]

  return (
    <Panel title="종목·섹터 조회" meta={off(on)}>
      <p className="an-lead">
        조회의 {seenShare(first).toFixed(0)}%가 {first}이고, 보유 주식은 {heldShare(first).toFixed(0)}%가 {first}예요
      </p>
      <p className="an-legend sub">
        <span className="an-mine" />
        조회 비중 <span className="an-market" />
        보유 비중
      </p>
      <ul className="an-pair">
        {top.map(([sector]) => (
          <li key={sector}>
            <span>{sector}</span>
            <em>
              <i className="an-mine" style={{ width: `${seenShare(sector).toFixed(1)}%` }} />
              <i className="an-market" style={{ width: `${heldShare(sector).toFixed(1)}%` }} />
            </em>
            <b>
              {seenShare(sector).toFixed(0)}%<small className="sub">{heldShare(sector).toFixed(0)}%</small>
            </b>
          </li>
        ))}
      </ul>
      <dl className="an-kv">
        <div>
          <dt>많이 봤지만 사지 않은 종목</dt>
          <dd>{notBought ? `${notBought.name} ${notBought.count}회` : '–'}</dd>
        </div>
        <div>
          <dt>들고 있지만 거의 안 본 종목</dt>
          <dd>{rarely ? `${rarely.row.name} ${rarely.count}회` : '–'}</dd>
        </div>
      </dl>
    </Panel>
  )
}

export function Screens({ buys, on }: { buys: Buy[]; on: boolean }) {
  const rate = (test: (buy: Buy) => boolean) => (buys.filter(test).length / buys.length) * 100
  const bar = (label: string, value: number): [string, number, string] => [label, value, `${value.toFixed(0)}%`]
  const seen = (when: 'near' | 'far', key: Screen) => bar(SCREEN_NAMES[key], rate((buy) => buy[when][key]))
  const finance = (when: 'near' | 'far') => bar('재무·공시', rate((buy) => buy[when].fin || buy[when].file))
  const without = Math.round(rate((buy) => !buy.seenFinance) / 10)
  return (
    <Panel title="주문 전에 본 화면" meta={off(on)}>
      <p className="an-lead">{without ? `매수 10번 중 ${without}번은 재무·공시를 안 보고 샀어요` : '거의 매번 재무·공시를 보고 샀어요'}</p>
      <h3>고를 때, 주문 7일 전부터 1시간 전까지</h3>
      <Bars items={[seen('far', 'news'), seen('far', 'chart'), finance('far'), seen('far', 'ai')]} />
      <h3>들어갈 때, 주문 직전 1시간</h3>
      <Bars items={[seen('near', 'chart'), seen('near', 'book'), seen('near', 'news'), finance('near'), seen('near', 'ai')]} />
      <p className="sub an-caution">앱에서 산 {buys.length}건 기준이에요.</p>
    </Panel>
  )
}

const RANGES: [label: string, from: number, to: number][] = [
  ['5% 이상 하락', -Infinity, -5],
  ['2~5% 하락', -5, -2],
  ['±2% 안', -2, 2],
  ['2~5% 상승', 2, 5],
  ['5% 이상 상승', 5, Infinity],
]

export function Surge({ buys, on }: { buys: Buy[]; on: boolean }) {
  const counts = RANGES.map(([label, from, to]): [string, number] => [label, buys.filter((buy) => buy.change >= from && buy.change < to).length])
  const max = Math.max(1, ...counts.map(([, count]) => count))
  const visit = visits()
  const rate = (test: (buy: Buy) => boolean) => (buys.filter(test).length / buys.length) * 100
  return (
    <Panel title="급등락 때 접속·주문" meta={off(on)}>
      <p className="an-lead">매수의 {rate((buy) => buy.change >= 5).toFixed(0)}%는 그날 5% 이상 오른 종목이었어요</p>
      <Bars items={counts.map(([label, count]) => [label, (count / max) * 100, `${count}건`])} />
      <p className="sub an-caution">살 때 그 종목의 당일 등락률</p>
      <dl className="an-kv">
        <div>
          <dt>하루 접속, 평소 / 코스피 급등락일</dt>
          <dd>
            {visit.usual.toFixed(1)}회 / {visit.big.toFixed(1)}회
          </dd>
        </div>
        <div>
          <dt>장 시작 30분 안에 낸 주문</dt>
          <dd>{rate((buy) => buy.time < '09:30').toFixed(0)}%</dd>
        </div>
      </dl>
    </Panel>
  )
}

export function Holding({ days, buys, stop, onStop }: { days: number[]; buys: Buy[]; stop: number; onStop: (stop: number) => void }) {
  const middle = (list: Buy[]) => {
    const value = median(list.map((buy) => buy.held))
    return value === null ? '–' : `${value.toFixed(0)}일`
  }
  const kept = stopKept(days, buys, stop)
  const commit = (input: HTMLInputElement) => {
    const value = Math.round(Number(input.value.replace(/[^\d.]/g, '')))
    if (value >= 1 && value <= 50) onStop(value)
    else input.value = String(stop)
  }
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur()
  }
  return (
    <Panel title="매수 이유와 보유 기간">
      <table className="an-table">
        <thead>
          <tr>
            <th>적어 둔 목적</th>
            <th>건수</th>
            <th>보유 기간(가운데 값)</th>
          </tr>
        </thead>
        <tbody>
          {GOALS.map((goal) => {
            const list = buys.filter((buy) => buy.goal === goal)
            return (
              <tr key={goal}>
                <th scope="row">{goal}</th>
                <td>{list.length}건</td>
                <td>{middle(list)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <dl className="an-kv">
        <div>
          <dt>전체 보유 기간</dt>
          <dd>{middle(buys)}</dd>
        </div>
        <div>
          <dt>수익 난 종목</dt>
          <dd>{middle(buys.filter((buy) => buy.sold && buy.profit! > 0))}</dd>
        </div>
        <div>
          <dt>손실 난 종목</dt>
          <dd>{middle(buys.filter((buy) => buy.sold && buy.profit! < 0))}</dd>
        </div>
      </dl>
      <div className="an-stop">
        <label>
          손절 기준 −
          <input key={stop} inputMode="numeric" defaultValue={stop} aria-label="손절 기준 퍼센트" onBlur={(event) => commit(event.currentTarget)} onKeyDown={keys} />%
        </label>
        <span>
          {kept.hit ? (
            <>
              기준에 닿은 {kept.hit}번 가운데 {kept.kept}번은 바로 팔았어요 <b>({((kept.kept / kept.hit) * 100).toFixed(0)}%)</b>
            </>
          ) : (
            '기준에 닿은 매수가 없어요'
          )}
        </span>
      </div>
      <p className="sub an-caution">'바로'는 그날이나 다음 거래일이에요. 아직 안 판 종목의 보유 기간은 오늘까지로 셌어요.</p>
    </Panel>
  )
}

export function After({ buys }: { buys: Buy[] }) {
  const average = (list: Buy[], key: 'after5' | 'after20') => {
    const values = list.flatMap((buy) => (buy[key] === null ? [] : [buy[key]]))
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
  }
  const gap = (value: number | null) => {
    if (value === null) return '–'
    const shown = Math.abs(value) < 0.05 ? 0 : value
    return <span className={changeClass(shown)}>{percent(shown, 1).replace('%', '%p')}</span>
  }
  const groups: [name: string, list: Buy[]][] = [
    ['재무·공시를 보고 산', buys.filter((buy) => buy.seenFinance)],
    ['안 보고 산', buys.filter((buy) => !buy.seenFinance)],
    ['5% 이상 올랐을 때 산', buys.filter((buy) => buy.change >= 5)],
    ['그 밖에 산', buys.filter((buy) => buy.change < 5)],
  ]
  return (
    <Panel title="매수 후 성과 비교">
      <div className="an-scroll">
        <table className="an-table">
          <thead>
            <tr>
              <th>산 뒤 코스피보다</th>
              <th>5일 뒤</th>
              <th>20일 뒤</th>
              <th>더 오른 비율</th>
              <th>집계 전</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(([name, list]) => {
              const late = list.filter((buy) => buy.after20 !== null)
              return (
                <tr key={name}>
                  <th scope="row">
                    {name} <small className="sub">{list.length}건</small>
                  </th>
                  <td>{gap(average(list, 'after5'))}</td>
                  <td>{gap(average(list, 'after20'))}</td>
                  <td>{late.length ? `${((late.filter((buy) => buy.after20! > 0).length / late.length) * 100).toFixed(0)}%` : '–'}</td>
                  <td className="sub">{list.length - late.length}건</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="sub an-caution">코스피는 예시 지수예요. '더 오른 비율'은 20거래일 기준이고, 건수가 적으면 우연일 수 있어요. 그 행동 때문이라는 뜻은 아니에요.</p>
    </Panel>
  )
}

const COLUMNS: Screen[] = ['chart', 'book', 'news', 'fin', 'file', 'ai']

export function Recent({ buys, onOpenStock }: { buys: Buy[]; onOpenStock: (symbol: string) => void }) {
  return (
    <Panel title="최근 매수 10번, 사기 전에 본 것" meta="주문 전 7일 안에 본 화면">
      <div className="an-scroll">
        <table className="an-table an-checks">
          <thead>
            <tr>
              <th>날짜</th>
              <th className="an-names">종목</th>
              <th>살 때 등락</th>
              {COLUMNS.map((key) => (
                <th key={key}>{SCREEN_NAMES[key]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {buys.slice(0, 10).map((buy, i) => (
              <tr key={i}>
                <td>{monthDay(buy.day)}</td>
                <td className="an-names">
                  <button type="button" className="an-name" onClick={() => onOpenStock(buy.symbol)}>
                    {nameOf(buy.symbol)}
                  </button>
                </td>
                <td className={changeClass(buy.change)}>{percent(buy.change, 1)}</td>
                {COLUMNS.map((key) => (
                  <td key={key}>
                    {buy.near[key] || buy.far[key] ? (
                      <span className="an-yes" aria-label="봄">
                        ✓
                      </span>
                    ) : (
                      <span className="sub" aria-label="안 봄">
                        ·
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}
