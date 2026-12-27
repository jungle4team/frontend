/** 목록 옆에 붙는 작은 선. 첫 값보다 오르면 빨강, 내리면 파랑 */
export function Spark({ values }: { values: number[] }) {
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  const points = values
    .map((value, i) => `${((i / (values.length - 1)) * 60).toFixed(1)},${(17 - ((value - min) / span) * 16).toFixed(1)}`)
    .join(' ')
  return (
    <svg className={`spark ${values.at(-1)! >= values[0] ? 'up' : 'dn'}`} viewBox="0 0 60 18" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
