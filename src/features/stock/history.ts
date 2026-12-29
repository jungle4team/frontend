// 일·주·월봉을 서버에서 받는다(backend docs/market-rest.md). 로그인하고 실계좌를 연결한 사람만 받을 수 있다
import { useEffect, useState } from 'react'
import { readApiResponse } from '../../shared/api/response'
import { aggregate } from '../chart/frames'
import type { Bar } from '../chart/types'

export type HistoryFrame = 'day' | 'week' | 'month'
type Venue = 'KRX' | 'NXT' | 'INTEGRATED'

/** 서버의 한 봉. 거래일은 2026-12-24 꼴 */
type Candle = { tradingDay: string; open: number; high: number; low: number; close: number; volume: number }

export type History =
  /** 이 사람에게는 줄 수 없다(로그인·계좌 연결 전, 그런 기능이 없는 서버). 예시 값을 보인다 */
  | { kind: 'sample' }
  | { kind: 'loading' }
  /** 줄 수 있는데 이번에 못 받았다. 예시 값으로 채우지 않는다 */
  | { kind: 'failed' }
  | { kind: 'real'; bars: Bar[] }

export type Result = Exclude<History, { kind: 'loading' }>

// 일봉은 1년, 주·월봉은 5년. 월봉은 일봉을 묶는다(서버에 월봉이 없고, 주봉을 묶으면 달 경계가 섞인다)
const WANT: Record<HistoryFrame, { period: 'DAILY' | 'WEEKLY'; years: number }> = {
  day: { period: 'DAILY', years: 1 },
  week: { period: 'WEEKLY', years: 5 },
  month: { period: 'DAILY', years: 5 },
}

const koreaDay = (now: number) => new Date(now + 9 * 3_600_000).toISOString().slice(0, 10)

export function historyPath(symbol: string, venue: Venue, frame: HistoryFrame, now: number) {
  const { period, years } = WANT[frame]
  const to = koreaDay(now)
  const [year, month, day] = to.split('-').map(Number)
  // 2월 29일에서 빼면 3월 1일이 된다. 서버가 받는 기간을 넘지 않는 쪽이다
  const from = new Date(Date.UTC(year - years, month - 1, day)).toISOString().slice(0, 10)
  const params = new URLSearchParams({ venue, period, basis: 'ADJUSTED', from, to })
  return `/api/stocks/${symbol}/candles?${params}`
}

const isCandle = (value: Candle) =>
  typeof value?.tradingDay === 'string' && [value.open, value.high, value.low, value.close, value.volume].every(Number.isFinite)

export async function fetchHistory(symbol: string, venue: Venue, frame: HistoryFrame, now = Date.now()): Promise<Result> {
  try {
    // 월봉은 서버가 한투를 여러 번 불러 오래 걸릴 수 있다
    const result = await readApiResponse<{ candles: Candle[] }>(await fetch(historyPath(symbol, venue, frame, now), { signal: AbortSignal.timeout(60_000) }))
    if (!result.ok) return { kind: [401, 403, 404].includes(result.error.status) ? 'sample' : 'failed' }
    const candles = result.data?.candles
    if (!Array.isArray(candles) || !candles.every(isCandle)) return { kind: 'failed' }
    const bars = candles.map(({ tradingDay, open, high, low, close, volume }) => ({ time: Date.parse(tradingDay + 'T00:00:00Z'), open, high, low, close, volume }))
    return { kind: 'real', bars: aggregate(bars, frame) }
  } catch {
    return { kind: 'failed' }
  }
}

/** 화면을 오갈 때마다 다시 부르지 않게 잠깐 들고 있는다 */
const KEEP = 60_000
const held = new Map<string, { at: number; result: Result }>()
const SAMPLE: History = { kind: 'sample' }
const LOADING: History = { kind: 'loading' }

/** userId가 없거나 frame이 null이면 부르지 않는다 */
export function useHistory(userId: number | undefined, symbol: string, venue: Venue, frame: HistoryFrame | null) {
  const key = userId === undefined || !frame ? null : `${userId}:${symbol}:${venue}:${frame}`
  const [got, setGot] = useState<{ key: string; result: Result }>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!key || !frame) return
    const kept = held.get(key)
    const fresh = kept && Date.now() - kept.at < KEEP ? kept.result : undefined
    let gone = false
    void (fresh ? Promise.resolve(fresh) : fetchHistory(symbol, venue, frame)).then((result) => {
      // 실패는 들고 있지 않는다. 다음에 열면 다시 부른다. 들고 있던 것을 쓸 때는 받은 시각을 늘리지 않는다
      if (!fresh && result.kind !== 'failed') held.set(key, { at: Date.now(), result })
      if (!gone) setGot({ key, result })
    })
    return () => {
      gone = true
    }
  }, [key, symbol, venue, frame, attempt])

  const history: History = !key ? SAMPLE : got?.key === key ? got.result : LOADING
  return {
    history,
    retry: () => {
      setGot(undefined)
      setAttempt((n) => n + 1)
    },
  }
}
