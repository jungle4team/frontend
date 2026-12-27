import { useState } from 'react'
import { Segmented } from '../../shared/ui/Segmented'
import { addSaved, condition, CONDITIONS, loadSaved, PRESETS, sameConditions, storeSaved, type CondKey, type Condition } from './conditions'
import './ConditionBar.css'

export type Screen = { conditions: Condition[]; any: boolean; onlyMine: boolean }

const JOIN = [
  { value: 'all', label: '모두 맞는' },
  { value: 'any', label: '하나라도 맞는' },
] as const

export function ConditionBar({ screen, onChange }: { screen: Screen; onChange: (next: Screen) => void }) {
  const [saved, setSaved] = useState(loadSaved)
  const { conditions, any, onlyMine } = screen
  const change = (next: Partial<Screen>) => onChange({ ...screen, ...next })
  const keep = (next: typeof saved) => {
    setSaved(next)
    storeSaved(next)
  }
  const edit = (index: number, next: Partial<Condition>) =>
    change({ conditions: conditions.map((c, i) => (i === index ? { ...c, ...next } : c)) })

  return (
    <div className="condition-bar">
      <div className="presets" role="group" aria-label="조건 묶음">
        {PRESETS.map((preset) => {
          const on = sameConditions(conditions, preset.conditions) && !any
          return (
            <button key={preset.name} type="button" aria-pressed={on} onClick={() => change({ conditions: on ? [] : preset.conditions, any: false })}>
              {preset.name}
            </button>
          )
        })}
        {saved.map((item, index) => (
          <span key={item.name} className="saved">
            <button
              type="button"
              aria-pressed={sameConditions(conditions, item.conditions) && any === item.any}
              onClick={() => change({ conditions: item.conditions, any: item.any })}
            >
              {item.name}
            </button>
            <button type="button" aria-label={`${item.name} 지우기`} onClick={() => keep(saved.filter((_, i) => i !== index))}>
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="conditions">
        {conditions.map((c, index) => {
          const { label, unit } = CONDITIONS[c.key]
          return (
            <span key={c.key} className="condition">
              <span>{label}</span>
              <input
                value={c.text}
                inputMode="decimal"
                aria-label={`${label} 기준`}
                onChange={(event) => edit(index, { text: event.target.value.replace(/[^\d.,\-−]/g, '') })}
                onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
              />
              {unit && <span>{unit}</span>}
              <button type="button" title="이상과 이하 바꾸기" onClick={() => edit(index, { dir: c.dir === '이상' ? '이하' : '이상' })}>
                {c.dir}
              </button>
              <button type="button" aria-label={`${label} 조건 빼기`} onClick={() => change({ conditions: conditions.filter((_, i) => i !== index) })}>
                ×
              </button>
            </span>
          )
        })}
        <select
          value=""
          aria-label="조건 추가"
          onChange={(event) => event.target.value && change({ conditions: [...conditions, condition(event.target.value as CondKey)] })}
        >
          <option value="">+ 조건 추가</option>
          {(Object.keys(CONDITIONS) as CondKey[])
            .filter((key) => !conditions.some((c) => c.key === key))
            .map((key) => (
              <option key={key} value={key}>
                {CONDITIONS[key].label}
              </option>
            ))}
        </select>
        {conditions.length > 1 && (
          <Segmented label="조건 묶는 법" options={JOIN} value={any ? 'any' : 'all'} onChange={(value) => change({ any: value === 'any' })} />
        )}
        <span className="gap" />
        <button type="button" className="option" aria-pressed={onlyMine} onClick={() => change({ onlyMine: !onlyMine })}>
          내 종목에서만
        </button>
        {conditions.length > 0 && (
          <>
            <button type="button" className="option" onClick={() => keep(addSaved(saved, conditions, any))}>
              이 조건 저장
            </button>
            <button type="button" className="option" onClick={() => change({ conditions: [] })}>
              지우기
            </button>
          </>
        )}
      </div>
    </div>
  )
}
