import { expect, it } from 'vitest'
import { readApiResponse } from './response'

it('객체와 빈 배열을 유지한다', async () => {
  for (const data of [{ status: 'ok' }, [], false, 0]) {
    expect(await readApiResponse(Response.json({ data }))).toEqual({ ok: true, data })
  }
})

it('204와 본문 없는 인증 실패를 처리한다', async () => {
  expect(await readApiResponse(new Response(null, { status: 204 }))).toEqual({ ok: true, data: undefined })
  expect(await readApiResponse(new Response(null, { status: 401 }))).toMatchObject({
    ok: false, error: { status: 401, code: 'HTTP_401' },
  })
})

it('오류 코드와 메시지를 보존한다', async () => {
  const error = { status: 409, code: 'CONFLICT', message: '상태 충돌' }
  expect(await readApiResponse(Response.json(error, { status: 409 }))).toEqual({ ok: false, error })
})

it('규격을 벗어난 성공 본문은 거부한다', async () => {
  await expect(readApiResponse(Response.json({ status: 'ok' }))).rejects.toThrow()
})
