import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmOrderDialog } from './ConfirmOrderDialog'
import { OrderPanel } from './OrderPanel'
import { sendBlock } from './quote'
import type { OrderTarget } from './target'
import type { OrderView } from './types'

const shown = vi.hoisted(() => ({ target: null as object | null }))
vi.mock('./target', async (actual) => ({ ...(await actual<typeof import('./target')>()), useOrderTarget: () => shown.target, usePermit: () => held.permit, orderTarget: vi.fn(), blockedText: (reason: string) => `막힘:${reason}` }))
const held = vi.hoisted(() => ({ at: 70_100, sellable: 3, cash: 1_234_567, permit: undefined as { permitted: boolean; maxQuantity: number } | undefined, refused: null as { symbol: string; message: string } | null }))
vi.mock('./live', () => ({ useLiveCapacity: (accountId?: number) => (accountId ? { cash: held.cash, sellableQuantity: held.sellable, at: held.at } : undefined) }))
vi.mock('./review', () => ({ useReview: () => ({ review: null, busy: null, refused: held.refused }), startOrderReview: vi.fn(), clearRefused: vi.fn(), dropOtherDraft: vi.fn(), setOrderWriting: vi.fn() }))
vi.mock('./tracked', () => ({ useOrders: () => [], isBlocking: () => false, setOrderAccount: vi.fn() }))
vi.mock('./TrackedOrders', () => ({ TrackedOrders: () => null }))

const panel = (target: OrderTarget | null, offline = false) => {
  shown.target = target
  return renderToStaticMarkup(<OrderPanel symbol="005930" name="삼성전자" price={70_100} bestAsk={70_200} bestBid={70_000} offline={offline} venue="KRX" />)
}

const READY: OrderTarget = { ready: true, accountId: 7, feed: true }
const DISABLED_BUY = /order-button buy" disabled=""/

