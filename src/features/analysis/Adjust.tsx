// 내 기준 점검과 비중 조정. 주문은 보내지 않고, 원하면 바꾼 수량을 주문 초안으로만 남긴다
import { useState, type KeyboardEvent } from 'react'
import { quote } from '../stock/mock'
import { share, won } from './format'
import { EXTRA_SYMBOLS } from './mock'
import { Panel } from './Panel'
import { addPlans } from './plans'
import { setLimit, type Limits } from './prefs'
import { checkRules, groupBySector, measure, sectorOf, type Basis, type Position } from './risk'

export function RuleCheck({ basis }: { basis: Basis }) {
  // 적은 값은 Enter를 누르거나 칸을 벗어날 때 바꾼다
  const commit = (key: keyof Limits, input: HTMLInputElement) => {
    const value = Math.round(Number(input.value.replace(/[^\d.]/g, '')))
    if (input.value.trim() && value >= 0 && value <= 100) setLimit(key, value)
  }
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur()
  }
  return (
    <Panel id="an-rule" title="내 기준 점검" meta="숫자는 직접 바꿔요">
      <ul className="an-rules">
        {basis.rules.map((rule) => (
          <li key={rule.key}>
            <div>
              <b>{rule.label}</b>
              <small className="sub">지금 {rule.now}</small>
            </div>
            <label>
              <input
                key={rule.limit}
                inputMode="numeric"
                defaultValue={rule.limit}
                aria-label={rule.label}
                onBlur={(event) => commit(rule.key, event.currentTarget)}
                onKeyDown={keys}
              />
              <span>% {rule.unit}</span>
            </label>
            <em className="an-badge" data-tone={rule.ok ? undefined : 'bad'}>
              {rule.ok ? '지킴' : '벗어남'}
            </em>
          </li>
        ))}
      </ul>
      <p className="sub an-caution">숫자를 적고 Enter를 누르면 바로 바뀌어요. 기준을 벗어나도 주문은 막지 않아요.</p>
    </Panel>
  )
}

function metrics(rows: Position[], cash: number, limits: Limits): [string, string][] {
  const total = cash + rows.reduce((sum, row) => sum + row.value, 0) || 1
  const risk = measure(rows, total)
  const top = Math.max(0, ...rows.map((row) => (row.value / total) * 100))
  const sector = groupBySector(rows, total)[0]
  return [
    ['원화 현금', `${won(cash)}원`],
    ['현금 비중', share((cash / total) * 100)],
    ['가장 큰 종목 비중', share(top)],
    ['가장 큰 업종 비중', sector ? share(sector.weight) : '0%'],
    ['베타', risk.beta.toFixed(2)],
    ['예상 연 변동성', share(risk.volatility)],
    ['비중만 본 종목 수', risk.byWeight.toFixed(1)],
    ['같이 움직임까지 본 종목 수', risk.byMovement.toFixed(1)],
    ['하루 VaR 95%', `${won(risk.valueAtRisk)}원`],
    ['벗어난 내 기준', `${checkRules(rows, cash, total, limits).filter((rule) => !rule.ok).length}개`],
  ]
}

