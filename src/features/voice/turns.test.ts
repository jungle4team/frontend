import { afterEach, expect, it, vi } from 'vitest'
import { viewControls } from '../../pages/viewControls'
import { voiceChart } from '../chat/voiceChart'
import { chartTurns } from './turns'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const job = { type: 'session.delegation.created', delegation: { target: 'client', id: 'one' }, offset_ms: 1300 }
const input = (delta: string, end: number) => ({ type: 'session.input_transcript.delta', delta, start_ms: end - 400, end_ms: end, event_id: 'e' + end })

it.each([
  ['삼전 말고 하닉 주봉 보여줘', '000660', 'week'],
  ['삼전 일봉 아니, 주봉으로 바꿔 줘', '005930', 'week'],
  ['삼성전자 주봉 보여줘. 아니 하이닉스로.', '000660', 'week'],
  ['삼전 일봉, 아니 하닉 주봉, 아니 월봉으로', '000660', 'month'],
  ['주봉 말고 일봉으로', undefined, 'day'],
] as const)('정정한 내용만 반영한다 · %s', (text, symbol, frame) => {
  vi.stubGlobal('location', { hash: '#stock' })
  const view = viewControls('home', 'light', vi.fn()).read()
  const result = voiceChart(text, view)
  expect(result.change?.symbol).toBe(symbol)
  expect(result.change?.frame).toBe(frame)
})

it('정정 뒤 잠시 멈춰도 앞 요청을 먼저 실행하지 않는다', () => {
  vi.useFakeTimers()
  const handle = vi.fn()
  const turns = chartTurns(vi.fn(), handle)
  turns.accept(input('삼전 주봉', 1000))
  turns.accept(job)
  vi.advanceTimersByTime(400)
  turns.accept(input(' 말고…', 1500))
  vi.advanceTimersByTime(2300)
  expect(handle).not.toHaveBeenCalled()
  turns.accept(input(' 하닉 일봉', 3900))
  vi.advanceTimersByTime(500)
  expect(handle).toHaveBeenCalledWith('삼전 주봉 말고… 하닉 일봉', 'one')
})

it('문장이 이어지는 중 위임이 먼저 와도 앞부분만 적용하지 않는다', () => {
  vi.useFakeTimers()
  const handle = vi.fn()
  const turns = chartTurns(vi.fn(), handle)
  turns.accept(input('삼전 일봉으로 바꾸고', 1000))
  turns.accept(job)
  vi.advanceTimersByTime(1100)
  expect(handle).not.toHaveBeenCalled()
  turns.accept(input(' 아니 주봉에 RSI 켜 줘', 2400))
  vi.advanceTimersByTime(500)
  expect(handle).toHaveBeenCalledTimes(1)
  expect(handle).toHaveBeenCalledWith('삼전 일봉으로 바꾸고 아니 주봉에 RSI 켜 줘', 'one')
})

it('잠깐은 대기 중인 차트 요청을 취소하고 다음 요청을 받는다', () => {
  vi.useFakeTimers()
  const handle = vi.fn()
  const turns = chartTurns(vi.fn(), handle)
  turns.accept(input('삼전 보여 줘', 1000))
  turns.accept(job)
  turns.accept(input(' 잠깐만!', 1900))
  vi.advanceTimersByTime(4000)
  expect(handle).not.toHaveBeenCalled()
  turns.accept(input('하이닉스 보여줘', 6200))
  vi.advanceTimersByTime(1500)
  expect(handle).toHaveBeenCalledWith('하이닉스 보여줘', null)
})

it('빈 위임과 맞장구에는 다시 말해 달라는 답변을 만들지 않는다', () => {
  vi.useFakeTimers()
  const handle = vi.fn()
  const caption = vi.fn()
  const turns = chartTurns(caption, handle)
  turns.accept(job)
  vi.advanceTimersByTime(2500)
  expect(caption).not.toHaveBeenCalled()
  turns.accept(input('응, 응.', 2200))
  vi.advanceTimersByTime(1700)
  expect(handle).not.toHaveBeenCalled()
  expect(caption).toHaveBeenCalledTimes(1)
})

it('위임 전후 전사를 모아 실제 화면 상태를 한 번만 변경하고, 종목을 생략한 후속 명령도 반영한다', () => {
  vi.useFakeTimers()
  vi.stubGlobal('location', { hash: '#home' })
  const controls = viewControls('home', 'light', vi.fn())
  const handle = vi.fn((text: string) => {
    const answer = voiceChart(text, controls.read())
    if (answer.change) controls.apply(answer.change)
  })
  const turns = chartTurns(vi.fn(), handle)
  turns.accept(input('에스케이 하이닉스 차트를 주 봉으로 바꾸고 ', 1000))
  turns.accept(job)
  vi.advanceTimersByTime(300)
  turns.accept(input('알 에스 아이 켜 줘.', 1600))
  turns.accept(input('알 에스 아이 켜 줘.', 1600))
  turns.accept(job)
  vi.advanceTimersByTime(499)
  expect(handle).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(handle).toHaveBeenCalledTimes(1)
  expect(controls.read()).toMatchObject({ screen: 'stock', symbol: '000660', frame: 'week' })
  expect(controls.read().chart.on).toContain('rsi')
  turns.accept(input('일봉으로 바꾸고 백이십일선 추가해 줘.', 6000))
  turns.accept(job)
  vi.advanceTimersByTime(1500)
  expect(handle).toHaveBeenCalledTimes(2)
  expect(controls.read()).toMatchObject({ symbol: '000660', frame: 'day' })
  expect(controls.read().chart.mas).toContain(120)
})

it.each([['십오일선', 15], ['이십 일선', 20], ['백 이십 일선', 120], ['이백사십일선', 240]] as const)('%s의 기간을 읽는다', (text, days) => {
  vi.stubGlobal('location', { hash: '#stock' })
  const view = viewControls('home', 'light', vi.fn()).read()
  expect(voiceChart(text + '만 보여줘', view).change?.chart?.mas).toEqual([days])
})

it('위임부터 도착해도 전사를 기다리고 중단 이후에는 처리하지 않는다', () => {
  vi.useFakeTimers()
  const handle = vi.fn()
  const turns = chartTurns(vi.fn(), handle)
  turns.accept(job)
  vi.advanceTimersByTime(950)
  turns.accept(input('삼전 주봉 보여줘', 1300))
  vi.advanceTimersByTime(500)
  expect(handle).toHaveBeenCalledWith('삼전 주봉 보여줘', 'one')
  turns.accept(input('월봉으로 바꿔줘', 4000))
  turns.close()
  vi.runAllTimers()
  expect(handle).toHaveBeenCalledTimes(1)
})

it.each(['삼전 5주 사 줘', '하닉 매수해 줘', '내 계좌 열어 줘', '다크 모드 켜 줘', '삼성전자랑 하이닉스 주봉', '삼성 차트', '주봉으로 바꾸고 홈으로 가줘', '관심 종목 추가해줘', '되돌려 줘'])('%s는 음성 차트에서 실행하지 않는다', text => {
  vi.stubGlobal('location', { hash: '#stock' })
  const view = viewControls('home', 'light', vi.fn()).read()
  expect(voiceChart(text, view).change).toBeUndefined()
})
