import { describe, expect, it } from 'vitest'
import { readDeco } from './deco'

describe('저장한 꾸밈 값', () => {
  it('아는 값만 담는다', () => {
    expect(readDeco({ text: '메모', size: 24, bold: true, align: 'left', color: '#aabbcc', extra: 1 })).toEqual({ text: '메모', size: 24, bold: true, align: 'left', color: '#aabbcc' })
  })

  it('범위를 벗어나거나 모양이 다른 값은 버린다', () => {
    expect(readDeco({ size: 5, weight: 11, color: 'red;}', align: 'top', dir: 'h', dash: 'solid' })).toBeUndefined()
    expect(readDeco('x')).toBeUndefined()
    expect(readDeco({ text: 'a'.repeat(300) })!.text).toHaveLength(200)
  })
})
