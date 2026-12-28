import { useEffect, useMemo, useRef, useState } from 'react'
import { holdingsOf, useAccount } from '../features/account/live'
import { EventList } from '../features/briefing/EventList'
import { rankIssues, type Lookup } from '../features/briefing/feed'
import { IssueCards } from '../features/briefing/Issues'
import { EVENTS, FLOWS, INDEXES, ISSUES, LAST_DAY, NEWS, SECTOR_NOTE } from '../features/briefing/mock'
import { NewsFeed } from '../features/briefing/NewsFeed'
import { ClosingSummary, IndexGrid, InvestorFlows } from '../features/briefing/Signal'
import { quote, STOCKS } from '../features/stock/mock'
import { useList, watchList } from '../features/stock/watch'
import { Segmented } from '../shared/ui/Segmented'
import './BriefingPage.css'
import { goPage } from './routes'
import { rememberStockView } from './stockView'

const PARTS = [
  { value: 'signal', label: '종합 시그널' },
  { value: 'news', label: '뉴스·공시' },
  { value: 'events', label: '주요 일정' },
] as const

type Part = (typeof PARTS)[number]['value']

const lookup: Lookup = (symbol) => STOCKS.find((stock) => stock.symbol === symbol)
const rateOf = (symbol: string) => {
  const { price, prevClose } = quote(symbol)
  return (price / prevClose - 1) * 100
}

// 위의 세 칸: 누르면 그 자리로 넘기고, 굴리면 지금 있는 자리를 표시한다
function useJump() {
  const root = useRef<HTMLDivElement>(null)
  const pinned = useRef(false)
  const [part, setPart] = useState<Part>('signal')

  useEffect(() => {
    const page = root.current!
    const scroller = page.closest<HTMLElement>('.page')!
    const bar = page.querySelector<HTMLElement>('.br-jump')!
    const spy = () => {
      if (pinned.current) return
      const line = bar.getBoundingClientRect().bottom + scroller.clientHeight * 0.3
      let now: Part = 'signal'
      for (const { value } of PARTS) if (page.querySelector(`#br-${value}`)!.getBoundingClientRect().top <= line) now = value
      // 맨 아래에서는 마지막 칸
      if (scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) now = 'events'
      setPart(now)
    }
    // 손으로 다시 움직이기 전까지는 누른 칸을 그대로 둔다. 짧은 마지막 칸은 맨 위까지 올라오지 않는다
    const release = (event: Event) => {
      if (!bar.contains(event.target as Node)) pinned.current = false
    }
    const gestures = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    scroller.addEventListener('scroll', spy, { passive: true })
    gestures.forEach((type) => document.addEventListener(type, release, { capture: true, passive: true }))
    return () => {
      scroller.removeEventListener('scroll', spy)
      gestures.forEach((type) => document.removeEventListener(type, release, { capture: true }))
    }
  }, [])

  const jump = (next: Part) => {
    pinned.current = true
    setPart(next)
    // 단추 묶음이 고른 칸을 보이게 한 뒤에 넘긴다. 같이 하면 부드러운 넘김이 끊긴다
    requestAnimationFrame(() => {
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      if (next === 'signal') root.current?.closest('.page')?.scrollTo({ top: 0, behavior })
      else root.current?.querySelector(`#br-${next}`)?.scrollIntoView({ behavior, block: 'start' })
    })
  }

  return { root, part, jump }
}

export function BriefingPage() {
  const holdings = holdingsOf(useAccount())
  const held = useMemo(() => holdings.map((holding) => holding.symbol), [holdings])
  const watched = useList(watchList)
  const issues = useMemo(() => {
    const weights = new Map(holdings.map((holding) => [holding.symbol, holding.weightPct ?? 0]))
    return rankIssues(ISSUES, NEWS, (symbol) => weights.get(symbol) ?? 0)
  }, [holdings])
  // 소식이 있는 업종만 고를 수 있게
  const sectors = useMemo(() => [...new Set(STOCKS.filter((stock) => NEWS.some((item) => item.symbols.includes(stock.symbol))).map((stock) => stock.sector))], [])
  const { root, part, jump } = useJump()

  const open = (symbol: string) => {
    rememberStockView({ symbol })
    goPage('stock')
  }

  return (
    <div ref={root} className="br-page">
      <h1 className="sr-only">브리핑</h1>
      <div className="br-jump">
        <Segmented label="브리핑 안에서 옮기기" options={PARTS} value={part} onChange={jump} />
      </div>
      <div id="br-signal" className="br-section">
        <IndexGrid indexes={INDEXES} lastDay={LAST_DAY} />
        <div className="br-two">
          <InvestorFlows spans={FLOWS} lastDay={LAST_DAY} />
          <ClosingSummary indexes={INDEXES} kospi={FLOWS[0].kospi} sectorNote={SECTOR_NOTE} lastDay={LAST_DAY} />
        </div>
        <IssueCards issues={issues} lookup={lookup} rateOf={rateOf} onOpenStock={open} />
      </div>
      <div id="br-news" className="br-section">
        <NewsFeed news={NEWS} lookup={lookup} sectors={sectors} held={held} watched={watched} lastDay={LAST_DAY} onOpenStock={open} />
      </div>
      <div id="br-events" className="br-section">
        <EventList events={EVENTS} held={held} watched={watched} onOpenStock={open} />
      </div>
    </div>
  )
}
