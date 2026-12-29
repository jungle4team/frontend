// 관심 종목 블록이 보여 줄 줄을 고른다
import { filterRows, sortRows, type Row, type SortKey } from '../screener/rank'

export const WATCH_TABS = [
  { value: 'watch', label: '관심' },
  { value: 'held', label: '보유' },
  { value: 'recent', label: '최근' },
  { value: 'rank', label: '순위' },
] as const
export type WatchTab = (typeof WATCH_TABS)[number]['value']

export const RANKS = [
  { value: 'up', label: '오름', key: 'changePct', descending: true },
  { value: 'down', label: '내림', key: 'changePct', descending: false },
  { value: 'value', label: '대금', key: 'valueEok', descending: true },
  { value: 'volume', label: '거래량', key: 'volume', descending: true },
] as const satisfies readonly { value: string; label: string; key: SortKey; descending: boolean }[]
export type Rank = (typeof RANKS)[number]['value']

const RANK_SIZE = 20

type Lists = { watched: string[]; held: string[]; recent: string[] }

/** 찾는 글이 있으면 고른 목록 대신 모든 종목에서 찾는다. 예시 값에 없는 보유 종목은 따로 붙인다 */
export function pickRows(rows: Row[], { tab, rank, query, watched, held, recent }: Lists & { tab: WatchTab; rank: Rank; query: string }): { symbol: string; row?: Row }[] {
  const found = (list: Row[]) => list.map((row) => ({ symbol: row.symbol, row }))
  if (query.trim()) return found(filterRows(rows, { query }))
  if (tab === 'rank') {
    const { key, descending } = RANKS.find((each) => each.value === rank)!
    return found(sortRows(rows, key, descending).slice(0, RANK_SIZE))
  }
  const bySymbol = new Map(rows.map((row) => [row.symbol, row]))
  const symbols = tab === 'watch' ? watched : tab === 'held' ? held : recent
  return symbols.map((symbol) => ({ symbol, row: bySymbol.get(symbol) }))
}
