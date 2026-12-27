import { describe, expect, it } from 'vitest'
import { balance } from '../account/mock'
import { DEFAULT_LIMITS, parseLimits } from './prefs'
import { draftOf, parseReasons, saveReason } from './reasons'
import { basisOf, checkRules, correlation, health, indicators, measure, type Position } from './risk'

const rows: Position[] = [
  { symbol: '005930', name: '삼성전자', sector: '반도체', value: 600_000 },
  { symbol: '000660', name: 'SK하이닉스', sector: '반도체', value: 300_000 },
  { symbol: '105560', name: 'KB금융', sector: '금융', value: 100_000 },
]

describe('correlation', () => {
  it('is one for the same stock and the same both ways', () => {
    expect(correlation('005930', '005930')).toBe(1)
    expect(correlation('005930', '105560')).toBe(correlation('105560', '005930'))
    expect(correlation('005930', '000660')).toBeGreaterThan(correlation('005930', '105560'))
  })
})

describe('measure', () => {
  it('splits the account risk into shares that add up to all of it', () => {
    const risk = measure(rows, 1_250_000)
    const shares = Object.values(risk.contribution).reduce((sum, share) => sum + share, 0)
    expect(shares).toBeCloseTo(100)
    expect(risk.byMovement).toBeLessThanOrEqual(rows.length)
    expect(risk.byWeight).toBeGreaterThan(1)
    expect(risk.valueAtRisk).toBeGreaterThan(0)
  })

  it('counts one stock as one', () => {
    const risk = measure([rows[0]], 600_000)
    expect(risk.byWeight).toBeCloseTo(1)
    expect(risk.byMovement).toBeCloseTo(1)
    expect(risk.contribution['005930']).toBeCloseTo(100)
  })
})

describe('checkRules', () => {
  it('marks what is over the limits', () => {
    const rules = checkRules(rows, 0, 1_000_000, DEFAULT_LIMITS)
    expect(rules.map((rule) => rule.ok)).toEqual([false, false, false])
    expect(checkRules(rows, 0, 1_000_000, { weight: 60, sector: 90, cash: 0 }).every((rule) => rule.ok)).toBe(true)
  })

  it('keeps saved limits only when they are percentages', () => {
    expect(parseLimits({ weight: 25, sector: 140, cash: '10' })).toEqual({ weight: 25, sector: 40, cash: 20 })
    expect(parseLimits(null)).toEqual(DEFAULT_LIMITS)
  })
})

describe('company figures', () => {
  it('leaves stocks without figures empty', () => {
    expect(indicators('999999', 1000)).toBeNull()
    expect(health('999999')).toBeNull()
    expect(indicators('005930', 72_000)?.per).toBeGreaterThan(0)
  })

  it('covers every holding of the sample account', () => {
    const basis = basisOf(balance(), DEFAULT_LIMITS)!
    expect(basis.rows.filter((row) => indicators(row.symbol, row.price) === null)).toEqual([])
    expect(basis.total).toBe(basis.stock + basis.cash)
  })
})

describe('reasons', () => {
  it('starts with the sample reasons and drops broken ones', () => {
    expect(Object.keys(parseReasons(null).list)).toContain('005930')
    expect(parseReasons({ list: { a: { text: 'x' }, b: { text: 'y', goal: '장기 보유', tags: [1, '배당'], at: '12.01' } } }).list).toEqual({
      b: { text: 'y', goal: '장기 보유', tags: ['배당'], at: '12.01' },
    })
  })

  it('leaves the text box empty when only tags were chosen', () => {
    expect(draftOf({ text: '배당, 저평가', goal: '배당 수익', tags: ['배당', '저평가'], at: '12.01' }).text).toBe('')
    expect(draftOf(undefined).tags).toEqual([])
  })

  it('does not save an empty reason for a stock that has none', () => {
    expect(saveReason('999999', { goal: '장기 보유', tags: [], text: '  ' }, '12.24')).toBe(false)
    expect(saveReason('999999', { goal: '장기 보유', tags: [], text: ' 실적 ' }, '12.24')).toBe(true)
  })
})
