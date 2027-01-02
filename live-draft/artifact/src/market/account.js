// 내 계좌의 모양과 주문 칸의 셈. 잔고와 주문은 백엔드가 준 것만 담음 (app/bank.js)
// export interface Order { id, no, code, side: 'buy' | 'sell', kind, price, qty, left, state, day, time, fills: { price, qty, time, day }[], from, venue, lid, can, mine, why?, pending? }
// state: 대기, 체결, 취소, 거절, 확인 중(보냈는데 답이 없어서 접수됐는지 모르는 주문)
const kst = () => new Date(Date.now() + 9 * 3_600_000).toISOString();
export const today = () => kst().slice(0, 10);
export const nowTime = () => kst().slice(11, 19);
export const emptyAccount = () => ({ cash: 0, holdings: {}, orders: [], memos: {}, stopped: false });

/* 취소를 보낸 주문. 답이 올 때까지 원래대로 살아 있어서 그사이 체결될 수 있음 */
export const leaving = (a, id) => ({ ...a, orders: a.orders.map((o) => (o.id === id && o.state === '대기' && !o.pending ? { ...o, pending: { what: 'cancel' } } : o)) });

/* 이 주문이 다 체결되면 평균 단가와 손익이 어떻게 되는지. 수수료와 세금은 빼지 않음 */
export function after(h, { side, price, qty }, now) {
  const have = h?.qty ?? 0, avg0 = h?.avg ?? 0, rate = (avg) => (avg ? (now / avg - 1) * 100 : 0);
  if (side === 'sell') return { qty: Math.max(0, have - qty), avg: avg0, now: (now - avg0) * have, nowPct: rate(avg0), got: (price - avg0) * qty };
  const all = have + qty, avg = all ? (avg0 * have + price * qty) / all : 0;
  return { qty: all, avg, now: (now - avg0) * have, nowPct: rate(avg0), then: (now - avg) * all, thenPct: rate(avg) };
}
/* 평균 단가를 target까지 낮추는 데 필요한 수량 = 보유 수량 × (평균 − 목표) ÷ (목표 − 주문 가격) */
export const toAverage = (h, price, target) => (price >= h.avg || target >= h.avg || target <= price ? null : Math.ceil((h.qty * (h.avg - target)) / (target - price)));
