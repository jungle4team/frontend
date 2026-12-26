import { expect, it } from 'vitest'
import { canCancel, checkOf, currentOrders, isBlocking, removeOrder, restore, saveOrder, statusText, type Tracked } from './tracked'
import type { OrderState, OrderView } from './types'

const view = (state: OrderState, extra: Partial<OrderView> = {}): OrderView => ({
  id: 'a',
  terms: { clientOrderId: 'k', symbol: '005930', side: 'BUY', limitPrice: 72_400, quantity: 10 },
  expiresAt: '2026-12-27T01:05:00Z',
  state,
  cancelPending: false,
  filledQuantity: 0,
  remainingQuantity: 10,
  rejection: null,
  ...extra,
})
const order = (state: OrderState, check: Tracked['check'] = 'ok', id = 'a'): Tracked => ({ name: '삼성전자', view: view(state, { id }), check })

it('초안 그대로인 주문은 만료된 뒤에야 접수되지 않았다고 본다', () => {
  const expiry = Date.parse('2026-12-27T01:05:00Z')
  expect(checkOf(view('DRAFT'), expiry - 1)).toBe('unknown')
  expect(checkOf(view('DRAFT'), expiry)).toBe('notSent')
  expect([checkOf(view('UNKNOWN'), 0), checkOf(view('SUBMITTING'), 0), checkOf(view('OPEN'), 0)]).toEqual(['unknown', 'unknown', 'ok'])
})

it('접수 여부를 모르면 새 주문을 막고, 남은 주문만 취소할 수 있다', () => {
  expect((['sending', 'unknown', 'missing'] as const).every((check) => isBlocking(order('DRAFT', check)))).toBe(true)
  expect(isBlocking(order('OPEN'))).toBe(false)
  expect(canCancel(order('OPEN'))).toBe(true)
  expect(canCancel(order('FILLED'))).toBe(false)
  expect(canCancel(order('OPEN', 'unknown'))).toBe(false)
})

it('상태를 말로 알려 준다', () => {
  expect(statusText(order('OPEN'))).toBe('접수됐어요. 체결을 기다려요.')
  expect(statusText({ ...order('REJECTED'), view: view('REJECTED', { rejection: 'INSUFFICIENT_CASH' }) })).toBe('거절됐어요. 돈이 모자라요.')
  expect(statusText({ ...order('CANCELED'), view: view('CANCELED', { filledQuantity: 4 }) })).toBe('4주 체결 뒤 취소됐어요.')
})

it('보내던 중에 창이 닫힌 주문은 모르는 주문으로 되살린다', () => {
  expect(restore(JSON.stringify([order('DRAFT', 'sending')]))[0].check).toBe('unknown')
  expect(restore('{')).toEqual([])
  expect(restore(null)).toEqual([])
})

it('새 주문은 맨 위에, 같은 주문은 제자리에서 고치고 다섯 개까지 남긴다', () => {
  for (const id of ['1', '2', '3', '4', '5', '6']) saveOrder(order('OPEN', 'ok', id))
  saveOrder(order('CANCELED', 'ok', '4'))
  expect(currentOrders().map((item) => item.view.id)).toEqual(['6', '5', '4', '3', '2'])
  expect(currentOrders()[2].view.state).toBe('CANCELED')
  removeOrder('4')
  expect(currentOrders()).toHaveLength(4)
})
