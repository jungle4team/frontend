// 내 계좌에서 보던 세부 탭. 다른 메뉴에 갔다 와도 남는다
import { createStore } from '../shared/store'

export const ACCOUNT_TABS = [
  { value: 'balance', label: '잔고·주문', hint: '' },
  { value: 'report', label: '성과 리포트', hint: '지난 기간에 팔아서 얼마를 벌었는지' },
  { value: 'portfolio', label: '포트폴리오 점검', hint: '지금 계좌의 구성과 위험, 산 이유가 아직 맞는지' },
  { value: 'log', label: '행동 로그', hint: '지금까지의 내 행동, 나는 어떻게 투자하는 사람인지' },
] as const

export type AccountTab = (typeof ACCOUNT_TABS)[number]['value']

const remembered = createStore<AccountTab>(() => 'balance')

export const accountTab = remembered.get
export const subscribeAccountTab = remembered.subscribe
export const rememberAccountTab = remembered.set
