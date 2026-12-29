// 고른 글·구분선 블록 옆에 뜨는 도구 줄
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Icon } from '../../shared/ui/Icon'
import { SureButton } from '../../shared/ui/SureButton'
import { INKS, LINE_WEIGHT, SIZES, TEXT_SIZE, type Deco } from './deco'
import { COPY, KEEP, MINUS, PLUS, TAKE, TRASH } from './icons'
import { GX, PANE_COLORS, PANE_MAX, PANE_NAME, type Item } from './layout'
import { NAME_LENGTH } from './tabs'

type Props = {
  item: Item
  onDeco: (patch: Partial<Deco>) => void
  onTurn: (dir: 'h' | 'v') => void
  /** 탭 나누기의 안쪽 탭을 바꾼다 */
  pane: PaneActions
  onCopy: () => void
  onRemove: () => void
}

export type PaneActions = {
  /** 지금 탭 안의 블록 수 */
  inner: number
  /** 밖에 있어 넣을 수 있는 블록 */
  outside: { id: string; name: string }[]
  taking: boolean
  onTaking: (open: boolean) => void
  onTake: (ids: string[]) => void
  onRename: (name: string) => void
  onAdd: () => void
  onRemove: () => void
  onColor: (color: string) => void
  onSave: (name: string) => void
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

function Take({ outside, onTake, onClose }: { outside: PaneActions['outside']; onTake: (ids: string[]) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>([])
  return (
    <div
      className="my-take"
      role="dialog"
      aria-label="이 탭에 넣을 블록"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onClose()
      }}
    >
      {outside.length === 0 ? (
        <>
          <b>넣을 블록이 없어요</b>
          <p className="sub">밖에 놓인 블록만 넣을 수 있어요. 주문 블록은 가려지지 않게 밖에 둬요.</p>
        </>
      ) : (
        <>
          <b>이 탭에 넣을 블록</b>
          {outside.map(({ id, name }) => (
            <label key={id}>
              <input type="checkbox" checked={picked.includes(id)} onChange={() => setPicked(picked.includes(id) ? picked.filter((each) => each !== id) : [...picked, id])} />
              {name}
            </label>
          ))}
          <footer>
            <button type="button" onClick={() => setPicked(outside.map((each) => each.id))}>
              모두 고르기
            </button>
            <button type="button" className="ok" disabled={!picked.length} onClick={() => onTake(picked)}>
              {picked.length ? `${picked.length}개 넣기` : '넣기'}
            </button>
          </footer>
        </>
      )}
    </div>
  )
}

function SaveTemplate({ auto, onSave, onClose }: { auto: string; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  return (
    <form
      className="my-take"
      role="dialog"
      aria-label="내 템플릿으로 저장"
      onSubmit={(event) => {
        event.preventDefault()
        onSave(name.trim() || auto)
        onClose()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onClose()
      }}
    >
      <b>내 템플릿으로 저장</b>
      <input className="my-pane-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={NAME_LENGTH} placeholder={auto} aria-label="템플릿 이름" autoComplete="off" autoFocus />
      <footer>
        <button type="button" onClick={onClose}>
          취소
        </button>
        <button type="submit" className="ok">
          저장
        </button>
      </footer>
    </form>
  )
}

function PaneTools({ item, pane }: { item: Item; pane: PaneActions }) {
  const [saving, setSaving] = useState(false)
  const panes = item.panes!
  const name = panes.names[panes.current]
  return (
    <>
      <input
        // 다른 탭을 열거나 되돌리면 다시 만든다
        key={`${panes.current}:${name}`}
        className="my-pane-name"
        maxLength={PANE_NAME}
        defaultValue={name}
        aria-label="지금 연 탭의 이름"
        title="지금 연 탭의 이름"
        autoComplete="off"
        onBlur={(event) => {
          if (event.target.value === name) return
          pane.onRename(event.target.value)
          if (!event.target.value.trim()) event.target.value = name
        }}
        onKeyDown={(event) => event.key === 'Enter' && !event.nativeEvent.isComposing && event.currentTarget.blur()}
      />
      <Tool label="탭 더하기" disabled={panes.names.length >= PANE_MAX} onClick={pane.onAdd}>
        <Icon d={PLUS} />
      </Tool>
      {pane.inner > 0 && panes.names.length > 2 ? (
        // 안에 블록이 있으면 그 자리에서 한 번 더 묻는다
        <SureButton key={panes.current} label={`이 탭과 안의 블록 ${pane.inner}개 빼기`} onSure={pane.onRemove}>
          <Icon d={MINUS} />
        </SureButton>
      ) : (
        <Tool label="이 탭 빼기" disabled={panes.names.length <= 2} onClick={pane.onRemove}>
          <Icon d={MINUS} />
        </Tool>
      )}
      <Cut />
      <span className="my-take-at">
        <Tool
          label="있는 블록 넣기"
          pressed={pane.taking}
          onClick={() => {
            setSaving(false)
            pane.onTaking(!pane.taking)
          }}
        >
          <Icon d={TAKE} />
        </Tool>
        {pane.taking && <Take outside={pane.outside} onTake={pane.onTake} onClose={() => pane.onTaking(false)} />}
        <Tool
          label="내 템플릿으로 저장"
          pressed={saving}
          onClick={() => {
            pane.onTaking(false)
            setSaving(!saving)
          }}
        >
          <Icon d={KEEP} />
        </Tool>
        {saving && <SaveTemplate auto={panes.names.join('·').slice(0, NAME_LENGTH)} onSave={pane.onSave} onClose={() => setSaving(false)} />}
      </span>
      <Cut />
      {PANE_COLORS.map((color) => (
        <Tool key={color.label} label={color.label} pressed={(panes.color ?? '') === color.value} onClick={() => pane.onColor(color.value)}>
          <i className="my-swatch" data-pane={color.value} />
        </Tool>
      ))}
    </>
  )
}

export function DecoTools({ item, onDeco, onTurn, pane, onCopy, onRemove }: Props) {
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
    <div className="my-float-tools" role="toolbar" aria-label="블록 꾸미기" data-below={below || undefined} data-up={(below && item.y + item.h > 9) || undefined} style={{ ...side, ['--edge' as string]: below ? item.y + item.h : item.y } as CSSProperties}>
      {item.type === 'tabs' ? (
        <PaneTools item={item} pane={pane} />
      ) : item.type === 'txt' ? (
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
      {item.type !== 'tabs' && (
        <>
          <Cut />
          {INKS.map((ink) => (
            <Tool key={ink.label} label={ink.label} pressed={(deco.color ?? '') === ink.value} onClick={() => onDeco({ color: ink.value || undefined })}>
              <i className="my-swatch" data-color={ink.value || undefined} />
            </Tool>
          ))}
        </>
      )}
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
