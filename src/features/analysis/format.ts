import { formatNumber, formatSigned } from '../../shared/format'

export const won = (value: number) => formatNumber(Math.round(value))
export const signedWon = (value: number) => `${formatSigned(Math.round(value))}원`
export const percent = (value: number, digits = 2) => `${formatSigned(value, digits)}%`
/** 부호는 뺄 때만. 비중처럼 늘 0 이상인 값에 쓴다 */
export const share = (value: number) => `${value < -0.05 ? '−' : ''}${Math.abs(value).toFixed(1)}%`

/** 막대 옆의 짧은 금액: "+12.3만", "−4,500" */
export function short(value: number) {
  const size = Math.abs(value)
  const sign = value > 0.5 ? '+' : value < -0.5 ? '−' : ''
  return sign + (size >= 1e4 ? `${(size / 1e4).toFixed(1)}만` : won(size))
}
