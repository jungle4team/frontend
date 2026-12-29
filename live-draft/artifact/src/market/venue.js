// KRX·NXT·통합. 예시 시세에서는 NXT와 통합을 KRX 예시 값에서 만들어 냄. 실제 시세(venues.real)에서는 증권사가 준 값을 그대로 씀.
// 지금 가격은 셋 다 같고(주문 칸과 어긋나지 않게), 거래량과 호가 잔량, 지난 봉의 꼬리가 다름
import { isUS, sym } from './symbols.js';
import { longOf } from '../chart/frames.js';

export const VENUES = ['KRX', 'NXT', '통합'];
export const venues = { real: false };
/* 차트에 넣는 봉 주기. 실제 NXT와 통합의 분봉은 8시부터 20시까지라 칸을 길게 나눔 */
export const frameOf = (f, venue) => venues.real && venue !== 'KRX' ? longOf(f) : f;
/* NXT에서 사고팔 수 없는 해외 종목과 ETF는 KRX만 */
export const hasVenues = code => !isUS(code) && sym(code).sector !== 'ETF';

const noise = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x) }; // 값이 같으면 늘 같은 0~1
const share = n => 0.2 + noise(n) * 0.6; // NXT의 거래가 KRX의 몇 배인지
const mix = (krx, nxt, venue) => venue === 'NXT' ? nxt : krx + nxt;

export function venueBar(b, venue, tick) {
  if (venues.real || venue === 'KRX' || !b) return b;
  const volume = mix(b.volume, Math.round(b.volume * share(b.time / 60_000)), venue);
  if (venue === '통합') return { ...b, volume };
  const step = noise(b.time / 60_000 + 7) < 0.5 ? tick : 0; // NXT는 거래가 적어 꼬리가 한 호가 짧기도 함
  return { ...b, high: Math.max(b.open, b.close, b.high - step), low: Math.min(b.open, b.close, b.low + step), volume };
}
export const venueQty = (price, qty, venue) => venues.real || venue === 'KRX' ? qty : mix(qty, Math.max(1, Math.round(qty * share(price))), venue);
export function venueBook(book, venue) {
  if (venues.real || venue === 'KRX') return book;
  const side = L => L.map(r => ({ ...r, qty: venueQty(r.price, r.qty, venue) }));
  return { ...book, asks: side(book.asks), bids: side(book.bids) };
}
/* NXT 체결은 그중 일부만 */
export const venuePrints = (L, venue) => !venues.real && venue === 'NXT' ? L.filter(p => noise(p.id) < 0.45) : L;
/* 그날의 누적 거래량 */
export const venueVolume = (volume, venue, day) => venues.real || venue === 'KRX' ? volume : mix(volume, Math.round(volume * share(day / 60_000)), venue);
