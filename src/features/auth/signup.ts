// 가입 단계의 값. 저장을 누르기 전까지는 이 창에만 둔다.
// 하다가 새로 열면 하던 단계부터 이어 간다

export const TERMS = [
  { key: 'svc', required: true, name: '서비스 이용약관', summary: '계좌와 시세를 보여 주고, 본인이 누른 주문만 증권사에 보내요.' },
  {
    key: 'risk',
    required: true,
    name: '투자 위험 안내',
    summary: '주식 투자는 원금을 잃을 수 있어요. 이 서비스는 사거나 팔라는 의견을 드리지 않고, 주문은 본인이 확인하고 넣어요.',
  },
  { key: 'views', required: false, name: '종목 열람 기록', summary: '어떤 종목을 봤는지 기록해 투자 성향 분석에 써요.' },
  { key: 'acts', required: false, name: '주문 관련 행동 기록', summary: '주문 확인과 취소 같은 행동을 기록해 분석에 써요.' },
  { key: 'asks', required: false, name: 'AI 질문 기록', summary: 'AI에게 한 질문을 기록해 분석에 써요.' },
] as const

export type TermKey = (typeof TERMS)[number]['key']
export type Agreed = Partial<Record<TermKey, boolean>>

export const STYLES = [
  { value: '단타', note: '짧은 기간 보유' },
  { value: '스윙', note: '중간 기간 보유' },
  { value: '장투', note: '긴 기간 보유' },
] as const

export const INTERESTS = ['반도체', 'AI', '바이오', '이차전지', '자동차', '금융', '소비재', '콘텐츠']

export type SignupDraft = {
  step: 'terms' | 'profile'
  agreed: Agreed
  nickname: string
  style: string
  interests: string[]
}

export const EMPTY_DRAFT: SignupDraft = { step: 'terms', agreed: {}, nickname: '', style: '', interests: [] }

export const hasRequired = (agreed: Agreed) => TERMS.every((term) => !term.required || agreed[term.key])

export const agreeAll = (value: boolean): Agreed => Object.fromEntries(TERMS.map((term) => [term.key, value]))

/** 모두 동의 칸의 상태. 일부만 골랐으면 'some' */
export function allState(agreed: Agreed): 'all' | 'some' | 'none' {
  const count = TERMS.filter((term) => agreed[term.key]).length
  return count === TERMS.length ? 'all' : count > 0 ? 'some' : 'none'
}

export const isProfileReady = ({ nickname, style }: SignupDraft) => nickname.trim() !== '' && style !== ''

export function readDraft(saved: string | null): SignupDraft {
  try {
    const draft = { ...EMPTY_DRAFT, ...(JSON.parse(saved ?? '{}') as Partial<SignupDraft>) }
    // 필수 동의 없이 프로필 단계로 건너뛰지 않는다
    return draft.step === 'profile' && hasRequired(draft.agreed) ? draft : { ...draft, step: 'terms' }
  } catch {
    return EMPTY_DRAFT
  }
}

// 백엔드가 받는 약관 판. 지금은 로컬 시험용 요약 약관이다(backend#26)
const TERMS_VERSION = 'local-v1'

/** POST /api/auth/signup 본문. 동의는 true/false만 보내고, 고르지 않은 것은 false다 */
export const signupBody = ({ agreed, nickname, style, interests }: SignupDraft) => ({
  termsVersion: TERMS_VERSION,
  agreed: Object.fromEntries(TERMS.map(({ key }) => [key, agreed[key] === true])),
  nickname: nickname.trim(),
  style,
  interests: INTERESTS.filter((interest) => interests.includes(interest)),
})

// 회원마다 따로 둔다. 같은 창에서 다른 계정으로 들어와도 앞 사람이 고른 동의가 보이지 않는다
const keyFor = (userId?: number) => (userId === undefined ? 'jay.signup' : `jay.signup.${userId}`)

export const loadDraft = (userId?: number) =>
  readDraft(typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(keyFor(userId)))
export const saveDraft = (draft: SignupDraft, userId?: number) => sessionStorage.setItem(keyFor(userId), JSON.stringify(draft))
export const clearDraft = (userId?: number) => sessionStorage.removeItem(keyFor(userId))
