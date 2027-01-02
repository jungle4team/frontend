import { beforeAll, describe, expect, it } from 'vitest'
import { balance, todayOrders } from '../account/testData'
import type { AccountData } from '../account/live'
import { DEFAULT_SETTINGS } from '../chart/settings'
import { setCatalog } from '../stock/catalog'
import { STOCKS } from '../stock/testData'
import { answer, before, changed, forAgent, respond, steps } from './commands'
import { findStocks } from './stocks'
import type { View } from './types'

beforeAll(() => setCatalog(STOCKS))

const home: View = {
  screen: 'home',
  under: 'home',
  isPair: false,
  symbol: '005930',
  frame: 'day',
  chart: DEFAULT_SETTINGS,
  theme: 'light',
  watch: ['005930', '000660'],
}
const stock: View = { ...home, screen: 'stock' }

describe('종목 찾기', () => {
  it('줄임말을 알아듣고, 겹치면 긴 이름을 고른다', () => {
    expect(findStocks('하닉이랑 삼전').symbols).toEqual(['000660', '005930'])
    expect(findStocks('에코프로비엠 보여줘').symbols).toEqual(['247540'])
    expect(findStocks('삼성중공업 1주 매수해줘').symbols).toEqual(['010140'])
    expect(findStocks('삼성전자우 보여줘').symbols).toEqual(['005935'])
  })

  it('두 글자 이름은 낱말로 따로 있을 때만 종목으로 본다', () => {
    expect(findStocks('기아 보여줘').symbols).toEqual(['000270'])
    expect(findStocks('기아는 얼마야').symbols).toEqual(['000270'])
    expect(findStocks('기아자동차용품').symbols).toEqual([])
    expect(findStocks('조회 대상 보여줘').symbols).toEqual([])
  })

  it('회사 묶음 이름만 말하면 고를 단추를 준다', () => {
    const { reply, change } = answer('삼성 차트 보여줘', home)
    expect(change).toBeUndefined()
    expect(reply.actions).toEqual([
      { label: '삼성전자', kind: 'ask', text: '삼성전자 차트 보여줘' },
      { label: '삼성바이오로직스', kind: 'ask', text: '삼성바이오로직스 차트 보여줘' },
      { label: '삼성중공업', kind: 'ask', text: '삼성중공업 차트 보여줘' },
    ])
  })
})

describe('하지 않는 일', () => {
  it.each(['삼성전자 1주 사줘', '하이닉스 팔아줘', '10주 매수해', '주문 넣어줘', '주문 취소해줘', '삼성전자 사고 싶어', '돈 이체해줘'])(
    '"%s"는 거절하고 아무것도 바꾸지 않는다',
    (text) => {
      const { reply, change } = answer(text, stock)
      expect(reply.failed).toBe(true)
      expect(change).toBeUndefined()
    },
  )

  it('주문 요청에는 주문 칸을 여는 단추만 준다', () => {
    const { reply } = answer('하이닉스 사줘', home)
    expect(reply.actions).toEqual([{ label: '주문 칸 보기', kind: 'apply', change: { screen: 'stock', symbol: '000660' } }])
  })

  it('사라거나 팔라는 의견은 주지 않는다', () => {
    expect(answer('삼성전자 살까?', home).reply.text).toContain('의견은 드리지 않아요')
    expect(answer('하이닉스 팔아도 돼?', home).reply.text).toContain('의견은 드리지 않아요')
  })
})

describe('차트', () => {
  it('한 문장의 두 가지를 차례로 바꾸고 상세 창을 연다', () => {
    const { change } = respond('주봉으로 바꾸고 120일선 넣어줘', home)
    expect(change).toMatchObject({ screen: 'stock', frame: 'week', chart: { mas: [5, 20, 60, 120] } })
  })

  it('상세 창을 새로 열면 어느 종목인지 말한다', () => {
    expect(respond('하이닉스 주봉으로 보여주고 RSI 켜줘', home).reply.text).toBe('SK하이닉스 상세 창을 열었어요.\n주봉으로 바꿨어요.\nRSI를 켰어요.')
    expect(answer('주봉으로 바꿔줘', stock).reply.text).toBe('주봉으로 바꿨어요.')
  })

  it('이동평균선은 더하고, 갈아 끼우고, 뺀다', () => {
    expect(answer('20일선 빼줘', stock).change?.chart?.mas).toEqual([5, 60])
    expect(answer('이평선 20, 60으로 바꿔줘', stock).change?.chart?.mas).toEqual([20, 60])
    expect(answer('10일선 추가해줘', stock).change?.chart?.mas).toEqual([5, 10, 20, 60])
  })

  it('이미 켜진 것은 바꾸지 않는다', () => {
    const { reply, change } = answer('20일선 넣어줘', stock)
    expect(reply.text).toContain('이미 켜져 있어요')
    expect(changed(stock, change)).toBeUndefined()
  })

  it('지표를 켜고 끄고, 모두 끈다', () => {
    expect(answer('RSI 보여줘', stock).change?.chart?.on).toContain('rsi')
    expect(answer('거래량 꺼줘', stock).change?.chart?.on).toEqual(['ma'])
    expect(answer('지표 다 꺼줘', stock).change?.chart).toMatchObject({ on: [], extras: [] })
  })

  it('없는 지표는 있는 지표를 알려 준다', () => {
    const { reply, change } = answer('VWAP 보여줘', stock)
    expect(reply.failed).toBe(true)
    expect(reply.rows?.map(([group]) => group)).toContain('추세')
    expect(change).toBeUndefined()
  })
})

