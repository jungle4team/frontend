type Props<T extends string> = {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

/** 제목 줄과 거르기에 쓰는 작은 글자 단추 묶음 */
export function Toggles<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <span className="br-toggles" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </span>
  )
}
