import { GROUPS, toggle } from '../chart/settings'
import { catalogState } from '../stock/catalog'
import type { Answer } from './commands'
import { exactSymbol, findStocks, nameOf } from './stocks'
import type { View } from './types'

export type ChartAction = {
  type: 'update_chart'
  params: {
    stock_name: string | null
    frame: 'day' | 'week' | 'month' | null
    enable: string[]
    disable: string[]
    clear_all: boolean
    ma_mode: 'add' | 'remove' | 'replace' | null
    periods: number[]
  }
}

const items = GROUPS.flatMap(group => group.items)
const frames = { day: '일봉', week: '주봉', month: '월봉' }
const modes = { add: '추가', remove: '제거', replace: '교체' }
const fail = (text = '차트 변경 내용을 다시 말씀해 주세요.'): Answer => ({ reply: { failed: true, text } })

/** 서버가 선택한 차트 동작만 적용한다. 잘못된 설정은 일부도 반영하지 않는다. */
export function voiceChart(action: ChartAction, view: View, transcript: string): Answer {
  if (action?.type !== 'update_chart' || !action.params) return fail()
  const { stock_name: stock, frame, enable, disable, clear_all: clear, ma_mode: mode, periods } = action.params
  if ((stock !== null && (typeof stock !== 'string' || !stock.trim())) ||
      (frame !== null && (typeof frame !== 'string' || !Object.hasOwn(frames, frame))) ||
      typeof clear !== 'boolean' || !Array.isArray(enable) || !Array.isArray(disable) ||
      !Array.isArray(periods) || periods.length > 5 || new Set(periods).size !== periods.length ||
      periods.some(n => !Number.isInteger(n) || n < 2 || n > 400) ||
      (mode !== null && (typeof mode !== 'string' || !Object.hasOwn(modes, mode))) || Boolean(mode) !== Boolean(periods.length)) return fail()

  if (view.isPair && frame) {
    return fail('두 종목 보기에서는 일봉, 주봉, 월봉을 지원하지 않아요. 한 종목 보기로 전환해 주세요.')
  }

  const names = [...enable, ...disable]
  if (new Set(names).size !== names.length || (mode && names.includes('이동평균선')) ||
      (clear && (disable.length || mode === 'remove'))) return fail()

  const change: Partial<View> = { screen: 'stock' }
  const did: string[] = []
  if (stock && catalogState() !== 'ready') return fail('종목 목록을 아직 받지 못했어요. 잠시 뒤에 다시 말씀해 주세요.')
  // 정정한 경우 마지막으로 명시한 종목과 비교한다. 모델이 임의로 고른 종목은 열지 않는다.
  const mentioned = transcript.split(/말고|아니|정정할게|잠깐/).reverse().map(findStocks)
    .find(hit => hit.symbols.length || hit.choices.length)
  const symbol = stock ? exactSymbol(stock) : undefined
  if ((stock && !symbol) || (mentioned && (mentioned.symbols.length !== 1 || mentioned.symbols[0] !== symbol))) {
    return fail('종목 하나를 정확히 말씀해 주세요.')
  }
  if (symbol) {
    change.symbol = symbol
    did.push(nameOf(symbol))
  } else if (view.screen !== 'stock') {
    return fail('먼저 차트를 열 종목을 말씀해 주세요.')
  }
  if (frame) {
    change.frame = frame
    // 시세가 다시 연결될 때 저장된 두 종목 보기가 일·주·월봉을 분봉으로 덮지 않도록 한다.
    if (view.pair) change.pair = undefined
    did.push(frames[frame])
  }

  let chart = view.chart
  if (clear) {
    chart = { ...chart, on: [], extras: [] }
    did.push('지표 전체 해제')
  }
  for (const name of names) {
    const item = items.find(item => item.name === name)
    if (!item) return fail()
    const on = enable.includes(name)
    chart = toggle(chart, item, on)
    did.push(name + (on ? ' 켜기' : ' 끄기'))
  }
  if (mode) {
    const current = chart.on.includes('ma') ? chart.mas : []
    const next = mode === 'remove' ? current.filter(n => !periods.includes(n))
      : mode === 'replace' ? [...periods] : [...new Set([...current, ...periods])]
    if (next.length > 5) return fail('이동평균선은 다섯 개까지 그릴 수 있어요.')
    if (mode === 'remove' && next.length === current.length) return fail('요청한 이동평균선은 켜져 있지 않아요.')
    chart = toggle(chart, { key: 'ma', name: '이동평균선' }, next.length > 0)
    if (next.length) chart.mas = next.sort((a, b) => a - b)
    did.push(periods.map(n => n + '일선').join(', ') + ' ' + modes[mode])
  }
  if (!did.length) return fail()
  if (chart !== view.chart) change.chart = chart
  return { change, reply: { text: '차트에 반영했어요. ' + did.join(', ') } }
}
