import { afterEach, expect, it, vi } from 'vitest'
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
const screen = (userId: number) => SignupScreen({ session: { status: 'pending', me: { ...pending, userId } }, onCancel: async () => {} })

afterEach(() => vi.unstubAllGlobals())

it('계정이 바뀌면 가입 화면을 새로 만든다', () => {
  // key가 달라지면 React는 앞 화면의 상태를 버린다
  expect(screen(42).key).toBe('42')
  expect(screen(43).key).toBe('43')
  expect(screen(43).props).toMatchObject({ userId: 43 })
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
