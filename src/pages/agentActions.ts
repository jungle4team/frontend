// AI의 action.type마다 화면에서 할 일을 건다. 새 동작(차트 변경, 화면 이동)은 여기에 더한다
import { holdPending, registerAction } from '../features/agent/actions'
import { cancelAgentDraft, onUserReview, orderWriting, readOrderParams, startOrderReview, userReviewing } from '../features/order/review'
import { findStock } from '../features/stock/catalog'
import { goPage } from './routes'
import { rememberStockView, setOrderFill, stockView } from './stockView'

/** 몇 번째 요청인지. 종목 이름을 묻는 사이에 새 말이 왔으면 옛 요청은 화면을 바꾸지 않는다 */
let turn = 0

/** 그 종목의 상세 창을 열어 주문 칸을 채우고 확인 창까지 띄운다. 주문은 사람이 확인 창에서 누른다 */
registerAction('open_order_review', async (raw, { transcript }) => {
  const params = readOrderParams(raw)
  if (!params) return '주문 조건을 읽지 못해 주문 확인을 열지 않았어요.'
  const { symbol, side, quantity, limitPrice } = params
  const mine = ++turn
  const name = await findStock(symbol)
  if (mine !== turn) return '새 요청이 있어 앞의 주문 확인은 멈췄어요.'
  if (!name) return '종목을 찾지 못해 주문 확인을 열지 않았어요.'
  // 종목과 입력값을 바꾸기 전에 본다. 사람이 확인하던 주문이 AI 답으로 바뀌면 안 된다
  if (userReviewing()) return '직접 주문을 확인하는 중이라 말씀하신 주문은 열지 않았어요. 확인을 마친 뒤 다시 말씀해 주세요.'
  // AI는 거래소를 정하지 않는다. 사람이 보던 시장으로 내고, 통합 시세로는 주문할 수 없어 KRX를 연다
  const venue = stockView().venue === 'NXT' ? 'NXT' : 'KRX'
  // 시장가는 지정가 칸에 담지 않는다. 현재가를 넣은 지정가 주문으로 바뀌지 않게 한다
  if (limitPrice !== null) {
    if (orderWriting()) return '주문 칸에 직접 적던 주문이 있어 바꾸지 않았어요. 그 주문을 마치거나 종목 창을 닫은 뒤 다시 말씀해 주세요.'
    // 종목을 먼저 바꿔야 상세 창이 새로 담은 값을 버리지 않는다
    rememberStockView({ symbol, venue })
    setOrderFill({ symbol, side, quantity, limitPrice })
    goPage('stock')
  }
  const result = await startOrderReview({ ...params, venue }, name, transcript)
  return result.ok ? null : result.message
  // 초안을 만드는 중에 새 말을 하면 옛 조건의 확인 창을 띄우지 않는다
}, () => {
  turn++
  cancelAgentDraft()
})

// 직접 주문 확인을 시작하면, 늦게 온 AI 답이 보던 종목과 조건을 바꾸지 못하게 한다
onUserReview(() => holdPending('open_order_review', '직접 주문을 확인하셔서, 앞에서 말한 주문은 열지 않았어요.'))
