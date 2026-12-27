// 고른 리포트의 내용: 결과 숫자, 요약, 누적 수익률, 날마다의 손익, 손익 분해, 출렁인 기록
import { changeClass } from '../../shared/format'
import { percent, short, signedWon, won } from './format'
import { byStock, bySector, monthDay, periodLabel, type Gain, type Kind, type Period, type Stats, type Step, type swing } from './history'
import { Panel } from './Panel'

type Result = Stats & { unrealized: number }

export function Kpis({ result }: { result: Result }) {
  const items: [string, string, string, string][] = [
    ['실현손익', signedWon(result.realized), changeClass(result.realized), '판 종목의 차익'],
    ['실현 수익률', percent(result.rate), changeClass(result.rate), '확정 손익 ÷ 투자금'],
    ['승률', result.win === null ? '–' : `${result.win.toFixed(0)}%`, '', `${result.sells.length}번 판 것 중 이익`],
    ['체결 건수', `${result.count}건`, '', ''],
    ['배당·이자', signedWon(result.dividend + result.interest).replace('+', ''), '', ''],
    ['수수료·세금', result.cost ? `−${won(result.cost)}원` : '0원', '', ''],
  ]
  return (
    <section className="an-panel an-kpis" aria-label="결과">
      <dl>
        {items.map(([name, value, tone, note]) => (
          <div key={name}>
            <dt className="sub">{name}</dt>
            <dd className={tone}>{value}</dd>
            {note && <dd className="an-note sub">{note}</dd>}
          </div>
        ))}
      </dl>
      <p className="sub">
        평가손익 변화 <b className={changeClass(result.unrealized)}>{signedWon(result.unrealized)}</b>은 확정 전이라 위 숫자에 넣지 않았어요.
      </p>
    </section>
  )
}

type SummaryProps = { period: Period; result: Result; before?: { period: Period; result: Result } }

/** 기록에서 뽑은 세 문장. 매매 의견은 내지 않는다 */
export function Summary({ period, result, before }: SummaryProps) {
  const stocks = byStock(result.fills)
  const top = stocks[0]
  const bottom = stocks.at(-1)
  const days = new Map<number, number>()
  for (const fill of result.sells) days.set(fill.day, (days.get(fill.day) ?? 0) + fill.gross - fill.cost)
  const low = [...days].sort((a, b) => a[1] - b[1])[0]

  let compared = null
  if (before) {
    const difference = result.rate - before.result.rate
    const rate = Math.abs(difference) < 0.005 ? '같고' : `${Math.abs(difference).toFixed(2)}%p ${difference > 0 ? '높고' : '낮고'}`
    compared = `직전 ${periodLabel(before.period)}보다 실현 수익률이 ${rate}, 체결은 ${before.result.count}건에서 ${result.count}건이 됐어요.`
  }
  const gained = top && top.value > 0
  const lost = bottom && bottom.value < 0

  return (
    <Panel title={`${periodLabel(period)} 요약`} ai meta="AI, 기록 기반">
      <ul className="an-say">
        {compared && <li>{compared}</li>}
        {stocks.length === 0 ? (
          <li>이 기간에는 판 종목이 없어요.</li>
        ) : (
          (gained || lost) && (
            <li>
              {gained && (
                <>
                  가장 많이 번 종목은 {top.name}(<span className="up">{short(top.value)}원</span>)
                </>
              )}
              {gained && lost && ', '}
              {lost && (
                <>
                  가장 많이 잃은 종목은 {bottom.name}(<span className="dn">{short(bottom.value)}원</span>)
                </>
              )}
              이에요.
            </li>
          )
        )}
        {low && (
          <li>
            {low[1] < 0 ? (
              <>
                팔아서 가장 크게 잃은 날은 {monthDay(low[0])}(<span className="dn">{short(low[1])}원</span>)이에요.
              </>
            ) : (
              '팔아서 잃은 날은 없었어요.'
            )}
          </li>
        )}
      </ul>
      <p className="sub">주문과 잔고 기록으로 뽑았고, 매매 의견은 드리지 않아요.</p>
    </Panel>
  )
}

export function Curve({ steps }: { steps: Step[] }) {
  const values = steps.map((step) => step.cumulative)
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const span = high - low || 1
  const x = (i: number) => (steps.length > 1 ? (i / (steps.length - 1)) * 100 : 50)
  const y = (value: number) => 6 + ((high - value) / span) * 88
  const points = steps.map((step, i) => `${(x(i) * 6).toFixed(1)},${(y(step.cumulative) * 1.5).toFixed(1)}`).join(' ')
  const last = steps.at(-1)!
  const scale = (value: number, text: string) => (
    <span className="an-scale" style={{ top: `${y(value).toFixed(1)}%` }}>
      {text}
    </span>
  )

  return (
    <Panel title="누적 실현 수익률" meta={<b className={changeClass(last.cumulative)}>{percent(last.cumulative)}</b>}>
      <div className="an-curve">
        <div className="an-plot">
          {high / span > 0.15 && scale(high, percent(high))}
          {-low / span > 0.15 && scale(low, percent(low))}
          {scale(0, '0%')}
          <svg viewBox="0 0 600 150" preserveAspectRatio="none" aria-hidden="true">
            <path d={`M0 ${y(0) * 1.5}H600`} />
            <polyline points={points} />
          </svg>
          {steps.map((step, i) => (
            <i
              key={step.name}
              style={{ left: `${x(i).toFixed(2)}%`, top: `${y(step.cumulative).toFixed(2)}%` }}
              title={`${step.name} ${percent(step.cumulative)}, ${signedWon(step.cumulativeKrw)}`}
            />
          ))}
        </div>
        <div className="an-axis sub">
          <span>{steps[0].name}</span>
          {steps.length > 4 && <span>{steps[steps.length >> 1].name}</span>}
          <span>{steps.length > 1 ? last.name : ''}</span>
        </div>
      </div>
    </Panel>
  )
}

