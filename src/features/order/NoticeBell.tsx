// 실전 체결·거부 알림함. 실전 주문을 쓰는 계좌에만 보인다
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useMarket } from '../market/useMarket'
import { STOCKS } from '../stock/mock'
import { tradingDay } from './live'
import { loadOlder, markRead, noticeText, useNotices, waitingSymbols, watchNotices, type Notice } from './notices'
import { cancelReview, reviewState } from './review'
import { useOrderTarget } from './target'
import { useOrders } from './tracked'
import type { OrderVenue } from './types'
import './NoticeBell.css'

const stockName = (symbol: string) => STOCKS.find((stock) => stock.symbol === symbol)?.name ?? symbol

const timeText = (at: string) =>
  new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at))

/**
 * 취소는 그 종목의 KRX 시세를 보고 있어야 서버가 받는다(backend docs/krx-live-frontend.md). 종목 창을 닫거나
 * 다른 종목을 봐도 되도록, 기다리는 주문의 종목은 붙여 둔다. 체결 알림은 알림 연결(SSE)만으로 온다
 */
function KeepQuotes({ symbol }: { symbol: string }) {
  useMarket(symbol, 'KRX')
  return null
}

export function NoticeBell({ onOpen }: { onOpen: (symbol: string, venue?: OrderVenue) => void }) {
  const target = useOrderTarget()
  // 확인하는 중이거나 잠깐 확인하지 못해도, 받던 계좌의 알림은 끊지 않는다
  const [accountId, setAccountId] = useState<number>()
  const next = !target || (!target.ready && target.reason === 'UNKNOWN') ? accountId : target.accountId
  if (next !== accountId) setAccountId(next)

  useEffect(() => {
    if (accountId === undefined) return
    const stop = watchNotices(accountId)
    return () => {
      stop()
      // 앞 계좌로 만들던 초안과 확인 창은 남기지 않는다
      if (reviewState().busy === 'draft' || reviewState().review?.draft.live.accountId === accountId) cancelReview()
    }
  }, [accountId])

  const orders = useOrders()
  const { list, more } = useNotices()
  const box = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) box.current.open = false
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  if (accountId === undefined) return null
  const unread = list.filter((notice) => notice.readAt === null)
  const waiting = waitingSymbols(orders, accountId, tradingDay())

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !box.current?.open) return
    event.preventDefault()
    box.current.open = false
    box.current.querySelector('summary')!.focus()
  }

  function open(notice: Notice) {
    if (notice.readAt === null) void markRead(notice.id)
    if (box.current) box.current.open = false
    onOpen(notice.symbol, notice.venue)
  }

  return (
    <>
      {waiting.map((symbol) => (
        <KeepQuotes key={symbol} symbol={symbol} />
      ))}
      <details ref={box} className="notices" onKeyDown={onKeyDown}>
        <summary className="sq" aria-label={unread.length ? `체결 알림, 안 읽은 것 ${unread.length}건` : '체결 알림'} data-unread={unread.length > 0 || undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 10a6 6 0 0 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6Z" />
            <path d="M10 20h4" />
          </svg>
        </summary>
        <div className="notices-menu pop-menu" role="group" aria-label="체결 알림">
          <header>
            <h2>체결 알림</h2>
            {unread.length > 0 && (
              <button type="button" onClick={() => unread.forEach((notice) => void markRead(notice.id))}>
                모두 읽음
              </button>
            )}
          </header>
          {list.length === 0 ? (
            <p className="sub">알림이 없어요.</p>
          ) : (
            <ul>
              {list.map((notice) => (
                <li key={notice.id}>
                  <button type="button" data-unread={notice.readAt === null || undefined} onClick={() => open(notice)}>
                    <strong>
                      {stockName(notice.symbol)}
                      {notice.venue === 'NXT' && ' NXT'}
                    </strong>
                    <span>{noticeText(notice)}</span>
                    <time className="sub" dateTime={notice.createdAt}>
                      {timeText(notice.createdAt)}
                    </time>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {more && (
            <button type="button" className="notices-older" onClick={() => void loadOlder()}>
              이전 알림 더 보기
            </button>
          )}
        </div>
      </details>
    </>
  )
}
