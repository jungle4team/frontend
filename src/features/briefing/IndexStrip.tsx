import { changeClass, formatSigned } from '../../shared/format'
import { sideScroll } from '../../shared/ui/sideScroll'
import type { MarketIndex } from './types'
import './IndexStrip.css'

/** 지수 이름으로 정한 늘 같은 모양의 하루 선. 끝은 오늘 등락률, 점선은 전날 값 */
function dayLine(name: string, changePct: number) {
  let seed = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 7)
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const walk = [0]
  for (let i = 1; i < 40; i++) walk.push(walk[i - 1] + random() - 0.5)
  const flat = walk.map((value, i) => value - (walk[39] * i) / 39)
  const scale = Math.max(0.25, Math.abs(changePct) * 0.45) / (Math.max(...flat.map(Math.abs)) || 1)
  const values = flat.map((value, i) => (changePct * i) / 39 + value * scale)
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const y = (value: number) => (1.5 + ((high - value) / (high - low || 1)) * 21).toFixed(1)
  return (
    <svg viewBox="0 0 60 24" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <path d={`M0 ${y(0)}H60`} stroke="var(--sel)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
      <polyline
        stroke={changePct >= 0 ? 'var(--up)' : 'var(--dn)'}
        strokeWidth="1.4"
        vectorEffect="non-scaling-stroke"
        points={values.map((value, i) => `${((i / 39) * 60).toFixed(1)},${y(value)}`).join(' ')}
      />
    </svg>
  )
}

export function IndexStrip({ indexes, onOpen }: { indexes: MarketIndex[]; onOpen: () => void }) {
  return (
    <section className="home-panel index-strip" aria-label="시장 지표" ref={sideScroll}>
      {indexes.map((index) => (
        <button key={index.name} type="button" aria-label={`${index.name} ${index.value}, 브리핑에서 보기`} onClick={onOpen}>
          <span className="name sub">{index.name}</span>
          <span className="value">
            <b>{index.value}</b>
            {index.changePct !== null && <small className={changeClass(index.changePct)}>{formatSigned(index.changePct, 2)}%</small>}
          </span>
          {index.changePct !== null && dayLine(index.name, index.changePct)}
        </button>
      ))}
    </section>
  )
}
