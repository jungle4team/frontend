// 대화창이 읽고 바꿀 수 있는 것. 주문은 칸에 처음 값을 채우는 것만 된다
import type { OrderFill } from '../order/types'
import type { ThemeMode } from '../../shared/ui/theme'
import type { AccountData } from '../account/live'
import type { ChartSettings } from '../chart/settings'
import type { MinuteFrame } from '../market/view'

export type Screen = 'home' | 'account' | 'briefing' | 'my' | 'settings' | 'mypage' | 'stock'

export type View = {
  screen: Screen
  /** 종목 상세 창이 떠 있을 때 그 뒤에 남아 있는 화면 */
  under: Screen
  accountTab: 'balance' | 'report' | 'portfolio' | 'log'
  symbol: string
  /** 상세 창이 두 종목 보기일 때의 오른쪽 종목. 있으면 "이거"가 어느 쪽인지 알 수 없다 */
  pair?: string
  /** 분·시간봉은 대화창이 고르지는 못하지만, 지금 값과 되돌릴 값으로는 알아야 한다 */
  frame: 'day' | 'week' | 'month' | MinuteFrame
  chart: ChartSettings
  theme: ThemeMode
  watch: string[]
  /** 로그인한 사람의 계좌. 없으면 예시 계좌로 답한다 */
  account?: AccountData
}

/** 화면 쪽(pages)이 만들어 넘겨 준다 */
export type Controls = {
  read: () => View
  apply: (change: Partial<View>) => void
  /** 상세 창의 주문 칸을 채운다. 보내지는 않는다 */
  fill: (order: OrderFill) => void
}

/** 답에 붙는 단추. apply는 그 화면 값으로, ask는 다시 물어보고, undo·redo는 AI가 바꾼 것을 되돌린다 */
export type Action = { label: string } & (
  | { kind: 'apply'; change: Partial<View> }
  | { kind: 'ask'; text: string }
  | { kind: 'undo' }
  | { kind: 'redo' }
)

export type Row = [label: string, value: string, tone?: 'up' | 'dn' | '']

export type Reply = {
  text: string
  rows?: Row[]
  note?: string
  actions?: Action[]
  failed?: boolean
  /** 실계좌 값이 담긴 답. 브라우저에 저장하지 않는다 */
  personal?: boolean
}

export type Message = Reply & { me?: boolean }

/** symbol은 상세 창을 보며 시작한 대화에만 적는다 */
export type Chat = { id: string; at: number; symbol?: string; messages: Message[] }
