import { describe, expect, it, vi } from 'vitest'
import { createActivity, type ActivityPort } from './collector'
import { nextId } from '../workspace/layout'

const session = () => true
const stock = { type: 'stock_view', symbol: '005930' } as const
const screen = { type: 'screen_view', screen: 'file', symbol: stock.symbol, contentId: 'DART:102' } as const
function transport(views = true, screens = true, usage = false) {
  return {
    settings: async () => ({ views, screens, usage }),
    sendEvents: vi.fn<ActivityPort['sendEvents']>().mockResolvedValue(undefined),
    sendUsage: vi.fn<NonNullable<ActivityPort['sendUsage']>>().mockResolvedValue(undefined),
  }
}

describe('수집 범위와 중복 방지', () => {
  it('같은 종류의 블록도 nextId 번호에 따라 로컬 집계와 사용량 묶음에 따로 남는다', async () => {
    const a = createActivity(), port = transport(false, false, true)
    await a.start(session, port)
    a.setLocal(true)
    const second = nextId([{ id: 'book', type: 'book', x: 0, y: 0, w: 9, h: 12 }], 'book')
    const keys = ['my.book.book', 'my.book.' + second]
    for (const key of keys) for (const action of ['click', 'hover', 'wheel'] as const) a.count(key, action)
    for (const bad of ['my.book.book~X', 'book~2~3', 'book~1', 'book~', '__proto__~2', 'x'.repeat(95) + '~2']) a.count(bad, 'click')
    const blocks = a.snapshot().summary.blocks
    expect(Object.keys(blocks)).toEqual(keys)
    for (const key of keys) expect(blocks[key]).toMatchObject({ click: 1, hover: 1, wheel: 1 })
    await a.flush()
    expect(port.sendUsage.mock.calls[0][0].blocks).toEqual(blocks)
    a.stop()
  })
  it('서버 또는 로컬 허용이 없으면 집계하거나 전송하지 않는다', async () => {
    const a = createActivity()
    await a.start(session)
    a.count('chart', 'click')
    a.view(stock)
    expect(a.snapshot().summary.blocks).toEqual({})
    expect(a.snapshot().summary.symbols).toEqual({})
    a.setLocal(true)
    a.view(stock, '전기전자')
    a.view({ type: 'sector_view', sectorId: 'IT' })
    a.view(screen)
    for (const action of ['click','hover','wheel','buySelect','sellReview'] as const) a.count('order', action)
    const { summary, pending } = a.snapshot()
    expect(summary).toMatchObject({ symbols: { '005930': 1 }, sectors: { 전기전자: 1 }, sectorOpens: { IT: 1 },
      screens: { file: 1 }, blocks: { order: { click: 1, hover: 1, wheel: 1, buySelect: 1, sellReview: 1, sellSelect: 0 } } })
    expect(pending).toBe(0)
    a.setLocal(false)
    expect(a.snapshot().summary.blocks).toEqual({})
  })
  it('설정 조회가 실패하면 서버 기록을 시작하지 않는다', async () => {
    const a = createActivity(), port = transport()
    await a.start(session, { ...port, settings: async () => { throw Error() } })
    a.view(screen)
    await a.flush()
    expect(port.sendEvents).not.toHaveBeenCalled()
    expect(a.snapshot().failed).toBe(true)
  })
  it('열람 데이터는 허용 필드만 남기고 집계와 거래 정보는 제외한다', async () => {
    const a = createActivity(), port = transport(false)
    await a.start(session, port)
    a.view(stock)
    const extra = { ...screen, price: 1, userId: 42, memo: '입력 내용', quantity: 2, orderId: 'private' }
    a.view(extra)
    a.count('order', 'buyReview')
    await Promise.all([a.flush(), a.flush()])
    expect(port.sendEvents).toHaveBeenCalledTimes(1)
    expect(port.sendEvents.mock.calls[0][0].events).toEqual([{ ...screen, eventId: expect.any(String), occurredAt: expect.stringMatching(/Z$/) }])
    expect(port.sendUsage).not.toHaveBeenCalled()
  })
  it('재전송할 때 ID·발생 시각이 유지되고 다시 열면 다른 ID를 쓴다', async () => {
    const a = createActivity(), port = transport()
    port.sendEvents.mockRejectedValueOnce(Error())
    await a.start(session, port)
    a.view(screen)
    await a.flush()
    expect(a.snapshot().pending).toBe(1)
    a.view(screen)
    await a.flush()
    const calls = port.sendEvents.mock.calls
    expect(calls[0][0].events[0]).toEqual(calls[1][0].events[0])
    expect(calls[0][0].events[0].eventId).not.toEqual(calls[1][0].events[1].eventId)
    expect(a.snapshot().pending).toBe(0)
  })
  it('별도 집계 동의가 있어야 구간별 증가분을 보내고 실패 시 새 집계와 섞지 않는다', async () => {
    const a = createActivity(), port = transport(true,true,true)
    port.sendUsage.mockRejectedValueOnce(Error())
    await a.start(session, port)
    a.count('my.chart.2.1', 'wheel')
    a.count('my.chart.2.1', 'wheel')
    await a.flush()
    a.count('my.chart.2.2', 'click')
    await a.flush()
    await a.flush()
    const calls = port.sendUsage.mock.calls
    expect(calls[1][0]).toEqual(calls[0][0])
    expect(calls[0][0].blocks['my.chart.2.1'].wheel).toBe(2)
    expect(Object.keys(calls[2][0].blocks)).toEqual(['my.chart.2.2'])
    expect(port.sendEvents).not.toHaveBeenCalled()
  })
  it('철회한 항목만 제거한다', async () => {
    const a = createActivity(), port = transport(true,true,true)
    await a.start(session, port)
    a.view(screen)
    a.view(stock)
    a.count('order', 'sellReview')
    a.revoke('screens')
    a.revoke('usage')
    a.view(screen)
    await a.flush()
    expect(port.sendEvents.mock.calls[0][0].events.map(e => e.type)).toEqual(['stock_view'])
    expect(port.sendUsage).not.toHaveBeenCalled()
  })
  it('로그아웃과 계정 전환 중인 요청과 이전 결과를 폐기한다', async () => {
    const a = createActivity(), before = transport(), after = transport()
    let done!: () => void
    before.sendEvents.mockImplementation(() => new Promise<void>(resolve => { done = resolve }))
    await a.start(session, before)
    a.setLocal(true)
    a.view(stock)
    const request = a.flush()
    await Promise.resolve()
    await a.start(session, after)
    expect(before.sendEvents.mock.calls[0][1].aborted).toBe(true)
    done()
    await request
    await a.flush()
    expect(after.sendEvents).not.toHaveBeenCalled()
    expect(a.snapshot().local).toBe(false)
    expect(a.snapshot().summary.symbols).toEqual({})
    a.view(stock)
    a.stop()
    await a.flush()
    expect(after.sendEvents).not.toHaveBeenCalled()
  })
  it('분석 결과는 서버가 반환할 때만 표시하며 철회하면 지운다', async () => {
    const a = createActivity(), p = transport()
    await a.start(session, { ...p, report: async () => ({ title: '결과', description: '설명', evidence: [], asOf: '2027-01-02' }) })
    expect(a.snapshot().report).toBeNull()
    await a.refreshReport()
    expect(a.snapshot().report?.title).toBe('결과')
    a.revoke('views')
    expect(a.snapshot().report).toBeNull()
  })
})
