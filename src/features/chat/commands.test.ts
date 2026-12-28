import { describe, expect, it } from 'vitest'
import { balance, todayOrders } from '../account/mock'
import type { AccountData } from '../account/live'
import { DEFAULT_SETTINGS } from '../chart/settings'
import { answer, before, changed, respond, steps } from './commands'
import { findStocks } from './stocks'
import type { View } from './types'

const home: View = {
  screen: 'home',
  under: 'home',
  accountTab: 'balance',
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
  })

  it('값이나 수량 속의 숫자는 종목 코드로 보지 않는다', () => {
    expect(findStocks('105560원이면 몇 주 살 수 있어').symbols).toEqual([])
    expect(findStocks('105,560원에 사줘', true).symbols).toEqual([])
    expect(findStocks('105560 차트 보여줘').symbols).toEqual(['105560'])
    // 홈에서는 금액만으로 종목을 고르지 않는다
    expect(answer('1주 105560원에 사줘', home).order).toBeUndefined()
  })

  it('회사 묶음 이름만 말하면 고를 단추를 준다', () => {
    const { reply, change } = answer('삼성 차트 보여줘', home)
    expect(change).toBeUndefined()
    expect(reply.actions).toEqual([
      { label: '삼성전자', kind: 'ask', text: '삼성전자 차트 보여줘' },
      { label: '삼성바이오로직스', kind: 'ask', text: '삼성바이오로직스 차트 보여줘' },
    ])
  })
})

