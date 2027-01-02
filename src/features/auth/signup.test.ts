import { expect, it } from 'vitest'
import { agreeAll, allState, EMPTY_DRAFT, hasRequired, isProfileReady, readDraft, signupBody, startSignup, termsVersionOf } from './signup'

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

it('가입 본문은 동의를 true/false로만 보내고, 닉네임 공백과 모르는 관심 분야를 뺀다', () => {
  const draft = { ...EMPTY_DRAFT, termsVersion: 'release-2027.1', agreed: { svc: true, risk: true }, nickname: ' 제이 ', style: '스윙', interests: ['금융', 'AI', '없는 분야', 'AI'] }
  expect(signupBody(draft)).toEqual({
    termsVersion: 'release-2027.1',
    agreed: { svc: true, risk: true, views: false, acts: false, asks: false },
    nickname: '제이',
    style: '스윙',
    interests: ['AI', '금융'],
  })
})

it('저장된 약관 판이 같을 때만 동의와 진행 단계를 복원한다', () => {
  const saved = { ...EMPTY_DRAFT, termsVersion: 'v1', step: 'profile' as const, nickname: '제이', agreed: agreeAll(true) }
  expect(startSignup(saved, 'v1').draft).toEqual(saved)
  for (const old of [saved, { ...saved, termsVersion: '' }]) {
    const { draft, notice } = startSignup(old, 'v2')
    expect(draft).toMatchObject({ step: 'terms', agreed: {}, termsVersion: 'v2', nickname: '제이' })
    expect(notice).toContain('다시 동의')
  }
  for (const invalid of [undefined, 3, ' ', ' v1', '.v1', 'a'.repeat(33)]) expect(termsVersionOf(invalid)).toBe('')
})
