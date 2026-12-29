// 실전 주문의 상태를 다시 읽는 길 하나. '상태 확인' 단추와 체결 알림이 함께 쓴다
import { findLive } from './live'
import { applyLookup, currentOrders, isWorking } from './tracked'

const running = new Map<string, Promise<boolean>>()
/** 읽는 동안 또 부른 주문. 끝난 뒤 한 번 더 읽는다 */
const again = new Set<string>()

async function read(id: string): Promise<boolean> {
  let ok = true
  do {
    again.delete(id)
    const held = currentOrders().find((item) => item.view.id === id)
    if (!held?.view.live) break
    const found = await findLive(held.view).catch(() => null)
    ok = found !== null
    if (found) applyLookup(id, found)
  } while (again.has(id))
  return ok
}

/** 주문을 보내지 않는다. 못 읽었으면 false */
export function refreshLive(id: string): Promise<boolean> {
  const active = running.get(id)
  if (active) {
    again.add(id)
    return active
  }
  const run = read(id).finally(() => running.delete(id))
  running.set(id, run)
  return run
}

/** 다시 붙었을 때. 끝나지 않았거나 접수 여부를 모르는 주문을 모두 다시 읽는다 */
export function refreshUnfinished(accountId: number) {
  for (const order of currentOrders()) {
    if (order.view.live?.accountId === accountId && (isWorking(order) || order.check === 'unknown')) void refreshLive(order.view.id)
  }
}