export function Rebalance({ basis, limits }: { basis: Basis; limits: Limits }) {
  const [delta, setDelta] = useState<Record<string, number>>({})
  const [extra, setExtra] = useState<string[]>([])
  const [made, setMade] = useState(0)
  const held = new Map(basis.rows.map((row) => [row.symbol, row]))
  const symbols = [...held.keys(), ...extra]
  const stock = (symbol: string) => {
    const row = held.get(symbol)
    if (row) return { name: row.name, price: row.price, quantity: row.quantity }
    const found = quote(symbol)
    return { name: found.name, price: found.price, quantity: 0 }
  }
  const quantity = (symbol: string) => stock(symbol).quantity + (delta[symbol] ?? 0)
  const cash = basis.cash - symbols.reduce((sum, symbol) => sum + (delta[symbol] ?? 0) * stock(symbol).price, 0)
  const after = symbols
    .map((symbol) => ({ symbol, name: stock(symbol).name, sector: sectorOf(symbol), value: quantity(symbol) * stock(symbol).price }))
    .filter((row) => row.value > 0)
  const total = cash + after.reduce((sum, row) => sum + row.value, 0) || 1
  const before = metrics(basis.rows, basis.cash, limits)
  const next = metrics(after, cash, limits)
  const changed = symbols.filter((symbol) => delta[symbol]).length
  const move = (symbol: string, by: number) => {
    setDelta({ ...delta, [symbol]: (delta[symbol] ?? 0) + by })
    setMade(0)
  }
  const reset = () => {
    setDelta({})
    setExtra([])
  }
  const makePlans = () => {
    setMade(addPlans(symbols.map((symbol) => ({ symbol, delta: delta[symbol] ?? 0, price: stock(symbol).price }))))
    reset()
  }

  return (
    <Panel title="비중 조정해 보기" meta="수량을 바꿔도 주문은 나가지 않아요" offLimits>
      <div className="an-split an-even">
        <div className="an-scroll">
          <table className="an-table">
            <thead>
              <tr>
                <th>종목</th>
                <th>수량 바꾸기</th>
                <th>조정 뒤</th>
                <th>비중</th>
              </tr>
            </thead>
            <tbody>
              {symbols.map((symbol) => {
                const { name, price } = stock(symbol)
                const by = delta[symbol] ?? 0
                return (
                  <tr key={symbol}>
                    <th scope="row">{name}</th>
                    <td>
                      <span className="an-step">
                        <button type="button" aria-label={`${name} 한 주 줄이기`} disabled={quantity(symbol) <= 0} onClick={() => move(symbol, -1)}>
                          −
                        </button>
                        <b>
                          {by > 0 ? '+' : by < 0 ? '−' : ''}
                          {Math.abs(by)}주
                        </b>
                        <button type="button" aria-label={`${name} 한 주 늘리기`} onClick={() => move(symbol, 1)}>
                          +
                        </button>
                      </span>
                    </td>
                    <td>{quantity(symbol)}주</td>
                    <td>{share(((quantity(symbol) * price) / total) * 100)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="an-scroll">
          <table className="an-table">
            <thead>
              <tr>
                <th>지표</th>
                <th>지금</th>
                <th>조정 뒤</th>
              </tr>
            </thead>
            <tbody>
              {before.map(([name, value], i) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{value}</td>
                  <td>
                    <b className={value === next[i][1] ? 'sub' : undefined}>{next[i][1]}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {cash < 0 && (
        <p className="an-warn" role="alert">
          현금이 모자라요. 수량을 줄여 주세요.
        </p>
      )}
      <div className="an-foot">
        <label className="an-add">
          다른 종목 넣어 보기
          <select value="" onChange={(event) => event.target.value && setExtra([...extra, event.target.value])}>
            <option value="">고르기</option>
            {EXTRA_SYMBOLS.filter((symbol) => !held.has(symbol) && !extra.includes(symbol)).map((symbol) => (
              <option key={symbol} value={symbol}>
                {quote(symbol).name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="an-button" disabled={!changed && !extra.length} onClick={reset}>
          되돌리기
        </button>
        <button type="button" className="an-button an-main" disabled={!changed || cash < 0} onClick={makePlans}>
          주문 초안 {changed ? `${changed}건 ` : ''}만들기
        </button>
      </div>
      {made > 0 && (
        <p className="an-made" role="status">
          주문 초안 {made}건을 만들었어요. 잔고·주문에서 확인하고 직접 넣어 주세요.
        </p>
      )}
      <p className="sub an-caution">현재가로 계산하고 수수료와 세금은 뺐어요. 초안은 주문이 아니에요.</p>
    </Panel>
  )
}
