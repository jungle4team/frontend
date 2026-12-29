// 주문 하나의 정산(backend docs/live-order-rehearsal.md). 조회만 한다. 한 번에 한투를 여러 번 부르므로 펼칠 때만 읽는다
import { formatNumber } from '../../shared/format'
import { call, liveErrorText } from './live'

type Money = number | null
type RoundTrip = { netProfitKrw: Money; profitStatus: string }

export type Settlement = {
  orderId: string
  side: 'BUY' | 'SELL'
  status: string
  filledAmountKrw: Money
  matchedFeeKrw: Money
  matchedTaxKrw: Money
  cashAmountKrw: Money
  roundTrip: RoundTrip | null
  timing: 'PROVISIONAL' | 'RECHECKED'
  settlementDay: string | null
  pendingMessage: string | null
  /** 기다리는 동안 한투가 준 값. 확정이 아니다 */
  observed: { order: { filledAmountKrw: Money; feeKrw: Money; taxKrw: Money; cashAmountKrw: Money } | null; roundTrip: RoundTrip | null } | null
}

export type SettlementView = { title: string; rows: [label: string, value: string][]; note: string }

/** 금액을 보이지 않는 상태와 그 까닭 */
const NONE: Record<string, string> = {
  NO_FILL: '체결된 수량이 없어서 정산할 것이 없어요.',
  OUT_OF_RANGE: '석 달이 지난 주문이라 조회할 수 없어요.',
  AMBIGUOUS: '같은 종목의 다른 주문과 비용이 합쳐져 있어서 이 주문의 몫을 정할 수 없어요.',
  MISMATCH: '한국투자증권 자료와 주문 기록이 서로 달라서 금액을 보여 주지 않아요.',
}

/** 서버가 모르는 값은 0으로 바꾸지 않는다 */
const won = (value: Money | undefined) => (value == null ? '미확인' : `${formatNumber(value)}원`)

export function settlementView(data: Settlement): SettlementView {
  if (NONE[data.status]) return { title: '', rows: [], note: NONE[data.status] }
  const waiting = data.status === 'PENDING'
  const seen = data.observed?.order
  const amounts = waiting
    ? { filled: seen?.filledAmountKrw ?? data.filledAmountKrw, fee: seen?.feeKrw, tax: seen?.taxKrw, cash: seen?.cashAmountKrw }
    : { filled: data.filledAmountKrw, fee: data.matchedFeeKrw, tax: data.matchedTaxKrw, cash: data.cashAmountKrw }
  const trip = waiting ? data.observed?.roundTrip : data.roundTrip
  const rows: SettlementView['rows'] = [
    ['체결금액', won(amounts.filled)],
    ['수수료', won(amounts.fee)],
    ['세금', won(amounts.tax)],
    [data.side === 'BUY' ? '낸 금액' : '받은 금액', won(amounts.cash)],
  ]
  if (trip) rows.push(['매매손익(비용 뺌)', won(trip.netProfitKrw)])
  const partial = data.status === 'PARTIAL'
  const note = waiting
    ? (data.pendingMessage ?? '한국투자증권 자료를 기다리고 있어요.')
    : partial
      ? '확인된 값만 보여 줘요.'
      : data.timing === 'RECHECKED'
        ? '결제일 뒤에 다시 확인한 금액이에요.'
        : '결제 전에 조회한 금액이라 바뀔 수 있어요.'
  const doubt = trip && !trip.profitStatus.startsWith('MATCHED') ? ' 손익은 매입 기준이 확인되지 않아 참고용이에요.' : ''
  return { title: waiting ? '잠정' : partial ? '일부 확인' : '확인', rows, note: note + doubt }
}

export async function fetchSettlement(accountId: number, orderId: string): Promise<SettlementView> {
  const result = await call<Settlement>(`/api/accounts/${accountId}/live-orders/${orderId}/settlement`)
  if (!result.ok) return { title: '', rows: [], note: result.error.status === 404 ? '이 주문의 정산 내역을 찾지 못했어요.' : liveErrorText(result.error) }
  // 다른 주문의 답이면 쓰지 않는다
  return result.data?.orderId === orderId ? settlementView(result.data) : { title: '', rows: [], note: '주문 서버의 응답을 확인할 수 없어요.' }
}