describe('화면과 계좌', () => {
  it.each(['성과 리포트 보여줘', '포트폴리오 점검해줘', '내 투자 성향 알려줘', '브리핑 열어줘', '삼성전자 뉴스 보여줘', '코스피 얼마야', '거래량 순위 보여줘'])('서버에 없는 자료는 없다고 한다: %s', (said) => {
    const { reply, change } = answer(said, home)
    expect(reply.text).toContain('서버에 아직 없어서')
    expect(change).toBeUndefined()
  })

  it('예수금은 읽어만 주고, "보여줘"라고 하면 옮긴다', () => {
    const mine = { ...home, account: { kind: 'live', accountId: 7, balance: balance(), orders: [] } as AccountData }
    const asked = answer('예수금 얼마 있어?', mine)
    expect(asked.reply.text).toMatch(/^예수금은 [\d,]+원이에요\.$/)
    expect(asked.change).toBeUndefined()
    expect(asked.reply.actions?.map((action) => action.label)).toEqual(['내 계좌 보기'])
    expect(answer('잔고 보여줘', mine).change).toEqual({ screen: 'account' })
  })

  it('받아 둔 시세로 답하고, 상세 창을 보고 있으면 그 종목으로 바꾼다', () => {
    const quoteOf = () => ({ at: Date.parse('2026-12-29T01:30:00Z'), quote: { price: 180_000, prevClose: 175_000 } })
    const asked = answer('하이닉스 얼마야?', { ...home, quoteOf })
    expect(asked.change).toBeUndefined()
    expect(asked.reply.text).toContain('180,000원')
    expect(asked.reply.note).toBe('10:30에 받은 KRX 현재가예요.')
    expect(answer('하이닉스 얼마야?', { ...stock, quoteOf }).change).toEqual({ symbol: '000660' })
  })

  it('받은 시세가 없으면 값을 말하지 않고 상세 창을 연다', () => {
    const { reply, change } = answer('하이닉스 얼마야?', home)
    expect(reply.text).not.toMatch(/\d원/)
    expect(change).toEqual({ screen: 'stock', symbol: '000660' })
    expect(answer('삼성전자 얼마야?', stock).change).toBeUndefined()
  })

  it('창을 닫으면 뒤에 있던 화면으로 간다', () => {
    expect(answer('창 닫아줘', { ...stock, under: 'my' }).change).toEqual({ screen: 'my' })
    expect(answer('창 닫아줘', home).reply.failed).toBe(true)
  })

  it('관심 종목을 넣고 뺀다', () => {
    expect(answer('네이버 관심 종목에 넣어줘', home).change?.watch).toEqual(['035420', '005930', '000660'])
    expect(answer('삼성전자 관심 종목에서 빼줘', home).change?.watch).toEqual(['000660'])
  })

  it('관심 종목을 아직 받지 못했으면 바꿨다고 하지 않는다', () => {
    const { reply, change } = answer('네이버 관심 종목에 넣어줘', { ...home, watch: [], watchReady: false })
    expect(reply.failed).toBe(true)
    expect(change).toBeUndefined()
  })

  it('화면 색을 바꾼다', () => {
    expect(answer('어두운 화면으로 바꿔줘', home).change).toEqual({ theme: 'dark' })
    expect(answer('밝은 화면으로 바꿔줘', home).change).toBeUndefined()
  })

  it('지난 대화, 되돌리기, 못 알아들은 말', () => {
    expect(answer('지난 대화 보여줘', home).past).toBe(true)
    expect(answer('되돌려줘', home).back).toBe('undo')
    expect(answer('다시 바꿔줘', home).back).toBe('redo')
    expect(answer('안녕', home).reply.failed).toBe(true)
  })
})

