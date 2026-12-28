// 말에서 종목 찾기. 줄여 부르는 이름도 알아듣고, 한 종목으로 좁혀지지 않으면 후보를 돌려준다
import { STOCKS } from '../stock/mock'

const ALIASES: Record<string, string[]> = {
  '005930': ['삼전'],
  '000660': ['하이닉스', '하닉'],
  '373220': ['lg에너지', '엘지에너지', 'lg엔솔', '엔솔'],
  '035420': ['네이버'],
  '005380': ['현대자동차'],
  '105560': ['케이비금융', 'kb'],
  '005490': ['포스코'],
  '207940': ['삼바', '삼성바이오'],
  '055550': ['신한'],
  '017670': ['에스케이텔레콤', '텔레콤'],
  '015760': ['한전'],
  '033780': ['케이티앤지', 'ktng'],
  '012450': ['한화에어로'],
  '064350': ['로템'],
  '329180': ['현대중공업'],
  '034020': ['두산에너빌', '두빌'],
  '096770': ['sk이노'],
}

/** 회사 묶음 이름만 말했을 때 물어볼 후보 */
const FAMILIES: [word: string, symbols: string[]][] = [
  ['삼성', ['005930', '207940']],
  ['sk', ['000660', '017670', '096770']],
  ['현대', ['005380', '064350', '329180']],
]

const flat = (text: string) => text.toLowerCase().replace(/\s+/g, '')

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * 말(원문)에서 그 종목(또는 회사 묶음 이름)을 부른 말을 빼고 빈칸을 남긴다. 띄어 말해도 찾는다.
 * 종목 코드는 따로 서 있을 때만 뺀다. 1,005,930원처럼 값이나 수량 속의 숫자는 건드리지 않는다
 */
export function withoutStock(said: string, symbol: string): string {
  const stock = STOCKS.find((item) => item.symbol === symbol)
  const words = stock ? [stock.name, stock.symbol, ...(ALIASES[symbol] ?? [])] : [symbol]
  return words
    .map(flat)
    .sort((a, b) => b.length - a.length)
    .reduce((left, word) => {
      const found = /^\d+$/.test(word)
        ? new RegExp(`(?<![\\d,.])${word}(?![,.]?\\d|원|만|천|백|주(?![식문]))`)
        : new RegExp([...word].map(escaped).join('\\s*'), 'i')
      return left.replace(found, ' ')
    }, said)
}

export const nameOf = (symbol: string) => STOCKS.find((stock) => stock.symbol === symbol)?.name ?? symbol

export function findStocks(text: string): { symbols: string[]; choices: string[]; family?: string } {
  const said = flat(text)
  const hits = STOCKS.flatMap((stock) =>
    [stock.name, stock.symbol, ...(ALIASES[stock.symbol] ?? [])].flatMap((word) => {
      const key = flat(word)
      const at = said.indexOf(key)
      return at < 0 ? [] : [{ symbol: stock.symbol, at, end: at + key.length }]
    }),
  )
  // '에코프로비엠' 안의 '에코프로'처럼 겹치면 긴 이름을 고른다
  const picked: typeof hits = []
  for (const hit of hits.sort((a, b) => b.end - b.at - (a.end - a.at)))
    if (picked.every((other) => hit.end <= other.at || hit.at >= other.end)) picked.push(hit)
  const symbols = [...new Set(picked.sort((a, b) => a.at - b.at).map((hit) => hit.symbol))]
  const family = symbols.length ? undefined : FAMILIES.find(([word]) => said.includes(word))
  return { symbols, choices: family?.[1] ?? [], family: family?.[0] }
}
