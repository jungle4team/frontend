import { useEffect, useRef, type KeyboardEvent } from 'react'
import { fitMenu } from './fitMenu'
import './IndicatorMenu.css'
import { GROUPS, isOn, parseMas, toggle, type ChartSettings } from './settings'

type Props = {
  settings: ChartSettings
  onChange: (settings: ChartSettings) => void
}

/** 차트의 지표를 켜고 끄는 목록 */
export function IndicatorMenu({ settings, onChange }: Props) {
  const box = useRef<HTMLDetailsElement>(null)
  const count = settings.on.length + settings.extras.length

  // 바깥을 누르면 닫는다
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) box.current.open = false
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !box.current?.open) return
    event.preventDefault() // 목록만 닫고 상세 창은 그대로 둔다
    box.current.open = false
    box.current.querySelector('summary')!.focus()
  }

  // 열 때 차트 칸 밖으로 잘리지 않게 자리를 맞춘다
  const fit = () => {
    if (box.current?.open) fitMenu(box.current.querySelector<HTMLElement>('.indicators-menu')!)
  }

  const setMas = (input: HTMLInputElement) => {
    const mas = parseMas(input.value)
    if (mas.length && mas.join() !== settings.mas.join()) onChange({ ...settings, mas })
    input.value = (mas.length ? mas : settings.mas).join(', ')
  }

  return (
    <details ref={box} className="indicators" onKeyDown={onKeyDown} onToggle={fit}>
      <summary>지표{count > 0 && ` ${count}`}</summary>
      <div className="indicators-menu pop-menu" role="group" aria-label="지표">
        {GROUPS.map((group) => (
          <section key={group.title}>
            <h3>{group.title}</h3>
            {group.items.map((item) => (
              <div key={item.name}>
                <label>
                  <input type="checkbox" checked={isOn(settings, item)} onChange={(e) => onChange(toggle(settings, item, e.target.checked))} />
                  {item.name}
                  {item.note && <small>{item.note}</small>}
                </label>
                {'key' in item && item.key === 'ma' && (
                  <label className="indicators-periods">
                    기간
                    <input
                      key={settings.mas.join()}
                      defaultValue={settings.mas.join(', ')}
                      aria-label="이동평균선 기간. 쉼표로 나눠 다섯 개까지"
                      inputMode="numeric"
                      onBlur={(e) => setMas(e.currentTarget)}
                      onKeyDown={(e) => e.key === 'Enter' && setMas(e.currentTarget)}
                    />
                  </label>
                )}
              </div>
            ))}
          </section>
        ))}
        {count > 0 && (
          <button type="button" className="indicators-off" onClick={() => onChange({ ...settings, on: [], extras: [] })}>
            지표 모두 끄기
          </button>
        )}
      </div>
    </details>
  )
}
