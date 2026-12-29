// 고른 글·구분선 블록 옆에 뜨는 도구 줄
import type { CSSProperties, ReactNode } from 'react'
import { Icon } from '../../shared/ui/Icon'
import { INKS, LINE_WEIGHT, SIZES, TEXT_SIZE, type Deco } from './deco'
import { COPY, TRASH } from './icons'
import { GX, type Item } from './layout'

type Props = {
  item: Item
  onDeco: (patch: Partial<Deco>) => void
  onTurn: (dir: 'h' | 'v') => void
  onCopy: () => void
  onRemove: () => void
}

const ALIGNS = [
  { value: 'left', label: '왼쪽 정렬', path: 'M4 6h16M4 12h10M4 18h13' },
  { value: undefined, label: '가운데 정렬', path: 'M4 6h16M7 12h10M5.5 18h13' },
  { value: 'right', label: '오른쪽 정렬', path: 'M4 6h16M10 12h10M7 18h13' },
] as const
const DASHES = [
  { value: undefined, label: '실선', path: 'M3 12h18' },
  { value: 'dashed', label: '파선', path: 'M3 12h4M10 12h4M17 12h4' },
  { value: 'dotted', label: '점선', path: 'M4 12h.01M9 12h.01M14 12h.01M19 12h.01' },
] as const
const DIRS = [
  { value: 'h', label: '가로선', path: 'M4 12h16' },
  { value: 'v', label: '세로선', path: 'M12 4v16' },
] as const

function Tool({ label, pressed, disabled, onClick, children }: { label: string; pressed?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}

const Cut = () => <i className="cut" aria-hidden="true" />

export function DecoTools({ item, onDeco, onTurn, onCopy, onRemove }: Props) {
  const deco = item.deco ?? {}
  const size = deco.size ?? TEXT_SIZE.first
  const weight = deco.weight ?? LINE_WEIGHT.first
  const setSize = (raw: string) => {
    const next = Math.round(Number(raw))
    if (next) onDeco({ size: Math.max(TEXT_SIZE.min, Math.min(TEXT_SIZE.max, next)) })
  }
  // 블록 위에 두고, 맨 윗줄이면 아래에 둔다. 오른쪽에 있는 블록은 오른쪽 끝을 맞춘다
  const below = item.y < 2
  const side = item.x > GX / 2 ? { right: `${((GX - item.x - item.w) / GX) * 100}%` } : { left: `${(item.x / GX) * 100}%` }
  return (
    <div className="my-tools" role="toolbar" aria-label="블록 꾸미기" data-below={below || undefined} style={{ ...side, ['--edge' as string]: below ? item.y + item.h : item.y } as CSSProperties}>
      {item.type === 'txt' ? (
        <>
          <span className="my-size">
            <input
              key={size}
              inputMode="numeric"
              maxLength={3}
              defaultValue={size}
              aria-label="글자 크기"
              title={`글자 크기 (${TEXT_SIZE.min}~${TEXT_SIZE.max})`}
              onFocus={(event) => event.target.select()}
              onBlur={(event) => {
                if (Number(event.target.value) === size) return
                setSize(event.target.value)
                event.target.value = String(size)
              }}
              onKeyDown={(event) => {
                const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0
                if (step) {
                  event.preventDefault()
                  setSize(String(size + step))
                } else if (event.key === 'Enter') event.currentTarget.blur()
              }}
            />
            <select aria-label="크기 목록" value="" onChange={(event) => setSize(event.target.value)}>
              <option value="" hidden />
              {SIZES.map((each) => (
                <option key={each} value={each}>
                  {each}
                </option>
              ))}
            </select>
          </span>
          <Tool label="굵게" pressed={Boolean(deco.bold)} onClick={() => onDeco({ bold: deco.bold ? undefined : true })}>
            <b>B</b>
          </Tool>
          <Cut />
          {ALIGNS.map((align) => (
            <Tool key={align.label} label={align.label} pressed={deco.align === align.value} onClick={() => onDeco({ align: align.value })}>
              <Icon d={align.path} />
            </Tool>
          ))}
        </>
      ) : (
        <>
          {DIRS.map((dir) => (
            <Tool key={dir.value} label={dir.label} pressed={(deco.dir ?? 'h') === dir.value} onClick={() => onTurn(dir.value)}>
              <Icon d={dir.path} />
            </Tool>
          ))}
          <Cut />
          {DASHES.map((dash) => (
            <Tool key={dash.label} label={dash.label} pressed={deco.dash === dash.value} onClick={() => onDeco({ dash: dash.value })}>
              <Icon d={dash.path} />
            </Tool>
          ))}
          <Cut />
          <Tool label="가늘게" disabled={weight <= LINE_WEIGHT.min} onClick={() => onDeco({ weight: weight - 1 })}>
            −
          </Tool>
          <span className="num">{weight}px</span>
          <Tool label="더 굵게" disabled={weight >= LINE_WEIGHT.max} onClick={() => onDeco({ weight: weight + 1 })}>
            +
          </Tool>
        </>
      )}
      <Cut />
      {INKS.map((ink) => (
        <Tool key={ink.label} label={ink.label} pressed={(deco.color ?? '') === ink.value} onClick={() => onDeco({ color: ink.value || undefined })}>
          <i className="my-swatch" data-color={ink.value || undefined} />
        </Tool>
      ))}
      <Cut />
      <Tool label="하나 더 놓기" onClick={onCopy}>
        <Icon d={COPY} />
      </Tool>
      <Tool label="빼기" onClick={onRemove}>
        <Icon d={TRASH} />
      </Tool>
    </div>
  )
}
