// 업종별 비교, 자산 구성, 코스피와의 비교, 상관관계, 위험 기여, 종목별 계산값
import { useState, type CSSProperties } from 'react'
import { Segmented } from '../../shared/ui/Segmented'
import { percent, share, won } from './format'
import { KOSPI_SECTORS } from './mock'
import { Panel } from './Panel'
import { coef, correlation, indicators, type Basis } from './risk'
import { changeClass } from '../../shared/format'

type BasisProps = { basis: Basis }

/** 금액으로 무게를 둔 PER(조화 평균). PER이 있는 것만 */
function harmonicPer(rows: { value: number; per: number | null | undefined }[]) {
  const list = rows.filter((row) => row.per)
  const value = list.reduce((sum, row) => sum + row.value, 0)
  return value ? value / list.reduce((sum, row) => sum + row.value / row.per!, 0) : null
}

export function SectorTable({ basis }: BasisProps) {
  return (
    <Panel id="an-sector" title="업종별 비교" meta="비중은 총자산 대비">
      <div className="an-scroll">
        <table className="an-table">
          <thead>
            <tr>
              <th>업종</th>
              <th className="an-names">종목</th>
              <th>비중</th>
              <th>위험 기여</th>
              <th>베타</th>
              <th>PER</th>
              <th>배당수익률</th>
            </tr>
          </thead>
          <tbody>
            {basis.sectors.map((sector) => {
              const info = sector.list.map((row) => ({ row, data: indicators(row.symbol, row.price) }))
              const beta = sector.list.reduce((sum, row) => sum + row.value * coef(row.symbol)[0], 0) / sector.value
              const per = harmonicPer(info.map(({ row, data }) => ({ value: row.value, per: data?.per })))
              const dividend = info.reduce((sum, { row, data }) => sum + row.value * (data?.dividend ?? 0), 0) / sector.value
              return (
                <tr key={sector.name}>
                  <th scope="row">{sector.name}</th>
                  <td className="an-names sub">{sector.list.map((row) => row.name).join(', ')}</td>
                  <td>{share(sector.weight)}</td>
                  <td>{share(sector.contribution)}</td>
                  <td>{beta.toFixed(2)}</td>
                  <td>{per ? `${per.toFixed(1)}배` : '–'}</td>
                  <td>{share(dividend)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

const COMPOSITION = [
  { value: 'stock', label: '종목' },
  { value: 'sector', label: '업종' },
  { value: 'asset', label: '자산군' },
] as const

export function Mix({ basis }: BasisProps) {
  const [by, setBy] = useState<(typeof COMPOSITION)[number]['value']>('stock')
  const { rows, sectors, stock, cash, total } = basis
  const items: [string, number][] =
    by === 'stock'
      ? [...rows.map((row): [string, number] => [row.name, row.value]), ['원화 현금', cash]]
      : by === 'sector'
        ? [...sectors.map((sector): [string, number] => [sector.name, sector.value]), ['원화 현금', cash]]
        : [
            ['국내 주식', stock],
            ['원화 현금', cash],
          ]
  const max = Math.max(1, ...items.map(([, value]) => value))
  return (
    <Panel title="자산 구성" meta={<Segmented label="자산을 나누는 기준" options={COMPOSITION} value={by} onChange={setBy} />}>
      <ul className="an-rank">
        {items
          .filter(([, value]) => value > 0)
          .map(([name, value]) => (
            <li key={name}>
              <span>{name}</span>
              <em>
                <i style={{ width: `${((value / max) * 100).toFixed(1)}%` }} />
              </em>
              <span className="sub">{won(value)}원</span>
              <b>{share((value / total) * 100)}</b>
            </li>
          ))}
      </ul>
    </Panel>
  )
}

export function Kospi({ basis }: BasisProps) {
  const mine = new Map(basis.sectors.map((sector) => [sector.name, (sector.value / (basis.stock || 1)) * 100]))
  const market = new Map(KOSPI_SECTORS)
  const names = [...mine.keys()].sort((a, b) => mine.get(b)! - mine.get(a)!)
  const missing = KOSPI_SECTORS.filter(([name, weight]) => !mine.has(name) && weight > 0)
  const max = Math.max(1, ...names.map((name) => Math.max(mine.get(name)!, market.get(name) ?? 0)))
  const width = (value: number) => ({ width: `${((value / max) * 100).toFixed(1)}%` })
  return (
    <Panel title="코스피와 업종 비교" meta="주식 안에서의 비중">
      <p className="an-legend sub">
        <span className="an-mine" />내 주식 <span className="an-market" />
        코스피(예시)
      </p>
      <ul className="an-pair">
        {names.map((name) => (
          <li key={name}>
            <span>{name}</span>
            <em>
              <i className="an-mine" style={width(mine.get(name)!)} />
              <i className="an-market" style={width(market.get(name) ?? 0)} />
            </em>
            <b>
              {mine.get(name)!.toFixed(1)}%<small className="sub">{(market.get(name) ?? 0).toFixed(1)}%</small>
            </b>
          </li>
        ))}
      </ul>
      {missing.length > 0 && <p className="sub an-caution">갖고 있지 않은 업종: {missing.map(([name, weight]) => `${name} ${weight}%`).join(', ')}</p>}
    </Panel>
  )
}

export function Correlation({ basis }: BasisProps) {
  const { rows } = basis
  return (
    <Panel id="an-corr" title="상관관계" meta="1에 가까울수록 같이 움직임">
      <div className="an-scroll">
        <table className="an-matrix">
          <thead>
            <tr>
              <th />
              {rows.map((row) => (
                <th key={row.symbol} scope="col">
                  {row.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.symbol}>
                <th scope="row">{a.name}</th>
                {rows.map((b) => {
                  const value = correlation(a.symbol, b.symbol)
                  const same = a.symbol === b.symbol
                  return (
                    <td
                      key={b.symbol}
                      data-tone={same ? 'self' : value >= 0.6 ? 'high' : undefined}
                      style={{ '--v': Math.max(0, value).toFixed(2) } as CSSProperties}
                      title={`${a.name}·${b.name} ${value.toFixed(2)}`}
                    >
                      {same ? '1' : value.toFixed(2)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sub an-caution">진할수록 같이 움직여요. 실제 서비스는 최근 1년 주가로 계산해요.</p>
    </Panel>
  )
}

export function RiskShare({ basis }: BasisProps) {
  const { rows, total, risk } = basis
  const items = rows
    .map((row) => ({ name: row.name, weight: (row.value / total) * 100, contribution: risk.contribution[row.symbol] }))
    .sort((a, b) => b.contribution - a.contribution)
  const max = Math.max(1, ...items.map((item) => Math.max(item.weight, item.contribution)))
  const width = (value: number) => ({ width: `${((Math.max(0, value) / max) * 100).toFixed(1)}%` })
  return (
    <Panel title="비중과 위험 기여">
      <p className="an-legend sub">
        <span className="an-market" />
        비중 <span className="an-mine" />
        위험 기여
      </p>
      <ul className="an-pair">
        {items.map((item) => (
          <li key={item.name}>
            <span>{item.name}</span>
            <em>
              <i className="an-market" style={width(item.weight)} />
              <i className="an-mine" style={width(item.contribution)} />
            </em>
            <b>
              {share(item.contribution)}
              <small className="sub">{share(item.weight)}</small>
            </b>
          </li>
        ))}
      </ul>
      <p className="sub an-caution">위험 기여는 계좌 전체 흔들림에서 그 자산이 차지하는 몫이에요. 음수는 다른 자산과 반대로 움직인 것이에요.</p>
    </Panel>
  )
}

export function Indicators({ basis, onOpenStock }: BasisProps & { onOpenStock: (symbol: string) => void }) {
  const { rows, total, stock, risk } = basis
  const info = rows.map((row) => ({ row, data: indicators(row.symbol, row.price) }))
  const per = harmonicPer(info.map(({ row, data }) => ({ value: row.value, per: data?.per })))
  const dividend = info.reduce((sum, { row, data }) => sum + row.value * (data?.dividend ?? 0), 0) / (stock || 1)
  const rate = (value: number | null | undefined) => (value === null || value === undefined ? '–' : <span className={changeClass(value)}>{percent(value, 1)}</span>)
  const times = (value: number | null | undefined) => (value ? `${value.toFixed(1)}배` : '–')
  return (
    <Panel title="종목별 계산값">
      <div className="an-scroll">
        <table className="an-table">
          <thead>
            <tr>
              <th>종목</th>
              <th className="an-names">업종</th>
              {['비중', '베타', '연 변동성', '위험 기여', 'PER', 'EV/EBITDA', '매출 증감', '영업이익 증감', '배당수익률'].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {info.map(({ row, data }) => (
              <tr key={row.symbol}>
                <th scope="row">
                  <button type="button" onClick={() => onOpenStock(row.symbol)}>
                    {row.name}
                  </button>
                </th>
                <td className="an-names sub">{row.sector}</td>
                <td>{share((row.value / total) * 100)}</td>
                <td>{coef(row.symbol)[0].toFixed(2)}</td>
                <td>{share(coef(row.symbol)[1])}</td>
                <td>{share(risk.contribution[row.symbol])}</td>
                <td>{times(data?.per)}</td>
                <td>{times(data?.evEbitda)}</td>
                <td>{rate(data?.salesGrowth)}</td>
                <td>{rate(data?.opGrowth)}</td>
                <td>{data ? share(data.dividend) : '–'}</td>
              </tr>
            ))}
            <tr className="an-total-row">
              <th scope="row">주식 전체</th>
              <td />
              <td>{share((stock / total) * 100)}</td>
              <td>{risk.beta.toFixed(2)}</td>
              <td>{share(risk.stockVolatility)}</td>
              <td>{share(rows.reduce((sum, row) => sum + risk.contribution[row.symbol], 0))}</td>
              <td>{times(per)}</td>
              <td />
              <td />
              <td />
              <td>{share(dividend)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="sub an-caution">매출·영업이익 증감은 최근 연도를 그 앞 해와 견준 값이에요. 종목을 누르면 상세 화면이 열려요.</p>
    </Panel>
  )
}
