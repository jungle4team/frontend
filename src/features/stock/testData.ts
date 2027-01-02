// 자동 시험에서만 쓰는 종목 목록. 화면 코드에서 불러오지 않는다
import type { Listed } from './catalog'

const NAMES: [symbol: string, name: string, sector: string, market?: Listed['market'], stockType?: Listed['stockType']][] = [
  ['005930', '삼성전자', '전기전자'],
  ['005935', '삼성전자우', '전기전자', 'KOSPI', 'PREFERRED'],
  ['000660', 'SK하이닉스', '전기전자'],
  ['207940', '삼성바이오로직스', '의약품'],
  ['010140', '삼성중공업', '운수장비'],
  ['035420', 'NAVER', '서비스업'],
  ['035720', '카카오', '서비스업'],
  ['005380', '현대차', '운수장비'],
  ['000270', '기아', '운수장비'],
  ['001680', '대상', '음식료품'],
  ['017670', 'SK텔레콤', '통신업'],
  ['069500', 'KODEX 200', '', 'KOSPI', 'ETF'],
  ['247540', '에코프로비엠', '전기전자', 'KOSDAQ'],
  ['086520', '에코프로', '금융', 'KOSDAQ'],
]

export const STOCKS: Listed[] = NAMES.map(([symbol, name, sector, market = 'KOSPI', stockType = 'COMMON'], i) => ({
  id: i + 1,
  symbol,
  name,
  market,
  stockType,
  sector: sector ? { code: String(i), name: sector } : null,
}))

/** GET /api/stocks 흉내. 시장과 쪽을 나눠 준다 */
export function stocksAnswer(url: string) {
  const query = new URL(url, 'http://test').searchParams
  const from = Number(query.get('offset'))
  return STOCKS.filter((stock) => stock.market === query.get('market')).slice(from, from + Number(query.get('limit')))
}
