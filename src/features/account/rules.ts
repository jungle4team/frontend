import type { Holding, OrderStatus, TodayOrder } from './types'

export type SortKey = 'dayChangePct' | 'evaluationPnlKrw' | 'returnPct' | 'weightPct'

/** descending이면 큰 값부터. 비중이 없는 종목은 가장 작게 본다 */
export function sortHoldings(holdings: Holding[], key: SortKey, descending: boolean): Holding[] {
  const value = (holding: Holding) => holding[key] ?? -Infinity
  return [...holdings].sort((a, b) => (descending ? value(b) - value(a) : value(a) - value(b)))
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: '미체결',
  PARTIALLY_FILLED: '부분 체결',
  FILLED: '체결',
  CANCELLED: '취소',
  REJECTED: '거부',
  UNKNOWN: '확인 필요',
}

export const ORDER_FILTERS = [
  { value: 'all', label: '전체', match: () => true },
  { value: 'filled', label: '체결', match: (order: TodayOrder) => order.filledQuantity > 0 },
  {
    value: 'open',
    label: '미체결',
    match: (order: TodayOrder) => ['PENDING', 'PARTIALLY_FILLED', 'UNKNOWN'].includes(order.status),
  },
  { value: 'rejected', label: '거부', match: (order: TodayOrder) => order.status === 'REJECTED' },
] as const

export type OrderFilter = (typeof ORDER_FILTERS)[number]['value']

/** "4/10주 체결" 또는 "10주" */
export const quantityText = ({ quantity, filledQuantity }: TodayOrder) =>
  filledQuantity > 0 && filledQuantity < quantity
    ? `${filledQuantity.toLocaleString('ko-KR')}/${quantity.toLocaleString('ko-KR')}주 체결`
    : `${quantity.toLocaleString('ko-KR')}주`

const clock = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const day = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' })

/** 한국 시각 "10:40" */
export const timeText = (iso: string) => clock.format(new Date(iso))

/** 한국 시각 "12월 24일 15:30" */
export const dateTimeText = (iso: string) => `${day.format(new Date(iso))} ${timeText(iso)}`
