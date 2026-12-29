import { afterEach, expect, it, vi } from 'vitest'
import { fetchSettlement, settlementView, type Settlement } from './settlement'

vi.mock('../auth/session', () => ({ currentSession: () => ({ status: 'anonymous' }), useSession: vi.fn(), refreshSession: vi.fn() }))
vi.mock('../account/live', () => ({ reloadAccount: vi.fn() }))
afterEach(() => vi.unstubAllGlobals())

const settled: Settlement = {
  orderId: 'o-1',
  side: 'SELL',
  status: 'MATCHED',
  filledAmountKrw: 210_300,
  matchedFeeKrw: 5,
  matchedTaxKrw: 410,
  cashAmountKrw: 209_885,
  roundTrip: { netProfitKrw: -39, profitStatus: 'MATCHED_NET' },
  timing: 'RECHECKED',
  settlementDay: '2026-12-31',
  pendingMessage: null,
  observed: null,
}

it('확정된 정산은 서버가 확인한 금액을 그대로 적는다', () => {
  expect(settlementView(settled)).toEqual({
    title: '확인',
    rows: [
      ['체결금액', '210,300원'],
      ['수수료', '5원'],
      ['세금', '410원'],
      ['받은 금액', '209,885원'],
      ['매매손익(비용 뺌)', '-39원'],
    ],
    note: '결제일 뒤에 다시 확인한 금액이에요.',
  })
})

it('기다리는 정산은 잠정이라고 적고, 모르는 값을 0으로 바꾸지 않는다', () => {
  const view = settlementView({ ...settled, status: 'PENDING', matchedFeeKrw: null, pendingMessage: '결제일 뒤에 다시 대조해요.', observed: { order: { filledAmountKrw: 210_300, feeKrw: null, taxKrw: 0, cashAmountKrw: null }, roundTrip: null } })
  expect(view.title).toBe('잠정')
  expect(view.rows.map(([, value]) => value)).toEqual(['210,300원', '미확인', '0원', '미확인'])
  expect(view.note).toBe('결제일 뒤에 다시 대조해요.')
})

it.each(['NO_FILL', 'OUT_OF_RANGE', 'AMBIGUOUS', 'MISMATCH'])('%s이면 금액 없이 까닭만 보인다', (status) => {
  expect(settlementView({ ...settled, status })).toMatchObject({ rows: [], note: expect.stringMatching(/요\.$/) })
})

it('매입 기준이 확인되지 않은 손익은 참고용이라고 적는다', () => {
  expect(settlementView({ ...settled, roundTrip: { netProfitKrw: 10, profitStatus: 'UNVERIFIED' } }).note).toContain('참고용')
})

it('다른 주문의 답은 쓰지 않는다', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { ...settled, orderId: 'o-2' } }))))
  expect(await fetchSettlement(7, 'o-1')).toMatchObject({ rows: [], note: '주문 서버의 응답을 확인할 수 없어요.' })
})
