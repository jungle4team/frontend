// 종목의 현재가를 서버에서 받는다(backend docs/market-rest.md). 로그인한 사람만 받을 수 있고 계좌는 없어도 된다
import { useEffect, useState } from 'react'
import { readApiResponse } from '../../shared/api/response'
import { tickSize } from '../../shared/format'

type Venue = 'KRX' | 'NXT' | 'INTEGRATED'

export type Quote = {
  price: number
  prevClose: number
  volume?: number
  marketCap?: number
  /** 52주 최고·최저가 */
  high52?: number
  low52?: number
  /** 거래 일시정지·관리종목·투자경고처럼 알려야 하는 것. 없으면 비운다 */
  flags?: string[]
}

type Price = {
  price: number
  changePercent: number | null
  volume?: number | null
  marketCapKrw?: number | null
  week52High?: number | null
  week52Low?: number | null
  temporarilyHalted?: boolean | null
  managed?: boolean | null
  marketWarning?: 'NONE' | 'CAUTION' | 'WARNING' | 'RISK' | 'UNKNOWN' | null
}

// 모르는 값(null)은 적지 않는다. 표시가 없다고 정상이라는 뜻은 아니다
const WARNINGS = { CAUTION: '투자주의', WARNING: '투자경고', RISK: '투자위험', UNKNOWN: '시장경고 확인 필요' }

function flagsOf({ temporarilyHalted, managed, marketWarning }: Price) {
  const warning = marketWarning && marketWarning !== 'NONE' ? WARNINGS[marketWarning] : undefined
  return [temporarilyHalted === true && '거래 일시정지', managed === true && '관리종목', warning].filter((flag) => typeof flag === 'string')
}

const positive = (value: number | null | undefined) => (typeof value === 'number' && value > 0 ? value : undefined)

export type QuoteResult =
  | { kind: 'real'; quote: Quote }
  /** 로그인·동의 전이거나 값이 없는 종목(404). denied는 다른 종목도 똑같이 막히는 때 */
  | { kind: 'none'; denied: boolean }
  | { kind: 'failed' }

/** bySymbol에 없는 종목은 아직 못 받았거나 값이 없는 것이다. 다른 값으로 채우지 않는다 */
export type Quotes = { denied: boolean; bySymbol: Record<string, Quote> }

export async function fetchQuote(symbol: string, venue: Venue): Promise<QuoteResult> {
  try {
    const response = await fetch(`/api/stocks/${symbol}/quotes?venue=${venue}`, { signal: AbortSignal.timeout(20_000) })
    const result = await readApiResponse<Price>(response)
    if (!result.ok) {
      const { status } = result.error
      if (status === 401 || status === 403) return { kind: 'none', denied: true }
      return status === 404 ? { kind: 'none', denied: false } : { kind: 'failed' }
    }
    const data = result.data
    const { price, changePercent } = data ?? {}
    // 전일 종가는 오지 않아서 등락률로 거꾸로 센다
    if (!data || typeof price !== 'number' || !(price > 0) || typeof changePercent !== 'number' || !(changePercent > -100)) return { kind: 'failed' }
    const raw = price / (1 + changePercent / 100)
    const more = { volume: positive(data.volume), marketCap: positive(data.marketCapKrw), high52: positive(data.week52High), low52: positive(data.week52Low) }
    const known = Object.fromEntries(Object.entries(more).filter(([, value]) => value !== undefined))
    const flags = flagsOf(data)
    return { kind: 'real', quote: { price, prevClose: Math.round(raw / tickSize(raw)) * tickSize(raw), ...known, ...(flags.length > 0 && { flags }) } }
  } catch {
    return { kind: 'failed' }
  }
}

/** 화면을 오갈 때마다 다시 부르지 않게 잠깐 들고 있는다 */
const KEEP = 25_000
const EVERY = 30_000
const held = new Map<string, { at: number; quote: Quote }>()

/** 마지막으로 받은 KRX 현재가. 대화창이 새로 묻지 않고 답할 때 쓴다 */
export const knownQuote = (owner: number, symbol: string) => held.get(`${owner}:${symbol}:KRX`)

/** 한투 호출 제한에 걸리지 않게 하나씩 부른다. 하나를 받을 때마다 알린다 */
export async function loadQuotes(owner: number, symbols: string[], venue: Venue, onQuote?: (symbol: string, quote: Quote) => void): Promise<Quotes> {
  const bySymbol: Record<string, Quote> = {}
  for (const symbol of symbols) {
    const key = `${owner}:${symbol}:${venue}`
    const kept = held.get(key)
    if (kept && Date.now() - kept.at < KEEP) {
      bySymbol[symbol] = kept.quote
      continue
    }
    const result = await fetchQuote(symbol, venue)
    if (result.kind === 'none' && result.denied) return { denied: true, bySymbol }
    if (result.kind !== 'real') continue
    held.set(key, { at: Date.now(), quote: result.quote })
    bySymbol[symbol] = result.quote
    onQuote?.(symbol, result.quote)
  }
  return { denied: false, bySymbol }
}

const NONE: Quotes = { denied: false, bySymbol: {} }

/** userId가 없으면 부르지 않는다. 보고 있는 동안 30초마다 다시 받는다 */
export function useQuotes(userId: number | undefined, symbols: string[], venue: Venue): Quotes {
  const key = userId === undefined || !symbols.length ? null : `${userId}|${venue}|${symbols.join(',')}`
  const [got, setGot] = useState<{ key: string; quotes: Quotes }>()

  useEffect(() => {
    if (!key) return
    const [owner, at, list] = key.split('|')
    const scope = `${owner}|${at}|`
    let gone = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const run = async () => {
      if (!document.hidden) {
        const { denied, bySymbol } = await loadQuotes(Number(owner), list.split(','), at as Venue, (symbol, quote) => {
          if (!gone) setGot((last) => ({ key, quotes: { denied: false, bySymbol: { ...(last?.key.startsWith(scope) && last.quotes.bySymbol), [symbol]: quote } } }))
        })
        if (gone) return
        // 이번에 못 받은 종목은 앞서 받은 값을 둔다
        setGot((last) => ({ key, quotes: { denied, bySymbol: { ...(last?.key.startsWith(scope) && last.quotes.bySymbol), ...bySymbol } } }))
        // 줄 수 없는 사람이면 되풀이해 묻지 않는다
        if (denied) return
      }
      timer = setTimeout(run, EVERY)
    }
    void run()
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [key])

  // 종목 목록만 바뀌었을 때는 받아 둔 값을 둔다. 사람이나 시장이 바뀌면 비운다
  return key && got?.key.startsWith(`${userId}|${venue}|`) ? got.quotes : NONE
}
