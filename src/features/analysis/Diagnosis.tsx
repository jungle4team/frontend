// 포트폴리오 점검의 위쪽: 먼저 볼 것과 진단 카드
import { Fragment, type ReactNode } from 'react'
import { share, won } from './format'
import { Panel } from './Panel'
import { correlation, health, indicators, type Basis, type Row } from './risk'

export function First({ items }: { items: [to: string, text: string][] }) {
  const jump = (to: string) =>
    document.getElementById(`an-${to}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  return (
    <Panel title="먼저 볼 것" meta="누르면 해당 칸으로 가요">
      <ul className="an-first">
        {items.map(([to, text]) => (
          <li key={text}>
            <button type="button" onClick={() => jump(to)}>
              {text}
              <span className="sub" aria-hidden="true">
                ↓
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function Card({ title, value, caption, rows }: { title: string; value: string; caption: string; rows: [string, ReactNode][] }) {
  return (
    <div className="an-card">
      <h3 className="sub">{title}</h3>
      <b>{value}</b>
      <small className="sub">{caption}</small>
      <dl className="an-kv">
        {rows.map(([name, text]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** 금액으로 무게를 둔 평균. harmonic이면 PER·PBR처럼 조화 평균 */
function average(rows: Row[], pick: (row: Row) => number | null | undefined, harmonic = false) {
  const list = rows.flatMap((row) => {
    const value = pick(row)
    return value === null || value === undefined || (harmonic && value <= 0) ? [] : [[row.value, value]]
  })
  const weight = list.reduce((total, [held]) => total + held, 0)
  if (!weight) return null
  return harmonic ? weight / list.reduce((total, [held, value]) => total + held / value, 0) : list.reduce((total, [held, value]) => total + held * value, 0) / weight
}

export function Diagnosis({ basis, cashLimit, onOpenStock }: { basis: Basis; cashLimit: number; onOpenStock: (symbol: string) => void }) {
  const { rows, total, cash, stock, risk, sectors, topRisk } = basis
  const info = new Map(rows.map((row) => [row.symbol, indicators(row.symbol, row.price)]))
  const weight = (row: Row) => (row.value / total) * 100

  const pairs = rows.flatMap((a, i) => rows.slice(i + 1).map((b) => ({ a, b, value: correlation(a.symbol, b.symbol) }))).sort((x, y) => y.value - x.value)
  const together = pairs.length ? pairs.reduce((sum, pair) => sum + pair.value, 0) / pairs.length : 0
  const pairText = (pair: (typeof pairs)[number] | undefined) => (pair ? `${pair.a.name}·${pair.b.name} ${pair.value.toFixed(2)}` : '–')
  const riskiest = [...rows].sort((a, b) => risk.contribution[b.symbol] - risk.contribution[a.symbol])[0]

  const per = average(rows, (row) => info.get(row.symbol)?.per, true)
  const pbr = average(rows, (row) => info.get(row.symbol)?.pbr, true)
  const margin = average(rows, (row) => info.get(row.symbol)?.margin)
  const byPer = rows.filter((row) => info.get(row.symbol)?.per).sort((a, b) => info.get(b.symbol)!.per! - info.get(a.symbol)!.per!)
  const perText = (row: Row | undefined) => (row ? `${row.name} ${info.get(row.symbol)!.per!.toFixed(1)}배` : '–')
  const pays = rows
    .map((row) => ({ row, yearly: (row.value * (info.get(row.symbol)?.dividend ?? 0)) / 100 }))
    .filter((pay) => pay.yearly > 0)
    .sort((a, b) => b.yearly - a.yearly)
  const yearly = pays.reduce((sum, pay) => sum + pay.yearly, 0)

  const checked = rows.flatMap((row) => {
    const result = health(row.symbol)
    return result ? [{ row, result }] : []
  })
  const sick = checked.filter(({ result }) => result.bad.length)
  const watch = checked.filter(({ result }) => result.watch)
  const amount = (value: number) => `${won(value)}억`
  const name = (row: Row) => (
    <button type="button" className="an-name" onClick={() => onOpenStock(row.symbol)}>
      {row.name}
    </button>
  )
  const times = (value: number | null, digits = 1) => (value === null ? '–' : `${value.toFixed(digits)}배`)

  return (
    <Panel title="포트폴리오 진단" meta="지금 값, 지어낸 예시">
      <p className="an-total">
        <span className="sub">총자산</span>
        <b>{won(total)}원</b>
      </p>
      <div className="an-cards">
        <Card
          title="집중도"
          value={share(rows.slice(0, 3).reduce((sum, row) => sum + weight(row), 0))}
          caption="상위 3종목 비중"
          rows={[
            ['가장 큰 종목', `${rows[0].name} ${share(weight(rows[0]))}`],
            ['가장 큰 업종', `${sectors[0].name} ${share(sectors[0].weight)}`],
            ['보유 종목·업종', `${rows.length}개·${sectors.length}개`],
            ['비중만 본 종목 수', `${risk.byWeight.toFixed(1)}개`],
            ['움직임까지 본 종목 수', `${risk.byMovement.toFixed(1)}개`],
          ]}
        />
        <Card
          title="변동 위험"
          value={share(risk.volatility)}
          caption="예상 연 변동성"
          rows={[
            ['베타(코스피 대비)', risk.beta.toFixed(2)],
            ['하루 VaR 95%', `${won(risk.valueAtRisk)}원`],
            ['위험 기여 1위', `${riskiest.name} ${share(risk.contribution[riskiest.symbol])}`],
            ['위험 기여 1위 업종', `${topRisk.name} ${share(topRisk.contribution)}`],
          ]}
        />
        <Card
          title="같이 움직이는 정도"
          value={together.toFixed(2)}
          caption="종목 사이 평균 상관계수"
          rows={[
            ['가장 높은 조합', pairText(pairs[0])],
            ['가장 낮은 조합', pairText(pairs.at(-1))],
            ['각 종목 변동성의 합', share(risk.weightedVolatility)],
            ['분산으로 줄어든 폭', `${(risk.weightedVolatility - risk.stockVolatility).toFixed(1)}%p`],
          ]}
        />
        <Card
          title="가격 수준"
          value={times(per)}
          caption="주식 전체 PER"
          rows={[
            ['PBR', times(pbr, 2)],
            ['영업이익률(금액 가중)', margin === null ? '–' : share(margin)],
            ['PER 최고', perText(byPer[0])],
            ['PER 최저', perText(byPer.at(-1))],
          ]}
        />
        <Card
          title="배당(예시)"
          value={stock ? share((yearly / stock) * 100) : '–'}
          caption="주식 전체 배당수익률"
          rows={[
            ['1년 예상 배당(세전)', `${won(yearly)}원`],
            ['월평균', `${won(yearly / 12)}원`],
            ['배당이 가장 큰 종목', pays[0] ? `${pays[0].row.name} ${won(pays[0].yearly)}원` : '–'],
            ['배당 있는 종목', `${pays.length}/${rows.length}개`],
          ]}
        />
        <Card
          title="현금"
          value={share((cash / total) * 100)}
          caption="총자산 대비 현금"
          rows={[
            ['원화 현금', `${won(cash)}원`],
            ['주식 평가 금액', `${won(stock)}원`],
            ['주식 비중', share((stock / total) * 100)],
            ['내 기준(최소)', `${cashLimit}%`],
          ]}
        />
        <div className="an-card an-wide">
          <h3 className="sub">재무 건강</h3>
          <b>{sick.length}종목</b>
          <small className="sub">영업이익이 이자비용보다 적거나, 순손실이 났거나, 흑자인데 영업현금흐름이 마이너스인 종목</small>
          {sick.map(({ row, result }) => (
            <p key={row.symbol}>
              {name(row)} {result.bad.join(', ')}{' '}
              <small className="sub">
                영업이익 {amount(result.op)}, 순이익 {amount(result.net)}, 영업현금흐름 {amount(result.cfo)}, 이자비용 {amount(result.interest)}(예시)
              </small>
            </p>
          ))}
          {!sick.length && <p className="sub">해당하는 종목이 없어요.</p>}
          {watch.map(({ row, result }) => (
            <Fragment key={row.symbol}>
              <p>
                <small className="sub">참고</small> {name(row)} 순이익보다 영업현금흐름이 크게 적어요{' '}
                <small className="sub">
                  순이익 {amount(result.net)}, 영업현금흐름 {amount(result.cfo)}
                </small>
              </p>
            </Fragment>
          ))}
        </div>
      </div>
    </Panel>
  )
}
