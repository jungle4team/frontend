import { afterEach, expect, it, vi } from 'vitest'
import { connectAccount, kisErrorText, linkState, listAccounts, readForm } from './kisAccount'

const form = { appKey: ' example-app-key\n', appSecret: 'example-secret', account: '00000000-01', htsId: 'example' }

afterEach(() => vi.unstubAllGlobals())

it('빈칸을 걷어 내고 계좌번호를 번호와 상품코드로 나눈다', () => {
  for (const account of ['00000000-01', '0000000001', ' 00000000 - 01 ']) {
    expect(readForm({ ...form, account })).toEqual({
      ok: true,
      value: {
        environment: 'REAL',
        appKey: 'example-app-key',
        appSecret: 'example-secret',
        accountNumber: '00000000',
        productCode: '01',
        htsId: 'example',
      },
    })
  }
})

it('서버가 받지 않을 값은 칸마다 알려 준다', () => {
  const read = readForm({ appKey: '', appSecret: 'with space', account: '0000-01', htsId: '한글' })
  expect(read.ok).toBe(false)
  if (!read.ok) expect(Object.keys(read.errors)).toEqual(['appKey', 'appSecret', 'account', 'htsId'])
})

it('연결 목록으로 화면 상태를 고른다', () => {
  const account = { accountId: 1, broker: 'KIS', environment: 'REAL', status: 'CONNECTED' }
  const failed = (status: number, code: string) => ({ ok: false, error: { status, code, message: '' } }) as const
  expect(linkState({ ok: true, data: [account] })).toEqual({ kind: 'linked' })
  expect(linkState({ ok: true, data: [] })).toEqual({ kind: 'none' })
  expect(linkState(failed(401, 'HTTP_401')).kind).toBe('blocked')
  expect(linkState(failed(403, 'CONSENT_REQUIRED')).kind).toBe('blocked')
  expect(linkState(failed(500, 'HTTP_500'))).toEqual({ kind: 'unknown' })
})

it('오류 코드마다 할 일을 알려 주고 모르는 것은 서버 문구를 쓴다', () => {
  const text = (status: number, code: string) => kisErrorText({ status, code, message: '서버 문구' })
  expect(text(403, 'KIS_AUTH_FAILED')).toContain('앱키')
  expect(text(403, 'CSRF_INVALID')).toContain('다시 눌러')
  expect(text(504, 'GATEWAY_TIMEOUT')).toContain('잠시 뒤')
  expect(text(400, 'VALIDATION_FAILED')).toBe('서버 문구')
})

it('연결 요청에는 값을 본문으로만 보내고 CSRF 토큰을 머리글에 넣는다', async () => {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ data: { accountId: 1 } }, { status: 201 }))
  vi.stubGlobal('fetch', fetch)
  const read = readForm(form)
  if (!read.ok) throw new Error('예시 값이 잘못됐어요')

  expect((await connectAccount(read.value, 'token')).ok).toBe(true)
  const [url, init] = fetch.mock.calls[0]
  expect(url).toBe('/api/accounts')
  expect(init?.headers).toEqual({ 'Content-Type': 'application/json', 'X-CSRF-TOKEN': 'token' })
  expect(JSON.parse(String(init?.body))).toEqual(read.value)
})

it('CSRF 토큰이 없으면 앱키를 보내지 않는다', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const read = readForm(form)
  if (!read.ok) throw new Error('예시 값이 잘못됐어요')

  for (const token of [undefined, '']) {
    const result = await connectAccount(read.value, token)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(kisErrorText(result.error)).toContain('로그인한 뒤')
  }
  expect(fetch).not.toHaveBeenCalled()
})

it('서버에 닿지 못해도 던지지 않는다', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
  expect(await listAccounts()).toEqual({ ok: false, error: expect.objectContaining({ status: 0, code: 'NETWORK' }) })
})
