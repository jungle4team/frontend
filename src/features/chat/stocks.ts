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

/** 뒤에 오는 맨 숫자를 값으로 볼 수 있게 하는 말: 수량("1주만", "전부")과 보던 종목을 가리키는 말("이거") */
const BEFORE_PRICE =
  '(?:[\\d한두세네섯곱덟홉열]\\s*주(?![식문])|전부|전량|모두|절반|(?<![가-힣])(?:다|반만?)(?![가-힣])|이거|이걸|이것|이\\s*종목|이\\s*주식|그거|그걸|요거)'

/**
 * 6자리 숫자를 종목 코드로 볼 자리를 찾는 식. 1,005,930원이나 105560원처럼 값이나 수량 속의 숫자는 코드가 아니다.
 * 주문하는 말에서는 "105560에", "지정가 105560"처럼 값일 수 있는 자리와,
 * "1주만 105560", "이거 105560"처럼 수량이나 가리키는 말 뒤에 오는 수도 코드로 보지 않는다.
 * 다만 0으로 시작하는 수는 값으로 말하지 않으므로 그대로 코드다
 */
function codeIn(code: string, ordering: boolean) {
  const priced = ordering && !code.startsWith('0')
  const before = priced ? `(?<!지정가(?:로|에)?\\s*)(?<!${BEFORE_PRICE}[\\s\\S]*)` : ''
  const after = priced ? '|\\s*(?:에(?!서)|으로|로)' : ''
  return new RegExp(`${before}(?<![\\d,.])${code}(?![,.]?\\d|\\s*(?:원|만|천|백)|주(?![식문])${after})`)
}

/**
 * 말(원문)에서 그 종목(또는 회사 묶음 이름)을 부른 말을 빼고 빈칸을 남긴다. 띄어 말해도 찾는다.
 * 종목 코드는 codeIn이 코드로 보는 자리만 뺀다
 */
export function withoutStock(said: string, symbol: string): string {
  const stock = STOCKS.find((item) => item.symbol === symbol)
  const words = stock ? [stock.name, stock.symbol, ...(ALIASES[symbol] ?? [])] : [symbol]
  return words
    .map(flat)
    .sort((a, b) => b.length - a.length)
    .reduce((left, word) => {
      const found = /^\d+$/.test(word) ? codeIn(word, true) : new RegExp([...word].map(escaped).join('\\s*'), 'i')
      return left.replace(found, ' ')
    }, said)
}

export const nameOf = (symbol: string) => STOCKS.find((stock) => stock.symbol === symbol)?.name ?? symbol

/** ordering은 주문하는 말일 때. 값으로 말한 숫자를 종목 코드로 고르지 않게 더 좁게 본다 */
export function findStocks(text: string, ordering = false): { symbols: string[]; choices: string[]; family?: string } {
  const said = flat(text)
  const hits = STOCKS.flatMap((stock) => {
    const named = [stock.name, ...(ALIASES[stock.symbol] ?? [])].flatMap((word) => {
      const key = flat(word)
      const at = said.indexOf(key)
      return at < 0 ? [] : [{ symbol: stock.symbol, at, end: at + key.length }]
    })
    // 코드는 띄어쓰기를 없애기 전의 말에서 찾는다. "005930 1주"가 붙으면 코드인지 알 수 없다
    const code = codeIn(stock.symbol, ordering).exec(text)
    if (!code) return named
    const at = flat(text.slice(0, code.index)).length
    return [...named, { symbol: stock.symbol, at, end: at + stock.symbol.length }]
  })
  // '에코프로비엠' 안의 '에코프로'처럼 겹치면 긴 이름을 고른다
  const picked: typeof hits = []
  for (const hit of hits.sort((a, b) => b.end - b.at - (a.end - a.at)))
    if (picked.every((other) => hit.end <= other.at || hit.at >= other.end)) picked.push(hit)
  const symbols = [...new Set(picked.sort((a, b) => a.at - b.at).map((hit) => hit.symbol))]
  const family = symbols.length ? undefined : FAMILIES.find(([word]) => said.includes(word))
  return { symbols, choices: family?.[1] ?? [], family: family?.[0] }
}
