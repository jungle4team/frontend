import { afterEach, expect, it, vi } from 'vitest'
import { viewControls } from '../../pages/viewControls'
import { voiceChart, type ChartAction } from './voiceChart'

afterEach(() => { vi.unstubAllGlobals() })

function action(params: Partial<ChartAction['params']>): ChartAction {
  return { type: 'update_chart', params: {
    stock_name: null, frame: null, enable: [], disable: [], clear_all: false, ma_mode: null, periods: [], ...params,
  } }
}

function setup(hash = '#stock') {
  vi.stubGlobal('location', { hash })
  return viewControls('home', 'light', vi.fn())
}

it('한 번에 종목·봉·지표를 바꾸고 종목 없는 후속 요청은 같은 차트에 적용한다', () => {
  const controls = setup('#home')
  const apply = (params: Partial<ChartAction['params']>) => {
    const answer = voiceChart(action(params), controls.read(), params.stock_name ?? '지표 바꿔 줘')
    expect(answer.change).toBeDefined()
    controls.apply(answer.change!)
  }
  apply({ stock_name: '하닉', frame: 'week', enable: ['RSI', 'ADX'] })
  expect(controls.read()).toMatchObject({ screen: 'stock', symbol: '000660', frame: 'week' })
  expect(controls.read().chart.on).toContain('rsi')
  expect(controls.read().chart.extras).toContain('adx')
  apply({ frame: 'day', ma_mode: 'add', periods: [120], disable: ['RSI'] })
  expect(controls.read()).toMatchObject({ symbol: '000660', frame: 'day' })
  expect(controls.read().chart.on).not.toContain('rsi')
  expect(controls.read().chart.mas).toContain(120)
  apply({ ma_mode: 'replace', periods: [60, 20] })
  expect(controls.read().chart.mas).toEqual([20, 60])
  apply({ ma_mode: 'remove', periods: [60] })
  expect(controls.read().chart.mas).toEqual([20])
  apply({ clear_all: true })
  expect(controls.read().chart).toMatchObject({ on: [], extras: [] })
})

it.each([{}, { stock_name: '삼성' }, { stock_name: '삼전 하닉' }, { stock_name: '없는회사' },
  { enable: ['RSI'], disable: ['RSI'] }, { enable: ['unknown'], frame: 'day' },
  { ma_mode: 'add', periods: [401] }, { ma_mode: 'replace', periods: [5, 10, 20, 30, 40, 50] },
] as Partial<ChartAction['params']>[])('유효하지 않은 설정은 일부도 적용하지 않는다 %j', params => {
  expect(voiceChart(action(params), setup().read(), '차트 보여줘').change).toBeUndefined()
})

it('차트를 열지 않은 상태에서는 종목을 먼저 확인한다', () => {
  expect(voiceChart(action({ frame: 'day' }), setup('#home').read(), '일봉으로').change).toBeUndefined()
})

it.each([
  ['삼전 말고 하닉 주봉 보여줘', '하이닉스', '000660'],
  ['삼전 일봉 아니 주봉으로 바꿔 줘', '삼성전자', '005930'],
  ['삼전 일봉, 아니 하닉 주봉, 아니 월봉으로', '하닉', '000660'],
  ['하닉 주봉으로', '삼전', undefined],
  ['삼전이랑 하닉', '삼전', undefined],
  ['삼성 차트', '삼성전자', undefined],
  ['하닉 차트', '없는하닉회사', undefined],
] as const)('서버가 선택한 종목과 정정된 발화를 대조한다 · %s', (text, stock_name, expected) => {
  const result = voiceChart(action({ stock_name }), setup().read(), text)
  expect(result.change?.symbol).toBe(expected)
  if (!expected) expect(result.change).toBeUndefined()
})
