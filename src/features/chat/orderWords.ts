// "삼성전자 1주 7만원에 사줘"에서 주문 칸에 채울 값을 읽는다.
// 아는 말로만 된 문장일 때만 읽는다. 조건, 부정, 금액어치처럼 모르는 말이 하나라도 남으면 채우지 않는다.
// 잘못 채운 값은 그대로 눌릴 수 있어서다
import type { Side } from '../order/types'

export type OrderRequest = {
  side: Side
  /** 0이면 말하지 않은 것. 주문 칸의 수량을 비워 둔다 */
  quantity: number
  price?: number
  market: boolean
}

const COUNTS: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 }

const ENDING = '(?:해줘|해주세요|해줄래|해주라|해달라|해|할래|해줄수있어|하고싶어|하고싶은데|하고싶다|하자|넣어줘|넣어주세요|걸어줘|걸어주세요|부탁해|부탁)?'
const BUY = new RegExp(`^(?:(?:매수(?:주문)?)${ENDING}|사(?:줘|주세요|줄래|줄수있어|줄수있니|줄수있나|주라|고싶어|고싶은데|고싶다|달라|라|자)|살래)요?`)
const SELL = new RegExp(`^(?:(?:매도(?:주문)?)${ENDING}|팔(?:아줘|아주세요|아줄래|아줄수있어|아줄수있니|아줄수있나|아주라|아달라|아라|고싶어|고싶은데|고싶다|자|래|아))요?`)
const WORDS =
  /^(?:(?:주문(?:칸|창|서)에?)?(?:채워줘|채워주세요|담아줘|적어줘)|주문(?:칸|창|서)에?|주문(?:해줘|해주세요|해줄래|해|넣어줘|넣어주세요|걸어줘|걸어주세요|넣어|걸어|부탁해)?|넣어줘|해줘|해주세요|부탁해|부탁)요?/
const POINTING = /^(?:이거|이걸|이것|이종목|이주식|그거|그걸|요거)/
const FILLER = /^(?:지금|바로|좀|그냥|빨리|나는|나|난|내가|주식|으로|을|를|은|는|도|만|씩|의|더|추가로)/

const PRICE_END = '(?:에다가|에다|에|으로|로)'
// 7만2천원, 7만원, 72400원
const WON = new RegExp(`^(지정가(?:로|에)?)?(?:(\\d+)만)?(?:(\\d)천)?(?:(\\d)백)?(\\d+)?(원)?(${PRICE_END})?`)
const QUANTITY = /^(\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)주(?![봉일간차말])/

/** 값으로 볼 수 있으면 읽는다. "7만원"처럼 '에'가 없으면 금액인지 값인지 몰라서 읽지 않는다 */
function readPrice(text: string): { price: number; length: number } | undefined {
  const [all, fixed, man, chun, baek, rest, won, end] = WON.exec(text)!
  const unit = man || chun || baek || won
  if (!man && !chun && !baek && !rest) return
  const price = Number(man ?? 0) * 10_000 + Number(chun ?? 0) * 1_000 + Number(baek ?? 0) * 100 + Number(rest ?? 0)
  if (!price) return
  if (fixed) return { price, length: all.length }
  if (end && (unit || price >= 100)) return { price, length: all.length }
}

const because = (text: string) => {
  if (/\||\d[-–]\d/.test(text)) return '수량과 값은 범위 말고 하나로 말해 주세요.'
  if (/면|이하|이상|때/.test(text)) return '조건을 건 주문은 아직 없어요.'
  if (/내일|모레|예약|나중|아침|장(열|시작|마감)/.test(text)) return '예약 주문은 아직 없어요.'
  if (/어치/.test(text)) return '금액으로는 채우지 못해요. 몇 주인지 말해 주세요.'
  return '다 알아듣지 못했어요. "삼성전자 1주 7만원에 사줘"처럼 말해 주세요.'
}

/**
 * 말에서 띄어쓰기와 문장 부호를 없앤 꼴. 1.5의 점은 남겨야 15로 읽지 않는다.
 * "1~2주", "1,2주", "100000 5원"처럼 붙이면 다른 수가 되는 자리에는 |를 남겨 읽지 못하게 한다.
 * 쉼표는 72,400 같은 천 단위만 지운다. 종목 코드는 이 함수에 오기 전에 빼 둔다(withoutStock)
 */
