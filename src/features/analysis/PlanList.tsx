// 내 계좌의 잔고·주문에 뜨는 주문 초안 목록. 초안이 있을 때만 보인다
import { formatNumber } from '../../shared/format'
import '../account/account.css'
import { SIDE_LABEL } from '../order/rules'
import { STOCKS } from '../stock/mock'
import './PlanList.css'
import { removePlan, usePlans, type Plan } from './plans'

export function PlanList({ onUse }: { onUse: (plan: Plan) => void }) {
  const plans = usePlans()
  if (!plans.length) return null
  return (
    // 말로 조작하는 에이전트가 초안을 담거나 지우지 못한다
    <section className="account-panel" aria-labelledby="plans-title" data-agent="off-limits">
      <header>
        <h2 id="plans-title">주문 초안</h2>
        <span className="sub">아직 주문이 아니에요</span>
      </header>
      <ul className="plan-list">
        {plans.map((plan) => {
          const stock = STOCKS.find((item) => item.symbol === plan.symbol)
          const name = stock?.name ?? plan.symbol
          return (
            <li key={plan.id}>
              <b className={plan.side === 'BUY' ? 'up' : 'dn'}>{SIDE_LABEL[plan.side]}</b>
              <span>{name}</span>
              <span className="sub">
                {formatNumber(plan.quantity)}주, 만들 때 가격 {formatNumber(plan.price)}원
              </span>
              <span className="plan-buttons">
                <button type="button" disabled={!stock} onClick={() => onUse(plan)} aria-label={`${name} ${SIDE_LABEL[plan.side]} 초안을 주문 칸에 담기`}>
                  주문 칸에 담기
                </button>
                <button type="button" onClick={() => removePlan(plan.id)} aria-label={`${name} ${SIDE_LABEL[plan.side]} 초안 지우기`}>
                  지우기
                </button>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
