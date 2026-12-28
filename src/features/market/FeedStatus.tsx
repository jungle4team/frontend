import type { BookState, Freshness } from './types'
import type { Market } from './useMarket'
import './market.css'

const TRADE: Record<Freshness, string> = { FRESH: '체결 정상', STALE: '체결 지연', RECOVERING: '체결 복구 중', UNAVAILABLE: '체결 대기' }
const BOOK: Record<BookState, string> = {
  READY: '호가 정상',
  WAITING: '호가 대기',
  STALE: '호가 지연',
  NO_CAPACITY: '호가 자리 없음',
  REJECTED: '호가 거절됨',
  TIMED_OUT: '호가 응답 없음',
}

/** 연결과 체결·호가 상태를 따로 적는다 */
export function FeedStatus({ market }: { market: Market }) {
  const { state } = market
  const button = (label: string, run: () => void) => (
    <button type="button" onClick={run}>
      {label}
    </button>
  )

  if (state.link === 'off') {
    return (
      <p className="feed-status" data-tone="warn" role="status">
        실시간 시세에 연결하지 못했어요 {button('다시 연결', market.reconnect)}
      </p>
    )
  }
  if (state.link === 'lost') {
    return (
      <p className="feed-status" data-tone="warn" role="status">
        연결이 끊겼어요 {button('다시 연결', market.reconnect)}
      </p>
    )
  }
  if (state.unavailable) {
    return (
      <p className="feed-status" data-tone="warn" role="status">
        이 종목·시장은 시세를 받을 수 없어요 {button('다시 받기', market.resubscribe)}
      </p>
    )
  }
  if (!state.subscribed) {
    return (
      <p className="feed-status sub" role="status">
        불러오는 중이에요
      </p>
    )
  }
  return (
    <p className="feed-status" role="status">
      <span data-tone={state.trade === 'FRESH' ? undefined : 'warn'}>{TRADE[state.trade]}</span>
      <span data-tone={state.bookState === 'READY' ? undefined : 'warn'}>{BOOK[state.bookState]}</span>
      {state.gap && <span data-tone="warn">체결 일부가 빠졌어요</span>}
      {state.historyFailed && <span data-tone="warn">지난 분봉을 못 불러왔어요 {button('다시', market.retryHistory)}</span>}
    </p>
  )
}