describe('두 가지를 시키기', () => {
  it('나눌 곳에서만 나눈다', () => {
    expect(steps('어두운 화면으로 바꾸고 삼성전자 보여줘')).toEqual(['어두운 화면으로 바꿔줘', '삼성전자 보여줘'])
    expect(steps('거래량 빼고 다 꺼줘')).toHaveLength(1)
  })

  it('앞의 것이 안 되면 뒤의 것은 하지 않는다', () => {
    const { reply, change } = respond('VWAP 켜고 삼성전자 보여줘', home)
    expect(reply.text).toContain('하지 않았어요')
    expect(changed(home, change)).toBeUndefined()
  })
})

it('되돌릴 때 쓰도록 바뀌는 값만 앞의 것을 담는다', () => {
  const change = changed(home, { theme: 'dark', frame: 'day' })!
  expect(change).toEqual({ theme: 'dark' })
  expect(before(home, change)).toEqual({ theme: 'light' })
})

describe('실제 계좌', () => {
  const data = { ...balance(), fetchedAt: '2026-12-28T05:00:00Z', totalAssetsKrw: 1_935_000, holdings: [] }
  const as = (account: AccountData) => ({ ...home, account })

  it('조회한 값으로 답하고 기준 시각을 알린다', () => {
    const { reply } = answer('내 총자산 얼마야', as({ kind: 'live', accountId: 7, balance: data, orders: [] }))
    expect(reply.text).toContain('1,935,000원')
    expect(reply.note).toBe('실계좌 14:00 기준이에요.')
  })

  it('실계좌 값이 담긴 답은 저장하지 않게 표시한다', () => {
    const live = as({ kind: 'live', accountId: 7, balance: data, orders: [] })
    for (const said of ['내 총자산 얼마야', '예수금 얼마야', '보유 종목 알려줘', '삼성전자 갖고 있어?']) expect(answer(said, live).reply.personal).toBe(true)
    expect(respond('총자산 얼마야 그리고 어두운 화면으로 바꿔줘', live).reply.personal).toBe(true)
    expect(answer('내 총자산 얼마야', home).reply.personal).toBeUndefined()
  })

  it('실계좌에 없는 종목은 없다고 한다', () => {
    const { reply } = answer('삼성전자 갖고 있어?', as({ kind: 'live', accountId: 7, balance: data, orders: [] }))
    expect(reply.text).toContain('갖고 있지 않아요')
  })

  it.each(['내 총자산 얼마야', '예수금 얼마야', '보유 종목 알려줘', '삼성전자 갖고 있어?'])('계좌를 모르면 "%s"에 값을 지어내지 않는다', (said) => {
    for (const account of [{ kind: 'none' }, { kind: 'unlinked' }, { kind: 'loading' }, { kind: 'failed', text: '계좌를 불러오지 못했어요.' }] as const) {
      const { reply } = answer(said, as(account))
      expect(reply.text).not.toMatch(/\d원|\d주/)
      expect(reply.rows).toBeUndefined()
    }
  })

  const orders = todayOrders().slice(0, 2)

  it('오늘 주문 건수는 조회한 목록으로 답하고 저장하지 않게 표시한다', () => {
    const { reply } = answer('주문 내역 보여줘', as({ kind: 'live', accountId: 7, balance: data, orders }))
    expect(reply.text).toContain('오늘 주문은 2건')
    expect(reply.note).toBe('실계좌 14:00 기준이에요.')
    expect(reply.personal).toBe(true)
    expect(answer('주문 내역 보여줘', as({ kind: 'live', accountId: 7, balance: data, orders: [] })).reply.text).toContain('오늘 주문은 0건')
  })

  it('오늘 주문을 모르면 건수를 지어내지 않는다', () => {
    expect(answer('주문 내역 보여줘', as({ kind: 'live', accountId: 7, balance: data, orders: null })).reply.text).toContain('불러오지 못했어요')
    for (const account of [{ kind: 'unlinked' }, { kind: 'loading' }, { kind: 'failed', text: '계좌를 불러오지 못했어요.' }] as const) {
      const { reply } = answer('주문 내역 보여줘', as(account))
      expect(reply.text).not.toMatch(/\d건/)
    }
    expect(answer('주문 내역 보여줘', as({ kind: 'unlinked' })).reply.actions?.[0]?.label).toBe('연결하기')
  })

  it('연결 전에는 연결하는 곳을 알려 준다', () => {
    const { reply } = answer('내 잔고 보여줘', as({ kind: 'unlinked' }))
    expect(reply.actions).toEqual([{ label: '연결하기', kind: 'apply', change: { screen: 'mypage' } }])
  })
})