export const squeeze = (text: string) =>
  text
    .toLowerCase()
    .replace(/(?<=\d),(?=\d{3}(?!\d))/g, '')
    .replace(/(?<=[\d만천백원주한두세네])\s*[~～∼〜]+\s*(?=[\d한두세네다여일아열])/g, '|')
    .replace(/(?<=\d)(?!\.\d)[\s,.!?…]+(?=\d)/g, '|')
    .replace(/[\s,!?~…]+/g, '')
    .replace(/(?<!\d)\.|\.(?!\d)/g, '')

// 화면만 바꾸는 말에 쓰는 낱말. 겹치는 것은 긴 것을 앞에 둔다
const SCREEN_WORD =
  /^(?:상세|화면|차트|창|관심|종목|주가|주봉|일봉|날봉|월봉|일목균형표|일목|일선|\d+일선|구름대|시세|지표|보조|이동평균선|이동평균|이평선|이평|macd|맥디|rsi|알에스아이|볼린저밴드|볼린저|볼밴|스토캐스틱|거래량|매물대|obv|엔벨로프|파라볼릭|sar|adx|dmi|cci|atr|다크|어두운|어둡게|라이트|밝은|밝게|흰|검은|모드|테마|(?:보여|열어|띄워|바꿔|켜|꺼|넣어|빼|지워|없애|숨겨|해제|닫아|추가해|해|알려|이동해|옮겨)(?:줘|주세요|줄래|주라)?|이거|이걸|이것|이종목|이주식|그거|그걸|요거|으로|로|에서|에|을|를|은|는|도|만|의|이랑|이|가|랑|하고|과|와|좀|더|모두|전부|다)/

/** 값, 조건, 모르는 말 없이 화면만 바꾸는 말인지. rest는 종목 이름을 뺀 말을 squeeze한 것 */
export function screenOnly(rest: string) {
  let left = rest
  while (left) {
    const word = SCREEN_WORD.exec(left)
    if (!word) return false
    left = left.slice(word[0].length)
  }
  return true
}

/** rest는 종목 이름을 뺀 말을 squeeze한 것 */
export function parseOrder(rest: string): OrderRequest | { problem: string } {
  let left = rest
  let side: Side | undefined
  let quantity: number | undefined
  let price: number | undefined
  let market = false
  let current = false
  const fail = { problem: because(rest) }

  while (left) {
    const priced = readPrice(left)
    if (priced) {
      if (price !== undefined) return fail
      price = priced.price
      left = left.slice(priced.length)
      continue
    }
    const count = QUANTITY.exec(left)
    const all = /^(?:전부|전량|모두|절반|반|다(?!섯))/.exec(left)
    if (count || all) {
      if (quantity !== undefined) return fail
      quantity = count ? (COUNTS[count[1]] ?? Number(count[1])) : 0
      if (count && !quantity) return fail
      left = left.slice((count ?? all)![0].length)
      continue
    }
    const atMarket = /^시장가(?:로|에)?/.exec(left)
    if (atMarket) {
      market = true
      left = left.slice(atMarket[0].length)
      continue
    }
    const now = /^(?:현재가|지금가격|지금값)(?:로|에)?/.exec(left)
    if (now) {
      current = true
      left = left.slice(now[0].length)
      continue
    }
    const buy = BUY.exec(left)
    const sell = SELL.exec(left)
    if (buy || sell) {
      const next: Side = buy ? 'BUY' : 'SELL'
      if (side && side !== next) return fail
      side = next
      left = left.slice((buy ?? sell)![0].length)
      continue
    }
    const skip = POINTING.exec(left) ?? WORDS.exec(left) ?? FILLER.exec(left)
    if (!skip) return fail
    left = left.slice(skip[0].length)
  }

  if (!side) return { problem: '매수인지 매도인지 말해 주세요.' }
  if (market && price !== undefined) return fail
  if (current && price !== undefined) return { problem: '지금 값과 정한 값 가운데 하나만 말해 주세요.' }
  return { side, quantity: quantity ?? 0, price, market }
}
