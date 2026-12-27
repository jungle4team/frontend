export type MarketIndex = { name: string; value: string; changePct: number | null }

export type News = {
  id: string
  kind: '기사' | '공시'
  /** YYYY-MM-DD */
  date: string
  time: string
  source: string
  title: string
  text: string
  symbols: string[]
}

export type Investors = { 개인: number; 외국인: number; 기관: number }

export type FlowSpan = {
  days: 1 | 5 | 20
  /** 이 합의 첫 거래일 */
  from: string
  kospi: Investors
  kosdaq: Investors
}

export type Issue = { id: string; title: string; line: string; symbols: string[]; items: string[] }

export type MarketEvent = { date: string; kind: string; title: string; symbol?: string }
