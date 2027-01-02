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

// 게시가 확정된 버전의 전문만 추가한다. 버전이 다른 문서를 재사용하지 않는다.
const published: ReadonlyMap<string, Partial<Record<TermKey, string>>> = new Map()
export const termText = (version: string, term: (typeof TERMS)[number]) =>
  published.get(version)?.[term.key] ?? `요약 · ${term.summary}`

// backend#57 SignupTerms에서 허용하는 식별자만 그대로 사용한다.
export const termsVersionOf = (value: unknown) =>
  typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(value) ? value : ''

export const STYLES = [
  { value: '단타', note: '짧은 기간 보유' },
  { value: '스윙', note: '중간 기간 보유' },
  { value: '장투', note: '긴 기간 보유' },
] as const

export const INTERESTS = ['반도체', 'AI', '바이오', '이차전지', '자동차', '금융', '소비재', '콘텐츠']

export type SignupDraft = {
  step: 'terms' | 'profile'
  termsVersion: string
  agreed: Agreed
  nickname: string
  style: string
  interests: string[]
}

export const EMPTY_DRAFT: SignupDraft = { step: 'terms', termsVersion: '', agreed: {}, nickname: '', style: '', interests: [] }

export const hasRequired = (agreed: Agreed) => TERMS.every((term) => !term.required || agreed[term.key] === true)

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

export const TERMS_CHANGED = '약관이 변경됐어요. 새 버전을 확인하고 다시 동의해 주세요.'

/** 같은 회원의 프로필만 유지하고, 버전을 알 수 없거나 바뀐 동의는 모두 버린다. */
export function startSignup(saved: SignupDraft, version: string) {
  const termsVersion = termsVersionOf(version)
  if (termsVersion && saved.termsVersion === termsVersion) return { draft: saved, notice: '' }
  const hadConsent = saved.termsVersion || Object.values(saved.agreed ?? {}).some(Boolean)
  const draft: SignupDraft = { ...saved, termsVersion, step: 'terms', agreed: {} }
  return { draft, notice: hadConsent && termsVersion ? TERMS_CHANGED : '' }
}

/** POST /api/auth/signup 본문. 동의는 true/false만 보내고, 고르지 않은 것은 false다 */
export const signupBody = ({ termsVersion, agreed, nickname, style, interests }: SignupDraft) => ({
  termsVersion,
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