describe('주문 칸 채우기', () => {
  it.each([
    ['삼성전자 1주 사줘', { symbol: '005930', side: 'BUY', quantity: 1 }],
    ['하이닉스 팔아줘', { symbol: '000660', side: 'SELL', quantity: 0 }],
    ['삼전 열 주 7만원에 사줘', { symbol: '005930', side: 'BUY', quantity: 10, price: 70_000 }],
    ['삼성전자를 3주 72,400원에 매도해 주세요', { symbol: '005930', side: 'SELL', quantity: 3, price: 72_400 }],
    ['네이버 2주 19만8천원에 매수 주문 넣어줘', { symbol: '035420', side: 'BUY', quantity: 2, price: 198_000 }],
    ['카카오 다 팔아', { symbol: '035720', side: 'SELL', quantity: 0 }],
    ['나 삼성전자 한 주만 더 사고 싶어', { symbol: '005930', side: 'BUY', quantity: 1 }],
    ['10주 매수해', { symbol: '005930', side: 'BUY', quantity: 10 }],
    ['삼성전자 1주 사 줄 수 있어?', { symbol: '005930', side: 'BUY', quantity: 1 }],
    ['삼성전자 1,000주 사줘~', { symbol: '005930', side: 'BUY', quantity: 1000 }],
    ['005930 1주 7만원에 사줘', { symbol: '005930', side: 'BUY', quantity: 1, price: 70_000 }],
    ['삼성전자 2주 더 매도해 줘.', { symbol: '005930', side: 'SELL', quantity: 2 }],
    ['이거 지정가 70000원 5주 사줘', { symbol: '005930', side: 'BUY', quantity: 5, price: 70_000 }],
    ['삼성전자 1주 1,005,930원에 사줘', { symbol: '005930', side: 'BUY', quantity: 1, price: 1_005_930 }],
    ['삼성 전자 005930 1주 1005930원에 사줘', { symbol: '005930', side: 'BUY', quantity: 1, price: 1_005_930 }],
    // 105560은 KB금융의 코드이기도 하다. 값으로 말하면 보던 종목의 값이다
    ['1주 105560원에 사줘', { symbol: '005930', side: 'BUY', quantity: 1, price: 105_560 }],
    ['이거 1주 105560에 사줘', { symbol: '005930', side: 'BUY', quantity: 1, price: 105_560 }],
    ['이거 지정가 105560원 1주 사줘', { symbol: '005930', side: 'BUY', quantity: 1, price: 105_560 }],
    ['105560 원에 1주 사줘', { symbol: '005930', side: 'BUY', quantity: 1, price: 105_560 }],
    ['105560 1주 7만원에 사줘', { symbol: '105560', side: 'BUY', quantity: 1, price: 70_000 }],
    ['005930으로 1주 사줘', { symbol: '005930', side: 'BUY', quantity: 1 }],
  ])('"%s"는 주문 칸을 채우고 직접 누르라고 알린다', (said, order) => {
    const { reply, order: filled, change } = answer(said, stock)
    expect(filled).toEqual(order)
    expect(change).toEqual({ screen: 'stock', symbol: order.symbol })
    expect(reply.failed).toBeUndefined()
    expect(reply.text).toContain('직접 눌러 주세요')
  })

  // 잘못 채운 값은 그대로 눌릴 수 있어서, 다 알아듣지 못하면 아무것도 채우지 않는다
  it.each([
    '삼성전자 7만원 되면 1주 사줘',
    '삼성전자 떨어지면 팔아줘',
    '내일 삼성전자 1주 사줘',
    '삼성전자 100만원어치 사줘',
    '삼성전자 1주 7만원 사줘',
    '삼성전자 1주 1000원 싸게 사줘',
    '삼성전자 1.5주 사줘',
    '삼성전자 1주 2주 사줘',
    '삼성전자 1~2주 사줘',
    '삼성전자 1,2주 사줘',
    '삼성전자 1주 100000,5원에 사줘',
    '삼성전자 1주 100000 5원에 사줘',
    '123456 1주 사줘',
    // 수량 뒤의 맨 숫자는 값인지 코드인지 알 수 없다
    '1주 105560 사줘',
    '이거 1주만 105560 사줘',
    '이거 1주 더 105560 사줘',
    '이거 1주, 105560 사줘',
    '한 주를 105560 사줘',
    '다 105560 팔아줘',
    // 보던 종목을 가리키고 말한 맨 숫자도 같다
    '이거 105560 1주 사줘',
    '삼성전자 1 2주 사줘',
    '삼성전자 1... 2주 사줘',
    '삼성전자 1-2주 사줘',
    '삼성전자 1주 7~8만원에 사줘',
    '삼성전자 1주 7만~8만원에 사줘',
    '삼성전자 1주 사지 말고 팔아줘',
    '삼성전자 1주 사 주지 마',
    '삼성전자우 1주 사줘',
    '카카오뱅크 1주 사줘',
    '삼성전자랑 하이닉스 1주씩 사줘',
    '삼성전자 1주 시장가로 7만원에 사줘',
    // 지금 값과 정한 값을 함께 말하면 어느 쪽인지 알 수 없다
    '삼성전자 1주 현재가로 7만원에 사줘',
    '삼성전자 1주 7만원에 현재가로 사줘',
    '삼성전자 1주 현재가로 사줘 7만원에',
    '주문 넣어줘',
  ])('"%s"는 주문 칸을 채우지 않는다', (said) => {
    const { reply, order, change } = answer(said, stock)
    expect(order).toBeUndefined()
    expect(change).toBeUndefined()
    expect(reply.failed).toBe(true)
  })

  it('값을 말하지 않으면 지금 값을 쓰고, 시장가는 지정가로 채웠다고 알린다', () => {
    const { reply, order } = answer('삼성전자 1주 시장가로 사줘', home)
    expect(order).toEqual({ symbol: '005930', side: 'BUY', quantity: 1 })
    expect(reply.rows).toContainEqual(['지정가', '지금 값'])
    expect(reply.note).toContain('지정가')
  })

  it('종목을 말하지 않으면 상세 창 밖에서는 묻는다', () => {
    const { reply, order } = answer('1주 사줘', home)
    expect(order).toBeUndefined()
    expect(reply.text).toContain('어느 종목')
  })

  it('회사 묶음 이름만 말하면 고르게 한 뒤 채운다', () => {
    const { reply, order } = answer('삼성 1주 사줘', home)
    expect(order).toBeUndefined()
    const first = reply.actions![0]
    expect(first).toEqual({ label: '삼성전자', kind: 'ask', text: '삼성전자 1주 사줘' })
    expect(answer((first as { text: string }).text, home).order).toMatchObject({ symbol: '005930' })
  })

  it('채운 뒤의 다른 말은 하지 않는다', () => {
    const result = respond('삼성전자 1주 사줘 그리고 하이닉스 보여줘', home)
    expect(result.order).toMatchObject({ symbol: '005930' })
    expect(result.change).toEqual({ screen: 'stock', symbol: '005930' })
    expect(result.reply.text).toContain('하지 않았어요')
  })

  // 문장이 둘로 나뉘어도 뒤의 조건이나 예약을 흘려듣고 지금 값으로 채우지 않는다
  it.each([
    '삼성전자 1주 매수해줘 7만원 되면',
    '삼성전자 3주 팔아줘 내일',
    '삼성전자 1주 매수해줘 장 시작하면',
    '삼성전자 7만원 되면 알려줘 그리고 1주 사줘',
    '삼성전자 1주 매수해줘 현재가 7만원 되면 알려줘',
    '하이닉스 보여주고 1주 사줘 그리고 내일',
    '삼성전자 1주 팔아줘 그리고 2주 더 팔아줘',
  ])('"%s"는 나뉘어도 주문 칸을 채우지 않는다', (said) => {
    const { reply, order } = respond(said, stock)
    expect(order).toBeUndefined()
    expect(reply.failed).toBe(true)
    expect(reply.text).toContain('채우지 않았어요')
  })

  // 주문 뒤에 값, 수량, 종목을 고치는 말이 붙으면 앞 주문만 채우지 않는다
  it.each([
    '삼성전자 1주 매수해줘 가격은 7만원으로 해줘',
    '삼성전자 1주 매수해줘 삼성전자 지정가 7만원으로 바꿔줘',
    '삼성전자 1주 팔아줘 아니 하이닉스로 바꿔줘',
    '삼성전자 1주 팔아줘 하이닉스로 바꿔줘',
    '삼성전자 1주 사줘 종목은 하이닉스로 해줘',
    '삼성전자 1주 사줘 그리고 수량은 두 주로 바꿔줘',
    '삼성전자 1주 사줘 그리고 70000으로 해줘',
    '삼성전자 1주 사줘 그리고 7만원으로 보여줘',
  ])('"%s"는 고친 말을 흘려듣고 채우지 않는다', (said) => {
    for (const view of [home, stock]) {
      const { reply, order } = respond(said, view)
      expect(order).toBeUndefined()
      expect(reply.failed).toBe(true)
      expect(reply.text).toContain('채우지 않았어요')
    }
  })

  it.each([
    '삼성전자 1주 사줘 그리고 일봉으로 바꿔줘',
    '삼성전자 1주 사줘 그리고 20일선 넣어줘',
    '삼성전자 1주 사줘 그리고 하이닉스 얼마야',
    '삼성전자 1주 사줘 그리고 어두운 화면으로 바꿔줘',
    '삼성전자 1주 사줘 그리고 005930 보여줘',
  ])('"%s"는 뒤의 말이 화면 일이라 앞 주문을 채운다', (said) => {
    expect(respond(said, home).order).toEqual({ symbol: '005930', side: 'BUY', quantity: 1 })
  })

  it('뒤에 붙은 값은 함께 읽는다', () => {
    expect(respond('삼성전자 1주 팔아줘 7만원에', home).order).toEqual({ symbol: '005930', side: 'SELL', quantity: 1, price: 70_000 })
  })

  it('앞의 말을 한 뒤에 채운다', () => {
    const result = respond('하이닉스 보여주고 1주 사줘', home)
    expect(result.order).toMatchObject({ symbol: '000660', side: 'BUY', quantity: 1 })
  })

  // 앞의 말에서 고른 종목은 그 종목 하나를 분명히 알아들었을 때만 이어받고, 앞의 말에 값이 있으면 채우지 않는다
  it.each([
    '삼성전자우 보여주고 1주 사줘',
    '카카오뱅크 차트 열고 1주 사줘',
    '삼성전자 말고 하이닉스 보여주고 1주 사줘',
    '삼성 보여주고 1주 사줘',
    '토스뱅크 일봉 보여주고 1주 사줘',
    '하이닉스 관심 종목에 넣고 1주 사줘',
    '삼성전자 7만원으로 지정가 바꿔줘 그리고 1주 사줘',
    '삼성전자 7만원으로 지정가 바꿔줘 그리고 삼성전자 1주 사줘',
  ])('"%s"는 앞의 말 때문에 다른 종목이나 값으로 채우지 않는다', (said) => {
    expect(respond(said, home).order).toBeUndefined()
    expect(respond(said, stock).order).toBeUndefined()
  })

  it.each([
    ['하이닉스 차트 열고 1주 사줘', '000660'],
    ['하이닉스 일봉으로 바꾸고 20일선 넣어줘 그리고 1주 사줘', '000660'],
    ['어두운 화면으로 바꾸고 삼성전자 1주 사줘', '005930'],
    ['하이닉스 20일선하고 거래량만 보여주고 1주 사줘', '000660'],
    ['삼성전자 보여주고 하이닉스 1주 사줘', '000660'],
  ])('"%s"는 앞의 말을 하고 채운다', (said, symbol) => {
    expect(respond(said, home).order).toEqual({ symbol, side: 'BUY', quantity: 1 })
  })

  describe('두 종목을 나란히 볼 때', () => {
    const pair: View = { ...stock, pair: '000660' }

    it.each(['이거 1주 사줘', '1주 사줘'])('"%s"는 어느 쪽인지 묻고 화면과 주문 칸을 그대로 둔다', (said) => {
      const { reply, order, change } = respond(said, pair)
      expect(order).toBeUndefined()
      expect(change ?? {}).toEqual({})
      expect(reply.actions).toEqual([
        { label: '삼성전자', kind: 'ask', text: '삼성전자 1주 사줘' },
        { label: 'SK하이닉스', kind: 'ask', text: 'SK하이닉스 1주 사줘' },
      ])
      expect(respond('SK하이닉스 1주 사줘', pair).order).toMatchObject({ symbol: '000660' })
    })

    it.each([
      ['하이닉스 보여주고 1주 사줘', '000660'],
      ['삼성전자 보여주고 1주 사줘', '005930'],
    ])('"%s"는 종목을 말했으므로 채운다', (said, symbol) => {
      expect(respond(said, pair).order).toMatchObject({ symbol })
    })

    it.each(['이거 1주 사줘 내일', '7만원으로 일봉 바꿔줘 그리고 이거 1주 사줘', '삼성 1주 사줘 7만원 되면'])(
      '"%s"는 조건이나 값이 빠진 채로 되묻지 않는다',
      (said) => {
        const { reply, order } = respond(said, pair)
        expect(order).toBeUndefined()
        expect(reply.actions?.some((action) => action.kind === 'ask')).toBeFalsy()
        expect(reply.text).toContain('채우지 않았어요')
      },
    )

    it('뒤에 붙인 값은 되묻는 단추에 남는다', () => {
      const [first] = respond('이거 1주 사줘 7만원에', pair).reply.actions!
      expect(respond((first as { text: string }).text, pair).order).toEqual({ symbol: '005930', side: 'BUY', quantity: 1, price: 70_000 })
    })

    it('묻고 난 뒤의 말은 하지 않는다', () => {
      const { reply, change } = respond('이거 1주 사줘 그리고 어두운 화면으로 바꿔줘', pair)
      expect(reply.actions?.map((action) => action.kind)).toEqual(['ask', 'ask'])
      expect(change?.theme).toBeUndefined()
    })
  })

  it('대화창에는 주문을 보내는 길이 없다', () => {
    const sources = import.meta.glob(['./*.ts', './*.tsx', '!./*.test.ts'], { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(sources).length).toBeGreaterThan(5)
    for (const source of Object.values(sources)) expect(source).not.toMatch(/order\/(api|tracked|OrderPanel|ConfirmOrderDialog)/)
  })
})

describe('하지 않는 일', () => {
  it.each(['주문 취소해줘', '돈 이체해줘'])('"%s"는 거절하고 아무것도 바꾸지 않는다', (text) => {
    const { reply, change, order } = answer(text, stock)
    expect(reply.failed).toBe(true)
    expect(change).toBeUndefined()
    expect(order).toBeUndefined()
  })

  it('알아듣지 못한 주문에는 주문 칸을 여는 단추를 준다', () => {
    const { reply } = answer('하이닉스 떨어지면 사줘', home)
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
  it('내 계좌의 세부 탭을 연다', () => {
    expect(answer('성과 리포트 보여줘', home).change).toEqual({ screen: 'account', accountTab: 'report' })
    expect(answer('포트폴리오 점검해줘', home).change).toEqual({ screen: 'account', accountTab: 'portfolio' })
    expect(answer('내 투자 성향 알려줘', home).change).toEqual({ screen: 'account', accountTab: 'log' })
  })

  it('예수금은 읽어만 주고, "보여줘"라고 하면 옮긴다', () => {
    const asked = answer('예수금 얼마 있어?', home)
    expect(asked.reply.text).toMatch(/^예수금은 [\d,]+원이에요\.$/)
    expect(asked.change).toBeUndefined()
    expect(asked.reply.actions?.map((action) => action.label)).toEqual(['내 계좌 보기'])
    expect(answer('잔고 보여줘', home).change).toEqual({ screen: 'account', accountTab: 'balance' })
  })

  it('시세는 답하고, 상세 창을 보고 있으면 그 종목으로 바꾼다', () => {
    expect(answer('하이닉스 얼마야?', home).change).toBeUndefined()
    expect(answer('하이닉스 얼마야?', stock).change).toEqual({ symbol: '000660' })
  })

  it('창을 닫으면 뒤에 있던 화면으로 간다', () => {
    expect(answer('창 닫아줘', { ...stock, under: 'briefing' }).change).toEqual({ screen: 'briefing' })
    expect(answer('창 닫아줘', home).reply.failed).toBe(true)
  })

  it('관심 종목을 넣고 뺀다', () => {
    expect(answer('네이버 관심 종목에 넣어줘', home).change?.watch).toEqual(['005930', '000660', '035420'])
    expect(answer('삼성전자 관심 종목에서 빼줘', home).change?.watch).toEqual(['000660'])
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
    const { reply } = answer('내 총자산 얼마야', as({ kind: 'live', balance: data, orders: [] }))
    expect(reply.text).toContain('1,935,000원')
    expect(reply.note).toBe('실계좌 14:00 기준이에요.')
  })

  it('실계좌 값이 담긴 답은 저장하지 않게 표시한다', () => {
    const live = as({ kind: 'live', balance: data, orders: [] })
    for (const said of ['내 총자산 얼마야', '예수금 얼마야', '보유 종목 알려줘', '삼성전자 갖고 있어?']) expect(answer(said, live).reply.personal).toBe(true)
    expect(respond('총자산 얼마야 그리고 어두운 화면으로 바꿔줘', live).reply.personal).toBe(true)
    expect(answer('내 총자산 얼마야', home).reply.personal).toBeUndefined()
  })

  it('실계좌에 없는 종목은 예시 계좌에 있어도 없다고 한다', () => {
    const { reply } = answer('삼성전자 갖고 있어?', as({ kind: 'live', balance: data, orders: [] }))
    expect(reply.text).toContain('갖고 있지 않아요')
  })

  it.each(['내 총자산 얼마야', '예수금 얼마야', '보유 종목 알려줘', '삼성전자 갖고 있어?'])('계좌를 모르면 "%s"에 값을 지어내지 않는다', (said) => {
    for (const account of [{ kind: 'unlinked' }, { kind: 'loading' }, { kind: 'failed', text: '계좌를 불러오지 못했어요.' }] as const) {
      const { reply } = answer(said, as(account))
      expect(reply.text).not.toMatch(/\d원|\d주/)
      expect(reply.rows).toBeUndefined()
    }
  })

  const orders = todayOrders().slice(0, 2)

  it('오늘 주문 건수는 조회한 목록으로 답하고 저장하지 않게 표시한다', () => {
    const { reply } = answer('주문 내역 보여줘', as({ kind: 'live', balance: data, orders }))
    expect(reply.text).toContain('오늘 주문은 2건')
    expect(reply.note).toBe('실계좌 14:00 기준이에요.')
    expect(reply.personal).toBe(true)
    expect(answer('주문 내역 보여줘', as({ kind: 'live', balance: data, orders: [] })).reply.text).toContain('오늘 주문은 0건')
  })

  it('오늘 주문을 모르면 건수를 지어내지 않는다', () => {
    expect(answer('주문 내역 보여줘', as({ kind: 'live', balance: data, orders: null })).reply.text).toContain('불러오지 못했어요')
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
