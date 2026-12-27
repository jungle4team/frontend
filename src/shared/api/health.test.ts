import { afterEach, expect, it, vi } from 'vitest'
import { isServerUp } from './health'

afterEach(() => vi.unstubAllGlobals())

const reply = (response: Response) => {
  const fake = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('fetch', fake)
  return fake
}

it('상태 확인이 ok면 연결된 것으로 본다', async () => {
  const fake = reply(Response.json({ data: { status: 'ok' } }))
  expect(await isServerUp()).toBe(true)
  expect(fake).toHaveBeenCalledWith('/api/health', expect.anything())
})

it('프록시 오류, 다른 모양의 답, 네트워크 오류는 연결 안 됨이다', async () => {
  for (const response of [
    new Response(null, { status: 502 }),
    new Response('<!doctype html>'),
    Response.json({ data: { status: 'down' } }),
    Response.json({ status: 'ok' }),
  ]) {
    reply(response)
    expect(await isServerUp()).toBe(false)
  }
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed to fetch')))
  expect(await isServerUp()).toBe(false)
})
