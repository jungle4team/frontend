import { afterEach, describe, expect, it, vi } from 'vitest'
import { answer } from '../features/chat/commands'
import { rememberStockView, showFrame } from './stockView'
import { viewControls } from './viewControls'

afterEach(() => {
  showFrame(undefined)
  vi.unstubAllGlobals()
})

describe('대화창이 읽는 봉 주기', () => {
  const read = () => {
    vi.stubGlobal('location', { hash: '#stock' })
    return viewControls('home', 'light', () => {}).read()
  }

  it('고른 적이 없어도 화면이 1분이면 1분으로 읽어, 일봉을 부탁하면 바꾼다', () => {
    showFrame('1m')
    expect(read().frame).toBe('1m')
    expect(answer('일봉으로 바꿔줘', read()).change).toMatchObject({ frame: 'day' })
  })

  it('화면이 일봉이면 일봉으로 읽는다', () => {
    showFrame('day')
    expect(read().frame).toBe('day')
    expect(answer('일봉으로 바꿔줘', read()).reply.text).toContain('이미 일봉')
  })

  it('창이 닫혀 있으면 고른 주기를 읽는다', () => {
    rememberStockView({ frame: 'week' })
    expect(read().frame).toBe('week')
  })
})