describe('지정가를 처음 채우기', () => {
  const priced = (bestAsk: number | null, bestBid: number | null) => {
    shown.target = READY
    return renderToStaticMarkup(<OrderPanel symbol="005930" name="삼성전자" price={70_100} bestAsk={bestAsk} bestBid={bestBid} venue="KRX" />)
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

  it('다른 가격으로 받은 참고값은 보이지 않는다', () => {
    held.at = 69_000
    const html = panel(READY)
    held.at = 70_100
    expect(html).not.toContain('1,234,567원')
  })

  it('계산한 수량이 0주인 비율 단추는 막는다', () => {
    const off = (html: string) => [...html.matchAll(/<button type="button"( disabled="")?>(10%|25%|50%|최대)</g)].map(([, disabled, label]) => label + (disabled ? ' 막힘' : ''))
    // 70,100원에 1,234,567원이면 17주라 10%도 1주다
    expect(off(panel(READY))).toEqual(['10%', '25%', '50%', '최대'])
    held.cash = 210_300
    expect(off(panel(READY))).toEqual(['10% 막힘', '25% 막힘', '50%', '최대'])
    held.cash = 70_000
    expect(off(panel(READY))).toEqual(['10% 막힘', '25% 막힘', '50% 막힘', '최대 막힘'])
    held.cash = 1_234_567
  })

  it('종목·거래소 권한이 없으면 막고, 한 번에 낼 수 있는 수량까지만 채운다', () => {
    held.permit = { permitted: false, maxQuantity: 0 }
    expect(panel(READY)).toMatch(DISABLED_BUY)
    expect(panel(READY)).toContain('KRX에 주문할 수 없어요')
    held.permit = { permitted: true, maxQuantity: 1 }
    const html = panel(READY)
    held.permit = undefined
    expect(html).not.toMatch(DISABLED_BUY)
    expect(html).toMatch(/disabled="">50%/)
    expect(html).toContain('<button type="button">최대')
  })

  it('시세가 끊겼거나 시장이 맞지 않으면 단추를 막고, 호가가 늦은 것은 알리기만 한다', () => {
    shown.target = READY
    const quoted = (props: object) => renderToStaticMarkup(<OrderPanel symbol="005930" name="삼성전자" price={70_100} bestAsk={70_200} bestBid={70_000} venue="NXT" {...props} />)
    expect(quoted({ quoteBlock: '시세가 끊겼어요.' })).toMatch(DISABLED_BUY)
    expect(quoted({ quoteBlock: '시세가 끊겼어요.' })).toContain('시세가 끊겼어요.')
    const late = quoted({ quoteNote: '호가가 늦어요.' })
    expect(late).toContain('호가가 늦어요.')
    expect(late).not.toMatch(DISABLED_BUY)
    expect(late).toContain('NXT 실전 주문')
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

  it('시세 서버에 닿기 전에는 주문 칸에 값을 채우지 않는다', () => {
    const html = panel(READY, true)
    expect(html).not.toContain('70,200')
    expect(html).not.toContain('70,100')
  })
})

describe('실전 주문 확인 창', () => {
  const view = (kind: 'LIMIT' | 'CANCEL', more: Partial<OrderView['live']> = {}, venue?: 'KRX' | 'NXT'): OrderView => ({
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
      terms: { clientOrderId: 'c-1', tradingDay: '2026-12-29', kind, venue, symbol: '005930', side: 'BUY', quantity: 2, limitPrice: 70_000, originalClientOrderId: null },
      riskPrice: 70_000,
      expiresAt: '2030-01-01T00:00:00Z',
      estimatedPrice: 70_000,
      expectedAmount: 140_000,
      projectedWeightPercent: 21.5,
      ...more,
    },
  })
  const show = (draft: OrderView, block?: string, said?: string) => renderToStaticMarkup(<ConfirmOrderDialog name="삼성전자" draft={draft} said={said} busy={false} block={block} onCancel={() => {}} onConfirm={() => {}} />)
  const dialog = (kind: 'LIMIT' | 'CANCEL') => show(view(kind))

  it('서버가 돌려준 거래소와 예상 금액을 적고, 모르는 금액은 0으로 적지 않는다', () => {
    expect(show(view('LIMIT', {}, 'NXT'))).toContain('NXT 애프터마켓')
    expect(dialog('LIMIT')).toContain('<dd>KRX</dd>')
    expect(show(view('LIMIT', { expectedAmount: 140_500 }))).toContain('140,500원')
    expect(show(view('LIMIT', { expectedAmount: null }))).toContain('미확인')
  })

  it('보낼 수 없는 동안에는 까닭을 적고 주문 단추만 막는다', () => {
    const html = show(view('LIMIT'), '시세가 끊겼어요.')
    expect(html).toContain('시세가 끊겼어요.')
    expect(html).toMatch(DISABLED_BUY)
    expect(html).toContain('<button type="button">취소</button>')
  })

  it('새 주문은 보고 있는 종목과 거래소가 같을 때만 보내고, 취소는 이 기준을 쓰지 않는다', () => {
    const quote = { symbol: '005930', venue: 'KRX', block: '' } as const
    expect(sendBlock(view('LIMIT'), quote)).toBe('')
    expect(sendBlock(view('LIMIT'), { ...quote, block: '끊겼어요.' })).toBe('끊겼어요.')
    for (const wrong of [null, { ...quote, symbol: '000660' }, { ...quote, venue: 'NXT' as const }, { ...quote, venue: 'INTEGRATED' as const }]) {
      expect(sendBlock(view('LIMIT'), wrong)).toContain('시세를 보고 있을 때만')
      expect(sendBlock(view('CANCEL'), wrong)).toBe('')
    }
    expect(sendBlock(view('LIMIT', {}, 'NXT'), quote)).not.toBe('')
  })

  it('실제 계좌로 나간다고 알린다', () => {
    expect(dialog('LIMIT')).toContain('실제 계좌로 주문이 나가요.')
    expect(dialog('LIMIT')).toContain('21.5%')
  })

  it('AI 주문이면 내가 말한 문장을 서버의 조건과 나란히 보이고 고칠 수 있다', () => {
    const html = show(view('LIMIT'), '', '삼성전자 두 주를 칠만 원에 매도해 줘')
    expect(html).toContain('<blockquote>삼성전자 두 주를 칠만 원에 매도해 줘</blockquote>')
    expect(html).toContain('삼성전자 (005930)')
    expect(html).toContain('<strong class="up">매수</strong>')
    expect(html).toContain('실전 매수 제출')
    expect(html).toContain('수정</button>')
    // 직접 연 확인에는 말한 문장도 수정 단추도 없다
    expect(dialog('LIMIT')).not.toContain('내가 말한 내용')
    expect(dialog('LIMIT')).not.toContain('수정</button>')
  })

  it('취소는 주문 단추가 아니라 취소 요청 단추다', () => {
    expect(dialog('CANCEL')).toContain('취소 요청 보내기')
    expect(dialog('CANCEL')).not.toContain('제출</button>')
  })
})
