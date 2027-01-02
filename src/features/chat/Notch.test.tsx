// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { viewControls } from '../../pages/viewControls'
import { startLive } from '../voice/live'
import { usedToday } from './history'
import { Notch } from './Notch'
import type { ChartAction } from './voiceChart'

vi.mock('../../shared/ui/sideScroll', () => ({ sideScroll: vi.fn() }))
vi.mock('../voice/live', () => ({
  voiceSession: async () => ({ limit: 120 }),
  startLive: vi.fn(),
}))

const action: ChartAction = { type: 'update_chart', params: {
  stock_name: '삼성전자', frame: null, enable: [], disable: [], clear_all: false, ma_mode: null, periods: [],
} }

let root: Root
const stop = vi.fn()
const apply = vi.fn()
const undoButton = () => [...document.querySelectorAll<HTMLButtonElement>('.voice-bar button')]
  .find(button => button.textContent === '되돌리기')

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const controls = viewControls('home', 'light', vi.fn())
  const read = () => ({ ...controls.read(), symbol: '000660' })
  location.hash = '#stock'
  vi.mocked(startLive).mockImplementation(ui => {
    ui.ready(Date.now() + 120000)
    return { stop, play: vi.fn() }
  })
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(() => root.render(<Notch controls={{ read, apply }} />))
  for (const selector of ['.notch-title', '.voice-toggle', '.voice-bar .send']) {
    await act(() => document.querySelector<HTMLButtonElement>(selector)!.click())
  }
})

afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
  localStorage.clear()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('주문 확인 중에는 음성 종목 변경과 횟수 차감을 막고 닫은 뒤 새 명령을 받는다', () => {
  const { command } = vi.mocked(startLive).mock.calls[0][0]
  const dialog = document.body.appendChild(document.createElement('dialog'))
  dialog.open = true
  expect(command('삼성전자 보여줘', action)).toContain('주문 확인 창을 닫은 뒤')
  expect(apply).not.toHaveBeenCalled()
  expect(usedToday()).toBe(0)
  expect(undoButton()).toBeUndefined()

  dialog.open = false
  act(() => { command('삼성전자 보여줘', action) })
  expect(apply).toHaveBeenCalledExactlyOnceWith({ symbol: '005930' })
  expect(usedToday()).toBe(1)
})

it('음성 막대에서 종목 변경을 되돌려도 마이크 세션이 유지된다', () => {
  const { command } = vi.mocked(startLive).mock.calls[0][0]
  expect(undoButton()).toBeUndefined()
  act(() => { command('삼성전자 보여줘', action) })
  act(() => undoButton()!.click())
  expect(apply).toHaveBeenLastCalledWith({ symbol: '000660' })
  expect(undoButton()).toBeUndefined()
  expect(document.querySelector('.voice-bar [role="status"]')?.textContent).toContain('되돌렸어요')
  expect(stop).not.toHaveBeenCalled()
  expect(startLive).toHaveBeenCalledOnce()
})
