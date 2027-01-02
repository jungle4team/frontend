import { describe, expect, it } from 'vitest'
import { placeTip, splitKey } from './tooltip'

describe('splitKey', () => {
  it('괄호 안의 글쇠 이름을 떼어 낸다', () => {
    expect(splitKey('되돌리기 (Ctrl+Z)')).toEqual({ text: '되돌리기', key: 'Ctrl+Z' })
    expect(splitKey('닫기 (Esc)')).toEqual({ text: '닫기', key: 'Esc' })
  })

  it('글쇠가 아닌 괄호는 그대로 둔다', () => {
    expect(splitKey('배당(예시)')).toEqual({ text: '배당(예시)' })
  })
})

describe('placeTip', () => {
  const screen = { width: 1000, height: 600 }
  const tip = { width: 100, height: 30 }

  it('대상 아래 가운데에 놓는다', () => {
    expect(placeTip({ left: 480, top: 10, bottom: 40, width: 40 }, tip, screen)).toEqual({ x: 450, y: 48, above: false, originX: 50 })
  })

  it('화면 오른쪽 끝에서는 안으로 당긴다', () => {
    const at = placeTip({ left: 980, top: 10, bottom: 40, width: 20 }, tip, screen)
    expect(at.x).toBe(892)
    expect(at.originX).toBe(98)
  })

  it('아래에 자리가 없으면 위에 놓는다', () => {
    const at = placeTip({ left: 10, top: 560, bottom: 590, width: 30 }, tip, screen)
    expect(at).toMatchObject({ x: 8, y: 522, above: true })
  })
})
