import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { MarketFeed, type Io, type SocketLike } from './feed'
import { selectState } from './state'
import type { Venue } from './types'

const browser: Io = {
  open: () => {
    const url = new URL('/ws/market', window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    return new WebSocket(url) as unknown as SocketLike
  },
  frame: (run) => requestAnimationFrame(run),
  later: (run, ms) => setTimeout(run, ms),
  cancel: (timer) => clearTimeout(timer as number),
}

/** 차트 하나의 시세. 화면이 사라지면 소켓을 닫는다 */
export function useMarket(symbol: string, venue: Venue) {
  const [feed] = useState(() => new MarketFeed({ symbol, venue }, browser))
  useEffect(() => {
    feed.start()
    return () => feed.stop()
  }, [feed])
  useEffect(() => feed.select({ symbol, venue }), [feed, symbol, venue])

  const shown = useSyncExternalStore(feed.subscribe, feed.snapshot)
  // 선택을 바꾼 직후 한 번은 이전 것이 남아 있다. 섞이지 않게 비워서 내보낸다
  const state = useMemo(
    () => (shown.want.symbol === symbol && shown.want.venue === venue ? shown : selectState(shown, { symbol, venue })),
    [shown, symbol, venue],
  )
  const loadOlder = useCallback(() => feed.loadOlder(), [feed])
  return {
    state,
    loadOlder,
    /** 재생 시세와 재연결 중인 이전 구독은 실시간 시세로 취급하지 않는다. */
    live: state.source === 'LIVE' && state.link === 'open' && state.subscribed,
    reconnect: () => feed.reconnect(),
    resubscribe: () => feed.resubscribe(),
    retryHistory: () => feed.retryHistory(),
  }
}

export type Market = ReturnType<typeof useMarket>
