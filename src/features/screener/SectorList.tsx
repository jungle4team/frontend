import { changeClass, formatSigned } from '../../shared/format'
import { formatEok, type sectorsOf } from './rank'
import './SectorList.css'

type Props = {
  sectors: ReturnType<typeof sectorsOf>
  selected: string | null
  onSelect: (sector: string) => void
}

/** 업종을 누르면 순위표가 그 업종만 보여 준다 */
export function SectorList({ sectors, selected, onSelect }: Props) {
  return (
    <section className="home-panel sectors" aria-labelledby="sectors-title">
      <header>
        <h2 id="sectors-title">뜨는 섹터</h2>
        <span className="sub">평균 등락률</span>
      </header>
      <ul>
        {sectors.map((sector) => (
          <li key={sector.name}>
            <button type="button" aria-pressed={selected === sector.name} onClick={() => onSelect(sector.name)}>
              <span>{sector.name}</span>
              <small className="sub">
                {sector.up}/{sector.count} 상승
              </small>
              <small className="sub">{formatEok(sector.valueEok)}</small>
              <b className={changeClass(sector.changePct)}>{formatSigned(sector.changePct, 2)}%</b>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
