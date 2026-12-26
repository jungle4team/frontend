// 한국거래소 호가 단위
export function tickSize(price: number): number {
  if (price < 2000) return 1;
  if (price < 5000) return 5;
  if (price < 20000) return 10;
  if (price < 50000) return 50;
  if (price < 200000) return 100;
  if (price < 500000) return 500;
  return 1000;
}

export const formatNumber = (value: number) => value.toLocaleString('ko-KR')

// 부호를 붙인다. 빼기는 더하기와 너비가 같은 − 를 쓴다
export function formatSigned(value: number, digits = 0): string {
  const text = Math.abs(value).toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  if (!/[1-9]/.test(text)) return text
  return (value > 0 ? '+' : '−') + text
}

export const formatRate = (price: number, prevClose: number) =>
  `${formatSigned(((price - prevClose) / prevClose) * 100, 2)}%`

/** "+100 (+0.14%)" */
export const formatChange = (price: number, prevClose: number) =>
  `${formatSigned(price - prevClose)} (${formatRate(price, prevClose)})`

export const changeClass = (difference: number) => (difference > 0 ? 'up' : difference < 0 ? 'dn' : '')
