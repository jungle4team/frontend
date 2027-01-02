// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { refreshSession, useSession } from './session'
import { agreeAll, EMPTY_DRAFT, loadDraft, saveDraft, TERMS_CHANGED } from './signup'
import { SignupScreen } from './SignupScreen'

function Signup() {
  const session = useSession()
  return session.status === 'pending' ? <SignupScreen session={session} onCancel={async () => {}} /> : null
}

it('가입 중 약관이 바뀌면 모든 동의를 해제하고, 다시 동의한 뒤에만 새 버전과 토큰을 보낸다', async () => {
  const pending = { userId: 42, registered: false, termsVersion: 'release-A', csrfToken: 'token-1' }
  const updated = { ...pending, termsVersion: 'release-B', csrfToken: 'token-2' }
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ data: pending }))
    .mockResolvedValueOnce(Response.json({ code: 'BAD_REQUEST' }, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ data: updated }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ data: { ...updated, registered: true } }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', request)
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const submit = () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!
  try {
    saveDraft({ ...EMPTY_DRAFT, step: 'profile', termsVersion: pending.termsVersion, agreed: agreeAll(true), nickname: '제이', style: '스윙' }, 42)
    await refreshSession()
    await act(async () => root.render(<Signup />))
    await act(async () => submit().click())

    expect(request.mock.calls.map(([url]) => url)).toEqual(['/api/auth/me', '/api/auth/signup', '/api/auth/me'])
    expect(host.textContent).toContain(TERMS_CHANGED)
    expect(host.textContent).toContain('약관 버전 release-B')
    expect(host.querySelectorAll('input[type="checkbox"]')).toHaveLength(6)
    expect(host.querySelectorAll('input:checked')).toHaveLength(0)
    expect(submit().disabled).toBe(true)

    for (const box of host.querySelectorAll<HTMLInputElement>('input:required')) {
      await act(async () => box.click())
    }
    await act(async () => submit().click())
    expect(host.querySelector<HTMLInputElement>('.signup-field input')?.value).toBe('제이')
    expect(request).toHaveBeenCalledTimes(3)
    await act(async () => submit().click())

    const [url, init] = request.mock.calls[3]!
    expect(url).toBe('/api/auth/signup')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('X-CSRF-TOKEN')).toBe('token-2')
    expect(JSON.parse(String(init?.body))).toMatchObject({
      termsVersion: 'release-B',
      agreed: { svc: true, risk: true, views: false, acts: false, asks: false },
    })
    expect(host.querySelector('form')).toBeNull()
    expect(loadDraft(42)).toEqual(EMPTY_DRAFT)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    sessionStorage.clear()
    vi.unstubAllGlobals()
  }
})
