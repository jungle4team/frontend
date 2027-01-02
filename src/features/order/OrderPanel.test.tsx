import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmOrderDialog } from './ConfirmOrderDialog'
import { OrderPanel } from './OrderPanel'
import type { OrderTarget } from './target'
import type { OrderView } from './types'

const shown = vi.hoisted(() => ({ target: null as object | null }))
vi.mock('./target', () => ({ useOrderTarget: () => shown.target, orderTarget: vi.fn(), blockedText: (reason: string) => `막힘:${reason}` }))
const held = vi.hoisted(() => ({ at: 70_100, refused: null as { symbol: string; message: string } | null }))
vi.mock('./live', () => ({ useLiveCapacity: (accountId?: number) => (accountId ? { cash: 1_234_567, sellableQuantity: 3, at: held.at } : undefined) }))
vi.mock('./review', () => ({ useReview: () => ({ review: null, busy: null, refused: held.refused }), startOrderReview: vi.fn(), clearRefused: vi.fn() }))
vi.mock('./tracked', () => ({ useOrders: () => [], isBlocking: () => false }))
vi.mock('./TrackedOrders', () => ({ TrackedOrders: () => null }))

const panel = (target: OrderTarget | null, sample = false) => {
  shown.target = target
  return renderToStaticMarkup(<OrderPanel symbol="005930" name="삼성전자" price={70_100} bestAsk={70_200} bestBid={70_000} sample={sample} />)
}

const READY: OrderTarget = { ready: true, accountId: 7, feed: true }
const DISABLED_BUY = /order-button buy" disabled=""/

describe('지정가를 처음 채우기', () => {
  const priced = (bestAsk: number | null, bestBid: number | null) => {
    shown.target = READY
    return renderToStaticMarkup(<OrderPanel symbol="005930" name="삼성전자" price={70_100} bestAsk={bestAsk} bestBid={bestBid} />)
  }
  const filled = /id="order-price"[^>]*value="70,100"/

  it('양쪽 호가가 있으면 현재가를 넣는다', () => {
    expect(priced(70_200, 70_000)).toMatch(filled)
  })

  it.each([
    ['호가가 없으면', null, null],
    ['살 호가만 있으면', 70_200, null],
    ['팔 호가만 있으면', null, 70_000],
  ])('%s 비워 두고 넣어 달라고 한다', (_, bestAsk, bestBid) => {
    const html = priced(bestAsk, bestBid)
    expect(html).toMatch(/id="order-price"[^>]*value=""/)
    expect(html).toContain('가격을 넣어 주세요.')
    expect(html).toMatch(DISABLED_BUY)
  })
})

describe('주문 칸의 주문 상태', () => {
  it('주문할 수 있으면 실전 주문이라고 적고 계좌에서 읽은 값을 보인다', () => {
    const html = panel(READY)
    expect(html).toContain('실전 주문')
    expect(html).toContain('1,234,567원')
    expect(html).toContain('(참고)')
    expect(html).not.toContain('가상')
    expect(html).not.toContain('체결통보 미연결')
    expect(html).not.toMatch(DISABLED_BUY)
  })

  it('개인 체결통보가 붙지 않았으면 알리고, 주문은 막지 않는다', () => {
    const html = panel({ ready: true, accountId: 7, feed: false })
    expect(html).toContain('개인 체결통보 미연결')
    expect(html).not.toMatch(DISABLED_BUY)
  })

  it('다른 가격으로 받은 참고값은 보이지 않고, 보는 화면의 시세 문제를 알린다', () => {
    held.at = 69_000
    shown.target = READY
    const html = renderToStaticMarkup(<OrderPanel symbol="005930" name="삼성전자" price={70_100} bestAsk={70_200} bestBid={70_000} quoteProblem="시장을 KRX로 두고 넣어 주세요." />)
    held.at = 70_100
    expect(html).not.toContain('1,234,567원')
    expect(html).toContain('시장을 KRX로 두고 넣어 주세요.')
    // 시세가 막혀도 주문 단추는 두고 서버가 가린다
    expect(html).not.toMatch(DISABLED_BUY)
  })

  it.each<OrderTarget | null>([
    null,
    { ready: false, reason: 'UNKNOWN' },
    { ready: false, reason: 'LOGIN_REQUIRED' },
    { ready: false, reason: 'LIVE_DISABLED' },
    { ready: false, reason: 'ORDER_LOCKED', accountId: 7 },
  ])('주문할 수 없으면(%o) 단추를 막고 잔고를 보이지 않는다', (target) => {
    const html = panel(target)
    expect(html).toMatch(DISABLED_BUY)
    expect(html).not.toContain('1,234,567원')
    expect(html).not.toContain('가상')
    expect(html).toContain(target && !target.ready ? `막힘:${target.reason}` : '확인하는 중')
  })

  it('확인하지 못했으면 다시 확인할 수 있고, 계좌가 없으면 연결하러 갈 수 있다', () => {
    expect(panel({ ready: false, reason: 'UNKNOWN' })).toContain('다시 확인')
    expect(panel({ ready: false, reason: 'ACCOUNT_REQUIRED' })).toContain('계좌 연결하기')
    expect(panel({ ready: false, reason: 'LIVE_DISABLED' })).not.toContain('계좌 연결하기')
  })

  it('보내려다 안 보낸 주문은 막힌 까닭보다 먼저 알린다', () => {
    held.refused = { symbol: '005930', message: '주문은 보내지 않았어요.' }
    const html = panel({ ready: false, reason: 'NO_PERMISSION', accountId: 7 })
    held.refused = null
    expect(html).toContain('주문은 보내지 않았어요.')
  })

  it('예시 시세는 주문 칸에 채우지 않는다', () => {
    const html = panel(READY, true)
    expect(html).not.toContain('70,200')
    expect(html).not.toContain('70,100')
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
