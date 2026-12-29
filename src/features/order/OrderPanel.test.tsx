import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmOrderDialog } from './ConfirmOrderDialog'
import { OrderPanel } from './OrderPanel'
import type { OrderTarget } from './target'
import type { OrderView } from './types'

const shown = vi.hoisted(() => ({ target: null as object | null }))
vi.mock('./target', () => ({ useOrderTarget: () => shown.target, orderTarget: vi.fn() }))
const held = vi.hoisted(() => ({ at: 70_100 }))
vi.mock('./live', () => ({ useLiveCapacity: () => ({ cash: 1_234_567, sellableQuantity: 3, reference: true, at: held.at }) }))
vi.mock('./review', () => ({ useReview: () => ({ review: null, busy: null, refused: null }), startOrderReview: vi.fn(), clearRefused: vi.fn() }))
vi.mock('./tracked', () => ({ useOrders: () => [], isBlocking: () => false }))
vi.mock('./TrackedOrders', () => ({ TrackedOrders: () => null }))

const panel = (target: OrderTarget | null, sample = false) => {
  shown.target = target
  return renderToStaticMarkup(<OrderPanel symbol="005930" name="삼성전자" price={70_100} bestAsk={70_200} bestBid={70_000} sample={sample} />)
}

describe('주문 칸의 주문 방식', () => {
  it('실전이면 실전 주문이라고 적고 계좌에서 읽은 값을 보인다', () => {
    const html = panel({ mode: 'live', accountId: 7 })
    expect(html).toContain('실전 주문')
    expect(html).not.toContain('가상 주문')
    expect(html).toContain('1,234,567원')
    expect(html).toContain('(참고)')
    expect(html).not.toContain('(예시)')
  })

  it('다른 가격으로 받은 참고값은 보이지 않고, 보는 화면의 시세 문제를 알린다', () => {
    held.at = 69_000
    shown.target = { mode: 'live', accountId: 7 }
    const html = renderToStaticMarkup(<OrderPanel symbol="005930" name="삼성전자" price={70_100} bestAsk={70_200} bestBid={70_000} quoteProblem="시장을 KRX로 두고 넣어 주세요." />)
    held.at = 70_100
    expect(html).not.toContain('1,234,567원')
    expect(html).toContain('시장을 KRX로 두고 넣어 주세요.')
    // 시세가 막혀도 주문 단추는 두고 서버가 가린다
    expect(html).not.toContain('order-button buy" disabled')
  })

  it('가상이면 지금처럼 예시 잔고다', () => {
    const html = panel({ mode: 'virtual' }, true)
    expect(html).toContain('가상 주문')
    expect(html).toContain('(예시)')
    expect(html).toContain('70,200')
  })

  it.each<OrderTarget | null>([null, { mode: 'unknown' }, { mode: 'live', accountId: 7 }])('가상으로 확인되지 않으면(%o) 예시 시세를 채우지 않는다', (target) => {
    const html = panel(target, true)
    expect(html).not.toContain('70,200')
    expect(html).not.toContain('70,100')
    expect(html).not.toContain('가상 주문')
  })
})

describe('실전 주문 확인 창', () => {
  const view = (kind: 'LIMIT' | 'CANCEL'): OrderView => ({
    id: 'id-1',
    terms: { clientOrderId: 'c-1', symbol: '005930', side: 'BUY', limitPrice: 70_000, quantity: 2 },
    expiresAt: '2030-01-01T00:00:00Z',
    state: 'DRAFT',
    cancelPending: false,
    filledQuantity: 0,
    remainingQuantity: 2,
    rejection: null,
    live: {
      id: 'id-1',
      accountId: 7,
      terms: { clientOrderId: 'c-1', tradingDay: '2026-12-29', kind, symbol: '005930', side: 'BUY', quantity: 2, limitPrice: 70_000, originalClientOrderId: null },
      riskPrice: 70_000,
      expiresAt: '2030-01-01T00:00:00Z',
      estimatedPrice: 70_000,
      expectedAmount: 140_000,
      projectedWeightPercent: 21.5,
    },
  })
  const dialog = (kind: 'LIMIT' | 'CANCEL') => renderToStaticMarkup(<ConfirmOrderDialog name="삼성전자" draft={view(kind)} busy={false} onCancel={() => {}} onConfirm={() => {}} />)

  it('실제 계좌로 나간다고 알린다', () => {
    expect(dialog('LIMIT')).toContain('실제 계좌로 주문이 나가요.')
    expect(dialog('LIMIT')).toContain('21.5%')
  })

  it('취소는 주문 단추가 아니라 취소 요청 단추다', () => {
    expect(dialog('CANCEL')).toContain('취소 요청 보내기')
    expect(dialog('CANCEL')).not.toContain('매수 주문</button>')
  })
})
