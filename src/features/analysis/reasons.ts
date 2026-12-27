// 살 때 적은 이유와, 그 이유를 뉴스·공시와 견준 예시 판정. 판정은 지어낸 것이다
import { asRecord, createStore } from './store'

export const GOALS = ['장기 보유', '배당 수익', '단기 매매']
export const TAGS = ['실적 성장', '주주환원', '업황·테마', '배당', '저평가']

export type Reason = { text: string; goal: string; tags: string[]; at: string }
export type Reasons = { list: Record<string, Reason>; alerts: Record<string, boolean> }

const FIRST: Record<string, Reason> = {
  '005930': { text: '메모리 가격이 오르면 이익이 늘 것으로 봄. 자사주 소각도 기대.', goal: '장기 보유', tags: ['실적 성장', '주주환원'], at: '10.14' },
  '000660': { text: 'HBM 수요가 실적을 끌어올릴 것', goal: '장기 보유', tags: ['실적 성장', '업황·테마'], at: '10.02' },
  '373220': { text: '전기차 수요가 계속 늘 것', goal: '장기 보유', tags: ['업황·테마'], at: '11.05' },
  '035420': { text: 'AI 검색이 새 성장 동력이 될 것', goal: '단기 매매', tags: ['업황·테마'], at: '11.12' },
}

export type Verdict = '사라짐' | '강해짐' | '유지'
export type Evidence = [kind: '공시' | '기사', title: string, date: string, body: string]
export type Check = { verdict: Verdict; say: string; evidence: Evidence[] }

const CHECKS: Record<string, Check> = {
  '005930': {
    verdict: '강해짐',
    say: '적어 둔 이유와 같은 방향의 공시가 있어요.',
    evidence: [
      ['공시', '자기주식 취득 결정', '12.01', '보통주 자사주를 사들이겠다고 공시했어요. 취득 기간과 금액은 원문에서 확인할 수 있어요.'],
      ['기사', '차세대 HBM 공급 계약 체결 보도', '12.22', '회사가 공시로 확인한 내용은 아직 아니에요.'],
    ],
  },
  '000660': {
    verdict: '강해짐',
    say: '적어 둔 이유와 같은 방향의 소식이 있어요.',
    evidence: [['기사', '메모리 가격 상승이 이어진다는 전망', '12.18', '여러 매체가 데이터센터용 메모리 수요가 늘고 있다고 전했어요.']],
  },
  '373220': {
    verdict: '유지',
    say: '반대 방향 보도가 있지만, 이유를 뒤집는 확정 공시는 없어요.',
    evidence: [['기사', '전기차 수요 둔화 우려', '12.15', '올해 4분기 전기차 판매가 기대에 못 미칠 수 있다는 보도예요.']],
  },
  '035420': {
    verdict: '유지',
    say: '관련 소식은 있지만 이유를 바꿀 내용은 아니에요.',
    evidence: [['기사', 'AI 검색 서비스 개편 발표', '12.10', '검색 화면에 AI 요약을 더하겠다는 발표예요.']],
  },
}

export const checkOf = (symbol: string): Check => CHECKS[symbol] ?? { verdict: '유지', say: '이유와 관련된 새 뉴스·공시가 없어요.', evidence: [] }

export function parseReasons(saved: unknown): Reasons {
  const value = asRecord(saved)
  const alerts = asRecord(value.alerts) as Reasons['alerts']
  if (!value.list) return { list: FIRST, alerts }
  const list: Reasons['list'] = {}
  for (const [symbol, item] of Object.entries(asRecord(value.list))) {
    const { text, goal, tags, at } = asRecord(item)
    if (typeof text === 'string' && typeof goal === 'string' && Array.isArray(tags) && typeof at === 'string')
      list[symbol] = { text, goal, tags: tags.filter((tag): tag is string => typeof tag === 'string'), at }
  }
  return { list, alerts }
}

const store = createStore('jay.reasons', parseReasons)

export const useReasons = store.use

export type Draft = { goal: string; tags: string[]; text: string }

/** 적는 칸의 처음 값. 태그로만 적은 이유는 글 칸을 비워 둔다 */
export function draftOf(reason: Reason | undefined): Draft {
  if (!reason) return { goal: GOALS[0], tags: [], text: '' }
  return { goal: reason.goal, tags: reason.tags, text: reason.text === reason.tags.join(', ') ? '' : reason.text }
}

/** 고른 것과 적은 것을 저장한다. 다 비우면 지우고, 처음부터 아무것도 없으면 저장하지 않는다 */
export function saveReason(symbol: string, draft: Draft, at: string): boolean {
  const { list, alerts } = store.get()
  const text = draft.text.trim()
  if (!text && !draft.tags.length && !list[symbol]) return false
  const next = { ...list }
  if (text || draft.tags.length) next[symbol] = { text: text || draft.tags.join(', '), goal: draft.goal, tags: draft.tags, at }
  else delete next[symbol]
  store.set({ list: next, alerts })
  return true
}

export function setReasonAlerts(symbols: string[], on: boolean) {
  const { list, alerts } = store.get()
  store.set({ list, alerts: { ...alerts, ...Object.fromEntries(symbols.map((symbol) => [symbol, on])) } })
}
