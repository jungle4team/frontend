import { describe, expect, it } from 'vitest'
import { koreaToday, monthCells, monthOf, monthTitle, pickDay, shiftMonth } from './calendar'

describe('일정 달력', () => {
  it('자정 앞뒤는 한국 날짜를 따른다', () => {
    expect(koreaToday(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01')
    expect(koreaToday(new Date('2026-12-31T14:59:59Z'))).toBe('2026-12-31')
  })

  it('달을 넘기면 해도 넘어간다', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(monthTitle('2027-01')).toBe('2027년 1월')
    expect(monthOf('2027-01-04')).toBe('2027-01')
  })

  it('일요일부터 일곱 칸씩 채우고 앞뒤는 비운다', () => {
    // 2026년 12월 1일은 화요일
    const cells = monthCells('2026-12')
    expect(cells.length % 7).toBe(0)
    expect(cells.slice(0, 3)).toEqual([null, null, '2026-12-01'])
    expect(cells.filter(Boolean)).toHaveLength(31)
    expect(monthCells('2028-02').filter(Boolean)).toHaveLength(29)
  })

  it('오늘 뒤의 첫 일정을 고르고, 지난 달이면 마지막 일정을 고른다', () => {
    const dates = ['2026-12-25', '2026-12-29', '2026-12-31', '2027-01-04']
    expect(pickDay(dates, '2026-12', '2026-12-28')).toBe('2026-12-29')
    expect(pickDay(dates, '2027-01', '2026-12-28')).toBe('2027-01-04')
    expect(pickDay(dates, '2026-12', '2027-01-02')).toBe('2026-12-31')
    expect(pickDay(dates, '2027-02', '2026-12-28')).toBeNull()
  })
})
