import { useEffect, useRef, type CSSProperties } from 'react'
import './Segmented.css'

type Props<T extends string> = {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
}

/** 하나를 고르는 단추 묶음. 고른 자리 표시가 미끄러져 옮겨 간다. */
export function Segmented<T extends string>({ label, options, value, onChange, className }: Props<T>) {
  const index = options.findIndex((option) => option.value === value)
  const style = { '--n': options.length, '--i': Math.max(index, 0) } as CSSProperties
  const root = useRef<HTMLDivElement>(null)

  // 좁은 화면에서 옆으로 밀려 있어도 고른 칸은 보이게
  useEffect(() => {
    root.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [value])

  return (
    <div ref={root} role="group" aria-label={label} className={className ? `seg ${className}` : 'seg'} style={style}>
      <i hidden={index < 0} />
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}
