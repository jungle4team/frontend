// 내 계좌에서 보던 세부 탭. 다른 메뉴에 갔다 와도 남는다
export const ACCOUNT_TABS = [
  { value: 'balance', label: '잔고·주문', hint: '' },
  { value: 'report', label: '성과 리포트', hint: '지난 기간에 팔아서 얼마를 벌었는지' },
] as const

export type AccountTab = (typeof ACCOUNT_TABS)[number]['value']

let remembered: AccountTab = 'balance'

export const accountTab = () => remembered

export function rememberAccountTab(tab: AccountTab) {
  remembered = tab
}
