import { afterEach, expect, it, vi } from 'vitest'
import { classifySubmit, createDraft, submitOrder } from './api'
import type { Terms } from './types'

const terms: Terms = { clientOrderId: 'key-1', symbol: '005930', side: 'BUY', limitPrice: 72_400, quantity: 1 }
const failure = (status: number, code: string) => ({ ok: false as const, error: { status, code, message: '' } })

afterEach(() => vi.unstubAllGlobals())

it('초안과 제출은 가상 주문 주소로만 보내고, 제출에는 확인한 조건이 함께 간다', async () => {
  const fetch = vi.fn(async () => Response.json({ data: { id: 'draft-1' } }))
  vi.stubGlobal('fetch', fetch)
  await createDraft(terms)
  await submitOrder('draft-1', terms)
  expect(fetch.mock.calls).toEqual([
    ['/api/virtual-orders/drafts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(terms) }],
    [
      '/api/virtual-orders/draft-1/submit',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ terms, confirmed: true }) },
    ],
  ])
})

it('서버가 거절한 것과 접수 여부를 모르는 것을 가른다', () => {
  expect(classifySubmit(failure(409, 'ORDER_CONFLICT'))).toMatchObject({ kind: 'refused' })
  expect(classifySubmit(failure(401, 'HTTP_401'))).toEqual({ kind: 'refused', message: '로그인이 필요해요.' })
  for (const status of [408, 500, 503]) expect(classifySubmit(failure(status, 'X'))).toEqual({ kind: 'unknown' })
  expect(classifySubmit({ ok: true, data: undefined })).toEqual({ kind: 'unknown' })
})
