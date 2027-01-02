// 주문 칸이 보고 있는 시세. 확인 창은 상세 창 밖에 있어서, 보내기 직전의 시세 상태를 여기에서 읽는다
import { useSyncExternalStore } from 'react'
import { createStore } from '../../shared/store'
import type { Venue } from '../market/types'
import { venueOf, type OrderView } from './types'

/** block은 이 시세로 새 지정가 주문을 낼 수 없는 까닭. 괜찮으면 빈 글 */
export type OrderQuote = { symbol: string; venue: Venue; block: string }

const store = createStore<OrderQuote | null>(() => null)
export const currentQuote = store.get
export const setOrderQuote = store.set

export function draftBlock(symbol: string, venue: Venue, quote = currentQuote()) {
  if (!quote || quote.symbol !== symbol || quote.venue !== venue) return '이 종목과 거래소의 시세를 보고 있을 때만 보낼 수 있어요.'
  return quote.block
}

/** 확인 창의 주문을 지금 보낼 수 없는 까닭. 서버도 본인이 보는 종목·거래소의 시세만 받는다 */
export function sendBlock(draft: OrderView, quote: OrderQuote | null): string {
  // 취소는 이 기준을 쓰지 않고 서버가 가린다
  if (draft.live.terms.kind === 'CANCEL') return ''
  return draftBlock(draft.terms.symbol, venueOf(draft.live), quote)
}

export const useSendBlock = (draft: OrderView | undefined) => {
  const quote = useSyncExternalStore(store.subscribe, store.get, store.get)
  return draft ? sendBlock(draft, quote) : ''
}
