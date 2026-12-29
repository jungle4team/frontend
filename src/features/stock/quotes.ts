// 관심 종목의 현재가를 서버에서 받는다(backend docs/market-rest.md). 로그인하고 실계좌를 연결한 사람만 받을 수 있다
import { useEffect, useState } from 'react'
import { readApiResponse } from '../../shared/api/response'
import { tickSize } from '../../shared/format'

type Venue = 'KRX' | 'NXT' | 'INTEGRATED'

export type Quote = { price: number; prevClose: number }

export type QuoteResult =
  | { kind: 'real'; quote: Quote }
  /** 로그인·동의·계좌 연결 전이거나 값이 없는 종목(404). denied는 다른 종목도 똑같이 막히는 때 */
  | { kind: 'none'; denied: boolean }
  | { kind: 'failed' }

export type Quotes =
  /** 이 사람에게는 줄 수 없다. 예시 값을 보인다 */
  | { kind: 'sample' }
  /** 줄 수 있다. 없는 종목은 아직 못 받았거나 실패한 것이라 예시로 채우지 않는다 */
  | { kind: 'live'; bySymbol: Record<string, Quote> }

export async function fetchQuote(symbol: string, venue: Venue): Promise<QuoteResult> {
  try {
    const response = await fetch(`/api/stocks/${symbol}/quotes?venue=${venue}`, { signal: AbortSignal.timeout(20_000) })
    const result = await readApiResponse<{ price: number; changePercent: number | null }>(response)
    if (!result.ok) {
      const { status } = result.error
      if (status === 401 || status === 403) return { kind: 'none', denied: true }
      return status === 404 ? { kind: 'none', denied: false } : { kind: 'failed' }
    }
    const { price, changePercent } = result.data ?? {}
    // 전일 종가는 오지 않아서 등락률로 거꾸로 센다
    if (typeof price !== 'number' || !(price > 0) || typeof changePercent !== 'number' || !(changePercent > -100)) return { kind: 'failed' }
    const raw = price / (1 + changePercent / 100)
    return { kind: 'real', quote: { price, prevClose: Math.round(raw / tickSize(raw)) * tickSize(raw) } }
  } catch {
    return { kind: 'failed' }
  }
}

/** 화면을 오갈 때마다 다시 부르지 않게 잠깐 들고 있는다 */
const KEEP = 25_000
const EVERY = 30_000
const held = new Map<string, { at: number; quote: Quote }>()

/** 한투 호출 제한에 걸리지 않게 하나씩 부른다. 하나도 못 받고 값이 없다는 답만 있으면 예시로 돌린다 */
export async function loadQuotes(owner: number, symbols: string[], venue: Venue): Promise<Quotes> {
  const bySymbol: Record<string, Quote> = {}
  let none = false
  for (const symbol of symbols) {
    const key = `${owner}:${symbol}:${venue}`
    const kept = held.get(key)
    if (kept && Date.now() - kept.at < KEEP) {
      bySymbol[symbol] = kept.quote
      continue
    }
    const result = await fetchQuote(symbol, venue)
    if (result.kind === 'real') {
      held.set(key, { at: Date.now(), quote: result.quote })
      bySymbol[symbol] = result.quote
    }
    if (result.kind === 'none') {
      if (result.denied) return { kind: 'sample' }
      none = true
    }
  }
  return none && !Object.keys(bySymbol).length ? { kind: 'sample' } : { kind: 'live', bySymbol }
}

const SAMPLE: Quotes = { kind: 'sample' }
const LOADING: Quotes = { kind: 'live', bySymbol: {} }

/** userId가 없으면 부르지 않는다. 보고 있는 동안 30초마다 다시 받는다 */
export function useQuotes(userId: number | undefined, symbols: string[], venue: Venue): Quotes {
  const key = userId === undefined || !symbols.length ? null : `${userId}|${venue}|${symbols.join(',')}`
  const [got, setGot] = useState<{ key: string; quotes: Quotes }>()

  useEffect(() => {
    if (!key) return
    const [owner, at, list] = key.split('|')
    let gone = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const run = async () => {
      if (!document.hidden) {
        const quotes = await loadQuotes(Number(owner), list.split(','), at as Venue)
        if (gone) return
        setGot({ key, quotes })
        // 줄 수 없는 사람이면 되풀이해 묻지 않는다
        if (quotes.kind === 'sample') return
      }
      timer = setTimeout(run, EVERY)
    }
    void run()
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [key])

  if (!key) return SAMPLE
  return got?.key === key ? got.quotes : LOADING
}