export function Calendar({ steps, kind }: { steps: Step[]; kind: Kind }) {
  return (
    <Panel title={kind === 'week' || kind === 'month' ? '일별 실현손익' : '월별 실현손익'} meta="회색은 사기만 한 날">
      <ul className="an-days">
        {steps.map((step) => {
          const tone = step.sold ? changeClass(step.pnl) : step.bought ? 'buy' : 'none'
          const what = step.sold ? signedWon(step.pnl) : step.bought ? '사기만 함' : '거래 없음'
          return (
            <li key={step.name} data-tone={tone} title={`${step.name} ${what}${step.count ? `, 체결 ${step.count}건` : ''}`}>
              <span className="sub">{step.name}</span>
              {step.sold && <b className={changeClass(step.pnl)}>{short(step.pnl)}</b>}
              {step.count > 0 && <small className="sub">{step.count}건</small>}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

/** 이익만 있거나 손실만 있으면 한쪽만 써서 막대를 길게 */
function Bars({ items }: { items: Gain[] }) {
  const max = Math.max(1, ...items.map((item) => Math.abs(item.value)))
  const up = items.some((item) => item.value > 0)
  const down = items.some((item) => item.value < 0)
  const width = (value: number) => ({ width: `${((Math.abs(value) / max) * 100).toFixed(1)}%` })
  return (
    <ul className={up && down ? 'an-bars' : 'an-bars one'}>
      {items.map((item) => (
        <li key={item.name}>
          <span title={item.name}>{item.name}</span>
          {down && <em className="an-lost">{item.value < 0 && <i className="dn" style={width(item.value)} />}</em>}
          {(up || !down) && <em>{item.value > 0 && <i style={width(item.value)} />}</em>}
          <b className={changeClass(item.value)}>{short(item.value)}</b>
        </li>
      ))}
    </ul>
  )
}

export function Breakdown({ result }: { result: Result }) {
  const stocks = byStock(result.fills)
  const all = result.confirmed + result.unrealized
  const row = (name: string, value: number, total = false) => (
    <div className={total ? 'an-sum' : undefined}>
      <dt>{name}</dt>
      <dd className={changeClass(value)}>{signedWon(value)}</dd>
    </div>
  )
  return (
    <Panel title="손익 분해">
      <div className="an-split">
        <div>
          <h3>확정된 손익</h3>
          <dl className="an-kv">
            {row('주식 실현손익', result.realized)}
            {row('배당(세후)', result.dividend)}
            {row('예탁금 이자', result.interest)}
            {row('수수료·세금', -result.cost)}
            {row('확정 손익', result.confirmed, true)}
          </dl>
          <h3>아직 확정되지 않은 변화</h3>
          <dl className="an-kv">
            {row('평가손익 변화', result.unrealized)}
            {row('계좌 전체 변화', all, true)}
          </dl>
          <p className="sub">평가손익은 지금 가진 수량으로 계산한 예시예요.</p>
        </div>
        <div>
          <h3>종목별 실현손익</h3>
          {stocks.length ? <Bars items={stocks} /> : <p className="an-void sub">이 기간에 판 종목이 없어요.</p>}
          <h3>업종별 실현손익</h3>
          {stocks.length ? <Bars items={bySector(stocks)} /> : <p className="an-void sub">판 종목이 없어요.</p>}
        </div>
      </div>
    </Panel>
  )
}

export function Swing({ record, lossLimit }: { record: ReturnType<typeof swing>; lossLimit: number }) {
  const tiles: [string, string, string, string][] = [
    ['최대 낙폭', percent(record.drawdown), '고점에서 가장 많이 빠진 폭', changeClass(record.drawdown)],
    ['가장 크게 빠진 하루', signedWon(record.worst), monthDay(record.worstDay), changeClass(record.worst)],
    ['손실 한도 도달·근접', `${record.hit}일 · ${record.near}일`, `한도 ${won(lossLimit)}원, 근접은 80% 이상`, ''],
    ['일간 변동성', `${record.volatility.toFixed(2)}%`, '하루 손익의 흔들림', ''],
  ]
  return (
    <Panel title="실제로 출렁인 기록" meta={`${monthDay(record.from)} ~ ${monthDay(record.to)}, 안 판 종목 포함`} className="an-swing">
      <dl className="an-tiles">
        {tiles.map(([name, value, note, tone]) => (
          <div key={name}>
            <dt className="sub">{name}</dt>
            <dd className={tone}>{value}</dd>
            <dd className="an-note sub">{note}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}
