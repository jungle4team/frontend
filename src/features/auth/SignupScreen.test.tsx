import { afterEach, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Me } from './api'
import { agreeAll, EMPTY_DRAFT, loadDraft, saveDraft } from './signup'
import { SignupScreen } from './SignupScreen'

const pending: Me = {
  userId: 42,
  registered: false,
  nextStep: 'AGREEMENTS',
  kisConnected: false,
  orderLocked: true,
  csrfToken: 'token-a',
  profile: null,
}
const screen = (userId: number, termsVersion = 'release-1') =>
  SignupScreen({ session: { status: 'pending', me: { ...pending, userId, termsVersion } }, onCancel: async () => {} })

afterEach(() => vi.unstubAllGlobals())

it('약관 버전을 표시하고, 버전이 없으면 가입 대신 재조회를 안내한다', () => {
  expect(renderToStaticMarkup(screen(42, 'release-2027.1'))).toContain('release-2027.1')
  const missing = renderToStaticMarkup(screen(42, ''))
  expect(missing).toContain('다시 불러오기')
  expect(missing).not.toContain('모두 동의')
})

it('버전이 달라진 프로필 초안을 열면 선택 동의까지 해제한 약관 화면을 보인다', () => {
  const saved = { ...EMPTY_DRAFT, step: 'profile', agreed: agreeAll(true), termsVersion: 'release-1', nickname: '제이' }
  vi.stubGlobal('sessionStorage', { getItem: () => JSON.stringify(saved) })
  const html = renderToStaticMarkup(screen(42, 'release-2'))
  expect(html).toContain('다시 동의')
  expect(html).toContain('release-2')
  expect(html).not.toContain('checked=""')
  expect(html).not.toContain('가입 완료')
})

it('계정이 바뀌면 가입 화면을 새로 만든다', () => {
  // key가 달라지면 React는 앞 화면의 상태를 버린다
  expect(screen(42).key).not.toBe(screen(43).key)
  expect(screen(42).key).not.toBe(screen(42, 'release-2').key)
  expect(screen(43).props).toMatchObject({ userId: 43, version: 'release-1' })
})

it('바뀐 계정은 자기 초안이나 빈 약관 화면에서 시작한다', () => {
  const store = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  })
  saveDraft({ ...EMPTY_DRAFT, step: 'profile', agreed: agreeAll(true), nickname: '에이', style: '스윙' }, 42)
  expect(loadDraft(43)).toEqual(EMPTY_DRAFT)

  saveDraft({ ...EMPTY_DRAFT, nickname: '비' }, 43)
  expect(loadDraft(43)).toEqual({ ...EMPTY_DRAFT, nickname: '비' })
})
