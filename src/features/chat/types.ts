// 대화창이 읽고 바꿀 수 있는 것. 주문에 관한 것은 하나도 없다
import type { ThemeMode } from '../../shared/ui/theme'
import type { AccountData } from '../account/live'
import type { ChartSettings } from '../chart/settings'
import type { Selection } from '../market/types'
import type { MinuteFrame } from '../market/view'
import type { Quote } from '../stock/quotes'

export type Screen = 'home' | 'briefing' | 'account' | 'my' | 'settings' | 'mypage' | 'stock'

export type View = {
  screen: Screen
  /** 종목 상세 창이 떠 있을 때 그 뒤에 남아 있는 화면 */
  under: Screen
  isPair: boolean
  /** 창을 닫아도 남는 오른쪽 차트 설정. 되돌릴 때도 사용한다. */
  pair?: Selection & { frame?: MinuteFrame }
  symbol: string
  /** 분·시간봉은 대화창이 고르지는 못하지만, 지금 값과 되돌릴 값으로는 알아야 한다 */
  frame: 'day' | 'week' | 'month' | MinuteFrame
  chart: ChartSettings
  theme: ThemeMode
  watch: string[]
  /** 로그인한 사람의 계좌 */
  account?: AccountData
  /** false면 관심 종목을 아직 서버에서 받지 못했다 */
  watchReady?: boolean
  /** 화면이 마지막으로 받은 현재가와 받은 시각. 받은 적이 없으면 undefined */
  quoteOf?: (symbol: string) => { at: number; quote: Quote } | undefined
}

/** 화면 쪽(pages)이 만들어 넘겨 준다 */
export type Controls = { read: () => View; apply: (change: Partial<View>) => void }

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
  /** AI가 되물은 말. 다음 말은 AI에게 보낸다 */
  asks?: boolean
}

/** pending은 AI의 답을 기다리는 자리이고, 값은 요청 id다 */
export type Message = Reply & { me?: boolean; pending?: string }

/** symbol은 상세 창을 보며 시작한 대화에만 적는다 */
export type Chat = { id: string; at: number; symbol?: string; messages: Message[] }
