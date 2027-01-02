import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { initialState } from '../market/state'
import type { Market } from '../market/useMarket'
import { MarketOrderPanel } from './MarketOrderPanel'

// 정적 렌더에서는 저장소 구독을 쓸 수 없다
vi.mock('./TrackedOrders', () => ({ TrackedOrders: () => null }))
vi.mock('./tracked', async (original) => ({ ...(await original<typeof import('./tracked')>()), useOrders: () => [] }))

const market = (live: boolean) => ({ live, state: initialState({ symbol: '005930', venue: 'KRX' }) }) as unknown as Market
const panel = (live: boolean) => renderToStaticMarkup(<MarketOrderPanel market={market(live)} symbol="005930" showName />)

describe('주문 칸의 예시 시세 표시', () => {
  it('시세 서버에 닿기 전에는 호가와 지정가에 예시라고 적는다', () => {
    const html = panel(false)
    expect(html).toContain('팔기 (예시)')
    expect(html).toContain('사기 (예시)')
    expect(html).toContain('지정가 (예시)')
  })

  it('서버 시세를 쓰면 적지 않는다', () => {
    const html = panel(true)
    expect(html).not.toContain('팔기 (예시)')
    expect(html).not.toContain('지정가 (예시)')
  })
})
