import { expect, it } from 'vitest'
import { agreeAll, allState, EMPTY_DRAFT, hasRequired, isProfileReady, readDraft } from './signup'

it('필수 약관에 모두 동의해야 다음으로 갈 수 있다', () => {
  expect(hasRequired({ svc: true })).toBe(false)
  expect(hasRequired({ svc: true, risk: true })).toBe(true)
  expect(hasRequired(agreeAll(true))).toBe(true)
})

it('모두 동의 칸은 일부만 골랐으면 따로 표시한다', () => {
  expect([allState({}), allState({ svc: true }), allState(agreeAll(true)), allState(agreeAll(false))]).toEqual(['none', 'some', 'all', 'none'])
})

it('닉네임과 투자 스타일이 있어야 가입을 마친다', () => {
  expect(isProfileReady({ ...EMPTY_DRAFT, nickname: '  ', style: '스윙' })).toBe(false)
  expect(isProfileReady({ ...EMPTY_DRAFT, nickname: '제이' })).toBe(false)
  expect(isProfileReady({ ...EMPTY_DRAFT, nickname: '제이', style: '스윙' })).toBe(true)
})

it('하던 단계부터 잇되, 필수 동의 없이는 약관부터다', () => {
  const profile = JSON.stringify({ step: 'profile', agreed: agreeAll(true), nickname: '제이' })
  expect(readDraft(profile)).toMatchObject({ step: 'profile', nickname: '제이', interests: [] })
  expect(readDraft(JSON.stringify({ step: 'profile', agreed: { svc: true } })).step).toBe('terms')
  expect([readDraft(null), readDraft('{')]).toEqual([EMPTY_DRAFT, EMPTY_DRAFT])
})
