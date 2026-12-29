import { beforeEach, describe, expect, it } from 'vitest'
import { canCancel, checkOf, currentOrders, isBlocking, removeOrder, restore, saveOrder, statusText, type Tracked } from './tracked'
import type { OrderState, OrderView } from './types'

const live: OrderView['live'] = {
  id: 'a',
  accountId: 7,
  terms: { clientOrderId: 'k', tradingDay: '2026-12-27', kind: 'LIMIT', symbol: '005930', side: 'BUY', quantity: 10, limitPrice: 72_400, originalClientOrderId: null },
  riskPrice: 72_400,
  expiresAt: '2026-12-27T01:05:00Z',
  estimatedPrice: 72_400,
  expectedAmount: 724_000,
  projectedWeightPercent: null,
}

const view = (state: OrderState, extra: Partial<OrderView> = {}): OrderView => ({
  id: 'a',
  terms: { clientOrderId: 'k', symbol: '005930', side: 'BUY', limitPrice: 72_400, quantity: 10 },
  expiresAt: '2026-12-27T01:05:00Z',
  state,
  cancelPending: false,
  filledQuantity: 0,
  remainingQuantity: 10,
  live,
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
  expect(statusText(order('OPEN'))).toBe('접수됐어요. 체결은 내 계좌의 오늘 주문에서 확인해 주세요.')
  expect(statusText(order('REJECTED'))).toBe('거절됐어요.')
  expect(statusText(order('CANCELED'))).toBe('취소됐어요.')
})

it('보내던 중에 창이 닫힌 주문은 모르는 주문으로 되살린다', () => {
  expect(restore(JSON.stringify([order('DRAFT', 'sending')]))[0].check).toBe('unknown')
  expect(restore('{')).toEqual([])
  expect(restore(null)).toEqual([])
  // 지난 버전의 가상 주문은 버린다
  expect(restore(JSON.stringify([{ ...order('OPEN'), view: { ...view('OPEN'), live: undefined } }]))).toEqual([])
})

const ids = () => currentOrders().map((item) => item.view.id)

describe('주문 목록', () => {
  beforeEach(() => {
    for (const id of ids()) removeOrder(id)
  })

  it('새 주문은 맨 위에 두고 같은 주문은 제자리에서 고친다', () => {
    saveOrder(order('OPEN', 'ok', '1'))
    saveOrder(order('OPEN', 'ok', '2'))
    saveOrder(order('CANCELED', 'ok', '1'))
    expect(ids()).toEqual(['2', '1'])
    expect(currentOrders()[1].view.state).toBe('CANCELED')
    removeOrder('1')
    expect(ids()).toEqual(['2'])
  })

  it('진행 중이거나 접수 여부를 모르는 주문은 남기고 끝난 주문만 다섯 건으로 줄인다', () => {
    saveOrder(order('OPEN', 'ok', 'open'))
    saveOrder(order('PARTIALLY_FILLED', 'ok', 'part'))
    saveOrder({ ...order('OPEN'), view: view('OPEN', { id: 'canceling', cancelPending: true }) })
    saveOrder(order('DRAFT', 'unknown', 'unknown'))
    for (const id of ['1', '2', '3', '4', '5', '6']) saveOrder(order('FILLED', 'ok', id))
    expect(ids()).toEqual(['6', '5', '4', '3', '2', 'unknown', 'canceling', 'part', 'open'])
  })

  it('상태를 고칠 때는 지우지 않고 다음 주문을 넣을 때 정리한다', () => {
    saveOrder(order('OPEN', 'ok', 'old'))
    for (const id of ['1', '2', '3', '4', '5']) saveOrder(order('FILLED', 'ok', id))
    saveOrder(order('FILLED', 'ok', 'old'))
    expect(ids()).toEqual(['5', '4', '3', '2', '1', 'old'])
    saveOrder(order('DRAFT', 'sending', 'next'))
    expect(ids()).toEqual(['next', '5', '4', '3', '2', '1'])
  })
})