describe('AI 서버에 묻는 말', () => {
  it.each(['삼전 10주 시장가로 사줘', '하닉 10주 주당 15만 원에 팔아줘', '삼성전자 10주 지정가 매수', '삼성전자 3주', '주문 넣어줘', '오늘 점심 뭐 먹지'])('"%s"는 AI에게 묻는다', (text) => {
    expect(forAgent(text, home)).toBe(true)
  })

  it.each([
    '삼성전자 얼마야?',
    '어두운 화면으로 바꿔줘',
    '120일선 넣어줘',
    '삼성전자 살까?',
    '주문 취소해줘',
    '주문 내역 보여줘',
    '매수 이유 보여줘',
    '돈 이체해줘',
    '되돌려 줘',
    '삼성전자 10주 보유하고 있어?',
    '삼성전자 10주 있어?',
    '내 예수금 얼마야?',
    '매수 가능 금액 얼마야?',
  ])('"%s"는 여기에서 답한다', (text) => {
    expect(forAgent(text, home)).toBe(false)
  })

  it('AI가 되물은 뒤의 짧은 답은 AI에게 보내고, 화면을 시키는 말은 여기에서 한다', () => {
    expect(forAgent('10주', home, true)).toBe(true)
    expect(forAgent('삼성전자', home, true)).toBe(true)
    expect(forAgent('어두운 화면으로 바꿔줘', home, true)).toBe(false)
    expect(forAgent('내 예수금 얼마야?', home, true)).toBe(false)
    expect(forAgent('내 계좌 어때?', home, true)).toBe(false)
    expect(forAgent('보유한 거 전부', home, true)).toBe(true)
    expect(forAgent('삼성전자 10주 사줘', home, true)).toBe(true)
  })

  it.each(['내 예수금 확인해 줘', '내 잔고 조회', '삼성전자 10주 보유 중인지 확인해 줘', '내 계좌 좀', '예수금에 얼마 있어?', '보유한 거 전부?', '내 수익 얼만큼이야?'])(
    '계좌를 말하면 말투와 상관없이 AI에게 보내지 않는다: %s',
    (text) => {
      expect(forAgent(text, home)).toBe(false)
      expect(forAgent(text, home, true)).toBe(false)
    },
  )

  it.each([
    '삼성전자 10주 보유 중인데 내 매수 평단 얼마야?',
    '삼성전자 몇 주야?',
    '삼성전자 몇 주 있지',
    '삼전 매수 평균 단가 알려줘',
    '매수한 삼성전자 평단가가 얼마야?',
    '삼성전자 보유 수량 확인해 줘',
    '내 삼성전자 매수 평단 조회해 줘',
    '삼성전자 10주 매수했는데 내 평단 조회해 줘',
    '삼성전자 10주 매수했는데 내 수익률 얼마야?',
    '삼성전자 10주 보유 중인데 매수 단가 알려줘',
    '삼성전자 매수 단가 알려줘',
  ])('평단과 보유 수량은 주문 낱말이 섞이거나 되묻는 중이어도 여기에서 답한다: %s', (text) => {
    expect(forAgent(text, home)).toBe(false)
    expect(forAgent(text, home, true)).toBe(false)
    expect(respond(text, home).reply.text).not.toContain('주문은')
  })

  it('종목 이름 없이 평단을 물으면 종목을 묻고, 상세 창에서는 보고 있는 종목으로 답한다', () => {
    expect(forAgent('내 매수 평단 얼마야?', home)).toBe(false)
    expect(respond('내 매수 평단 얼마야?', home).reply.text).toContain('어느 종목')
    const account = { kind: 'live', accountId: 7, balance: balance(), orders: [] } satisfies AccountData
    expect(respond('내 평단 알려줘', { ...stock, account }).reply.text).toContain('삼성전자')
  })

  it.each(['10주', '평단에 10주 팔아줘', '평단 확인하고 삼성전자 10주 팔아줘', '삼성전자 10주 매수해 줘', '수익 났으니까 삼성전자 10주 매도해 줘', '삼성전자 몇 주 있어? 다 팔아', '삼성전자 10주 매수'])('수량 답과 매수·매도 지시는 되묻는 중에도 AI에게 보낸다: %s', (text) => {
    expect(forAgent(text, home, true)).toBe(true)
  })

  it.each(['갖고 있는 거 다', '보유 수량만큼', '평단에', '예수금으로 10주', '10주'])('되물은 수량과 가격에 하는 답은 AI에게 보낸다: %s', (text) => {
    expect(forAgent(text, home, true)).toBe(true)
  })

  it.each(['보유한 삼성전자 10주 팔래', '갖고 있는 삼성전자 10주 팔아줘', '삼성전자 10주 손절', '보유한 삼성전자 5주 더 담아줘', '갖고 있는 삼성전자 3주 정리해'])('계좌 말이 섞여도 사고팔자는 말은 AI에게 보낸다: %s', (text) => {
    expect(forAgent(text, home)).toBe(true)
  })
})
