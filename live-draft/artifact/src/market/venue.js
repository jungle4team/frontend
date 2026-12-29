// KRX·NXT·통합. NXT와 통합은 KRX 예시 값에서 만들어 냄.
// 지금 가격은 셋 다 같고(주문 칸과 어긋나지 않게), 거래량과 호가 잔량, 지난 봉의 꼬리가 다름
import { isUS, sym } from './symbols.js';

export const VENUES = ['KRX', 'NXT', '통합'];
/* 여기의 NXT와 통합은 지어낸 값이라, 실제 시세를 쓸 때는 끄고 KRX만 보여 줌 */
export const venues = { on: true };
/* NXT에서 사고팔 수 없는 해외 종목과 ETF는 KRX만 */
export const hasVenues = code => venues.on && !isUS(code) && sym(code).sector !== 'ETF';

const noise = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x) }; // 값이 같으면 늘 같은 0~1
const share = n => 0.2 + noise(n) * 0.6; // NXT의 거래가 KRX의 몇 배인지
const mix = (krx, nxt, venue) => venue === 'NXT' ? nxt : krx + nxt;

export function venueBar(b, venue, tick) {
  if (venue === 'KRX' || !b) return b;
  const volume = mix(b.volume, Math.round(b.volume * share(b.time / 60_000)), venue);
  if (venue === '통합') return { ...b, volume };
  const step = noise(b.time / 60_000 + 7) < 0.5 ? tick : 0; // NXT는 거래가 적어 꼬리가 한 호가 짧기도 함
  return { ...b, high: Math.max(b.open, b.close, b.high - step), low: Math.min(b.open, b.close, b.low + step), volume };
}
export const venueQty = (price, qty, venue) => venue === 'KRX' ? qty : mix(qty, Math.max(1, Math.round(qty * share(price))), venue);
export function venueBook(book, venue) {
  if (venue === 'KRX') return book;
  const side = L => L.map(r => ({ ...r, qty: venueQty(r.price, r.qty, venue) }));
  return { ...book, asks: side(book.asks), bids: side(book.bids) };
}
/* NXT 체결은 그중 일부만 */
export const venuePrints = (L, venue) => venue === 'NXT' ? L.filter(p => noise(p.id) < 0.45) : L;
/* 그날의 누적 거래량 */
export const venueVolume = (volume, venue, day) => venue === 'KRX' ? volume : mix(volume, Math.round(volume * share(day / 60_000)), venue);
