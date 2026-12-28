import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { Session } from '../features/auth/session'
import { MyPage } from './MyPage'

const state = vi.hoisted(() => ({ session: { status: 'offline' } as unknown }))
vi.mock('../features/auth/session', () => ({ useSession: () => state.session, refreshSession: vi.fn() }))
vi.mock('../features/auth/KisConnect', () => ({
  KisConnect: ({ csrfToken }: { csrfToken?: string }) => <p>token={csrfToken ?? 'none'}</p>,
}))

it('로그인한 회원의 CSRF 토큰을 계좌 연결에 넘긴다', () => {
  const me = { userId: 1, csrfToken: 'example-token' }
  state.session = { status: 'member', me } as Session
  expect(renderToStaticMarkup(<MyPage />)).toContain('token=example-token')

  state.session = { status: 'offline' } satisfies Session
  expect(renderToStaticMarkup(<MyPage />)).toContain('token=none')
})
