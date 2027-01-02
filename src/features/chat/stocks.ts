// 말에서 종목 찾기. 백엔드 종목 목록에서 찾고, 줄여 부르는 이름도 알아듣는다. 한 종목으로 좁혀지지 않으면 후보를 돌려준다
import { allStocks, listed } from '../stock/catalog'

/** 사람이 줄여 부르는 이름. 목록에 있는 종목에만 붙는다 */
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
  '010140': ['삼성중공', '삼중'],
  '034020': ['두산에너빌', '두빌'],
  '096770': ['sk이노'],
}

/** 회사 묶음 이름만 말했을 때 물어볼 후보. 목록에 있는 것만 묻는다 */
const FAMILIES: [word: string, symbols: string[]][] = [
  ['삼성', ['005930', '207940', '010140']],
  ['sk', ['000660', '017670', '096770']],
  ['현대', ['005380', '064350', '329180']],
]

const flat = (text: string) => text.toLowerCase().replace(/\s+/g, '')

export { stockName as nameOf } from '../stock/catalog'

/** 모델이 보낸 단일 종목명은 부분 일치로 추측하지 않는다. */
export function exactSymbol(name: string) {
  const key = flat(name).replace(/^에스케이하이닉스$/, 'sk하이닉스')
  return allStocks().find((stock) => wordsOf(stock).some((alias) => flat(alias) === key))?.symbol
}

const wordsOf = ({ symbol, name }: { symbol: string; name: string }) => [name, symbol, ...(ALIASES[symbol] ?? [])]

/** 흔한 말과 이름이 같아서, 말에 섞여 있어도 종목으로 보지 않는 것 */
const COMMON = new Set(['대상', '미래', '선진', '진도', '한국', '대한', '세기', '동방', '화신', '국보', '보해', '하이'])

/** 전체 목록에서는 짧은 이름이 다른 말에 걸리기 쉽다. 두 글자 이름은 낱말로 따로 있을 때만, ETF는 다섯 글자부터 본다 */
function mayContain(text: string, stock: { name: string; stockType: string }) {
  const name = flat(stock.name)
  if (stock.stockType === 'ETF') return name.length > 4
  if (name.length > 2) return true
  return name.length === 2 && !COMMON.has(name) && new RegExp(`(^|\\s)${name.replace(/[^0-9a-z가-힣]/g, '\\$&')}(은|는|이|가|을|를|도|의|랑|와|과)?(\\s|[?.!]|$)`, 'i').test(text)
}

export function findStocks(text: string): { symbols: string[]; choices: string[]; family?: string } {
  const said = flat(text)
  const hits = allStocks().flatMap((stock) =>
    wordsOf(stock).flatMap((word) => {
      const key = flat(word)
      if (word === stock.name && !mayContain(text, stock)) return []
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
  const choices = family?.[1].filter((symbol) => listed(symbol)) ?? []
  return { symbols, choices, family: choices.length ? family![0] : undefined }
}
