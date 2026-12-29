import { isUS, sym } from './symbols.js';
import { isOpenDay } from './calendar.js';
import { limitsOf, snap, tickOf } from './sample.js';

// export type Side = 'buy' | 'sell';
export const KINDS = ['지정가', '시장가', '조건부 지정가', '예약 주문'];
// export type Kind = (typeof KINDS)[number];
export const TIFS = ['없음', 'IOC', 'FOK'];
// export type Tif = (typeof TIFS)[number]; // IOC: 바로 되는 만큼만 사고 나머지 취소, FOK: 전부 안 되면 취소
// export type State = '대기' | '예약' | '체결' | '취소' | '거절' | '만료' | '확인 중' | '접수 안 됨'; // 확인 중: 보냈는데 답이 없어서 접수됐는지 모르는 주문
// export interface When { op: '이상' | '이하'; price: number; }
// export interface Spec { code: string; side: Side; kind: Kind; tif: Tif; price: number; qty: number; when?: When; until?: string; memo?: string; } // until은 예약이 끝나는 날 (2026-12-31)
// export interface Fill { price: number; qty: number; time: string; day?: string; }
// 보냈는데 답이 아직 없는 고치기나 취소. 주문은 답이 올 때까지 원래대로 살아 있어서 그사이 체결되거나 나갈 수 있음.
// state는 보낼 때의 상태, 고치기의 qty는 이미 체결된 것까지 합친 새 수량
// export type Change = { what: 'cancel' } | { what: 'amend'; price: number; qty: number; when?: When; until?: string };
// export type Pending = Change & { state: State };
// at은 낸 시각(ms), fee는 지금까지 낸 수수료와 세금, hold는 잠깐 멈춰 둔 예약
// pnl은 팔아서 확정한 차익(수수료와 세금을 빼기 전, 그 나라 돈), from은 주문한 곳 (없으면 앱, 조건이 있으면 예약)
// export interface Order extends Spec { id: number; left: number; state: State; day: string; time: string; fills: Fill[]; why?: string; at?: number; fee?: number; hold?: boolean; pending?: Pending; pnl?: number; from?: '앱' | '예약' | '외부'; }
// 지금 장이 열려 있는지, 닫혀 있으면 다음에 여는 때
// export interface Now { open: boolean; next: string; }
// export interface Holding { qty: number; avg: number; }
// export interface Limits { per: number; count: number; loss: number; weight: number; }
// export interface Account { cash: number; usd: number; holdings: Record<string, Holding>; orders: Order[]; nextId: number; loss: number; day: string; stopped: boolean; limits: Limits; memos: Record<string, string>; seeded?: boolean; } // seeded: 예시 매매 내역을 이미 넣었는지

const kst = () => new Date(Date.now() + 9 * 3_600_000).toISOString();
export const today = () => kst().slice(0, 10);
export const nowTime = () => kst().slice(11, 19);

const past = (id, code, side, qty, price, time, state, more = {}) => ({
  id, code, side, kind: '지정가', tif: '없음', price, qty, left: state === '체결' ? 0 : qty, state, day: today(), time, fills: state === '체결' ? [{ price, qty, time }] : [], ...more,
});
// 거래일로 n일 뒤의 날짜
export const dayAfter = (day, n) => { let t = Date.parse(day); while (n > 0) { t += 86_400_000; if (isOpenDay(t)) n--; } return new Date(t).toISOString().slice(0, 10); };
// 거래일로 n일 전의 날짜
export const dayAgo = (n) => { let t = Date.now() + 9 * 3_600_000; t -= t % 86_400_000; while (n > 0 || !isOpenDay(t)) { t -= 86_400_000; if (isOpenDay(t)) n--; } return new Date(t).toISOString().slice(0, 10); };
const long = (id, code, side, qty, price, time, n) => { const day = dayAgo(n); return { ...past(id, code, side, qty, price, time, '체결'), day, fee: feeOf(code, price * qty, side), fills: [{ price, qty, time, day }] }; };
export const startAccount = () => ({
  cash: 2_312_000, usd: 1_250, nextId: 10, loss: 0, day: today(), stopped: false, // 10번 아래는 예시 주문이 씀
  holdings: { '005930': { qty: 40, avg: 68900 }, '000660': { qty: 12, avg: 178000 }, '373220': { qty: 4, avg: 330000 }, '035420': { qty: 6, avg: 205000 }, '035720': { qty: 20, avg: 41200 }, '033780': { qty: 5, avg: 119000 }, '105560': { qty: 6, avg: 88200 }, '017670': { qty: 10, avg: 54800 }, '015760': { qty: 20, avg: 29300 }, '000100': { qty: 4, avg: 134000 }, '900001': { qty: 30, avg: 9100 }, NVDA: { qty: 3, avg: 121.4 } },
  orders: [
    past(4, '035420', 'buy', 30, 198000, '10:02:11', '거절', { why: '주문 한 건의 상한을 넘었어요.' }),
    past(3, '035720', 'sell', 5, 40400, '09:44:05', '대기'),
    past(2, '005930', 'sell', 20, 76000, '09:33:40', '예약', { kind: '예약 주문', when: { op: '이상', price: 76000 } }),
    past(1, '005930', 'buy', 10, 71100, '09:31:27', '체결', { fee: 107 }),
    { ...long(9, '005930', 'sell', 3, 71300, '10:41:07', 2), pnl: 7200 }, // 아직 돈이 안 들어온 판 거래 (정산 예정에 보임)
    { ...long(5, '005930', 'sell', 10, 69800, '10:14:22', 7), pnl: 9000 },
    long(6, '005930', 'buy', 20, 69300, '14:02:51', 20),
    long(7, '000660', 'buy', 12, 178000, '11:27:09', 45),
    long(8, '005930', 'buy', 20, 67000, '09:38:16', 70),
  ],
  limits: { per: 1_000_000, count: 10, loss: 50_000, weight: 30 },
  memos: { '005930': '메모리 가격이 오르면 이익이 늘 것으로 봄. 자사주 소각도 기대.' },
});

// 실제 시세로 시작하는 가상 계좌. 두 달 전 종가에 샀다고 치고, 종목마다 정한 금액만큼 담음
const BASKET = [['005930', 2_800_000], ['000660', 2_300_000], ['373220', 1_200_000], ['035420', 1_100_000], ['035720', 700_000], ['033780', 600_000], ['105560', 600_000], ['017670', 500_000], ['015760', 500_000], ['000100', 400_000]];
export const BASKET_CODES = [...BASKET.map((x) => x[0]), 'NVDA'];
export const emptyAccount = () => ({ ...startAccount(), cash: 2_312_000, usd: 1_250, nextId: 1, holdings: {}, orders: [], memos: {} });
export function fillBasket(a, ago) {
  const holdings = { ...a.holdings };
  for (const [code, amount] of BASKET) { const p = ago(code); if (p > 0 && !holdings[code]) holdings[code] = { qty: Math.max(1, Math.round(amount / p)), avg: p }; }
  const us = ago('NVDA');
  if (us > 0 && !holdings.NVDA) holdings.NVDA = { qty: 3, avg: us };
  return { ...a, holdings };
}

// 가상 계좌를 만들 때 담은 종목은 산 기록이 없음. 그날 종가에 산 것으로 기록을 남겨서 차트에 표시할 수 있게 함
export const recall = (a, code, day) => {
  const h = a.holdings[code];
  if (!h || a.orders.some((o) => o.code === code && o.fills.length)) return a;
  const o = { ...past(a.nextId, code, 'buy', h.qty, h.avg, '15:30:00', '체결'), day, fills: [{ price: h.avg, qty: h.qty, time: '15:30:00', day }] };
  return { ...a, nextId: a.nextId + 1, orders: [...a.orders, o] };
};

// 시안에서 지난 매매 내역과 실현손익을 볼 수 있게 하는 예시 기록. 산 기록이 없는 보유 종목에는 40거래일 전에 산 기록을,
// 그보다 앞에는 이미 다 판 거래를 몇 개 넣음. ago는 거래일로 back일 전의 날짜와 종가를 알려 줌. 돈과 주식은 바꾸지 않고, 한 번만 넣음
export function withHistory(a, ago) {
  if (a.seeded) return a;
  let id = a.nextId;
  const add = [];
  const done = (code, side, qty, price, day, time, more = {}) =>
    add.push({ ...past(id++, code, side, qty, price, time, '체결'), day, fee: feeOf(code, price * qty, side), fills: [{ price, qty, time, day }], ...more });
  for (const [code, h] of Object.entries(a.holdings)) {
    if (a.orders.some((o) => o.code === code && o.fills.length && o.ago === undefined)) continue; // 뒤에 덧붙인 예시 주문은 세지 않음
    const at = ago(code, 40);
    if (at) done(code, 'buy', h.qty, h.avg, at.day, '15:30:00');
  }
  for (const [code, qty, bought, sold, from] of [['005930', 5, 90, 78, '예약'], ['035420', 2, 66, 48, '앱'], ['000660', 1, 84, 60, '외부']]) {
    const b = ago(code, bought), s = ago(code, sold);
    if (!b || !s) continue;
    done(code, 'buy', qty, b.price, b.day, '10:12:05', { from });
    done(code, 'sell', qty, s.price, s.day, '13:41:30', { from, pnl: (s.price - b.price) * qty });
  }
  return { ...a, seeded: add.length > 0, nextId: id, orders: [...a.orders, ...add] };
}

// 내 분석의 리포트를 볼 수 있게 최근 넉 달에 사고판 예시를 더함. 삼성전자 차트가 표시로 가득 차지 않게 다른 종목만 씀. 돈과 주식은 바꾸지 않고 한 번만
const MORE_TRADES = [['005380', 86, 81], ['000270', 79, 73], ['055550', 76, 69], ['068270', 71, 66], ['012450', 64, 57], ['035720', 58, 52], ['105560', 55, 50], ['005380', 47, 43], ['033780', 44, 37], ['000270', 41, 36], ['012450', 38, 31], ['068270', 33, 27], ['055550', 30, 24], ['017670', 27, 22], ['005380', 24, 17], ['015760', 21, 16], ['012450', 18, 12], ['000270', 15, 10], ['035720', 12, 9], ['105560', 9, 6], ['068270', 7, 3], ['055550', 5, 1]];
export function withTrades(a, ago) {
  if (a.traded || !a.orders.some((o) => o.fills.length)) return a;
  let id = a.nextId;
  const add = [];
  const done = (code, side, qty, price, day, time, more = {}) =>
    add.push({ ...past(id++, code, side, qty, price, time, '체결'), day, fee: feeOf(code, price * qty, side), fills: [{ price, qty, time, day }], ...more });
  MORE_TRADES.forEach(([code, bought, sold], i) => {
    const b = ago(code, bought), s = ago(code, sold);
    if (!b || !s) return;
    const qty = Math.max(1, Math.round(6e5 / b.price)), from = ['앱', '예약', '앱', '외부'][i % 4];
    done(code, 'buy', qty, b.price, b.day, i % 4 ? '10:05:00' : '09:12:00', { from });
    done(code, 'sell', qty, s.price, s.day, '13:20:00', { from, pnl: (s.price - b.price) * qty });
  });
  return { ...a, traded: true, nextId: id, orders: [...a.orders, ...add] };
}

// 구매 이유 예시. 직접 적어 둔 글은 그대로 두고 한 번만
const WHY = {
  '005930': ['', '장기 보유', ['실적 성장', '주주환원'], '10.14'],
  '000660': ['HBM 수요가 실적을 끌어올릴 것', '장기 보유', ['실적 성장', '업황·테마'], '10.02'],
  '373220': ['전기차 수요가 계속 늘 것', '장기 보유', ['업황·테마'], '11.05'],
  '035420': ['AI 검색이 새 성장 동력이 될 것', '단기 매매', ['업황·테마'], '11.12'],
  '900001': ['새 공장 증설로 매출이 늘 것', '단기 매매', ['실적 성장'], '11.27'],
};
function withWhy(a) {
  if (a.why) return a;
  const why = {}, memos = { ...a.memos };
  for (const [code, [text, goal, tags, at]] of Object.entries(WHY)) if (a.holdings[code]) { why[code] = { goal, tags, at }; if (text && !memos[code]) memos[code] = text; }
  return { ...a, why, memos };
}

// 예약 주문과 주문 내역 칸을 채우는 예시 주문. 날짜는 거래일로 몇 번 앞인지(ago)로 적고, 예약이 끝나는 날은 keep으로 적음(음수면 지난 날).
// 번호는 사람이 낸 주문과 겹치지 않게 1001부터
const made = (id, code, side, qty, price, time, ago, state, more = {}) => ({ ...past(id, code, side, qty, price, time, state, more), ago });
const booked = (id, code, side, qty, price, op, at, time, ago, keep, more = {}) =>
  made(id, code, side, qty, price, time, ago, '예약', { kind: '예약 주문', when: { op, price: at }, keep, ...more });
const DEMO = () => [
  made(1001, '033780', 'sell', 1, 127500, '09:00:04', 0, '체결', { from: '예약', fee: feeOf('033780', 127500, 'sell'), pnl: 8500 }),
  made(1002, '017670', 'buy', 2, 56800, '10:12:33', 0, '체결', { from: '외부', fee: feeOf('017670', 113600, 'buy') }),
  made(1003, '015760', 'buy', 10, 27600, '10:26:10', 0, '대기', { left: 6, fills: [{ price: 27600, qty: 4, time: '10:31:52' }], fee: feeOf('015760', 110400, 'buy') }),
  made(1004, '000100', 'buy', 5, 125000, '10:40:05', 0, '취소', { why: '직접 취소했어요.' }),
  booked(1005, '000660', 'buy', 2, 170500, '이하', 170000, '14:20:00', 1, 15),
  booked(1006, 'NVDA', 'sell', 1, 150, '이상', 150, '22:41:00', 2, 20, { hold: true }),
  booked(1007, '035720', 'buy', 10, 36000, '이하', 36000, '09:05:00', 5, -1, { state: '만료', why: '유효기간이 끝난 예약이에요.' }),
  made(1008, '035420', 'buy', 1, 197000, '13:05:40', 1, '체결', { fee: feeOf('035420', 197000, 'buy') }),
  made(1009, '035720', 'sell', 5, 41000, '10:20:15', 1, '만료', { why: '장이 끝나서 남은 5주는 없어졌어요.' }),
  made(1010, '105560', 'buy', 1, 95500, '11:02:27', 3, '체결', { fee: feeOf('105560', 95500, 'buy') }),
  made(1011, '005930', 'sell', 2, 70900, '09:12:08', 4, '체결', { from: '예약', fee: feeOf('005930', 141800, 'sell'), pnl: 4000 }),
];
// 저장해 둔 계좌에도 한 번만 덧붙이고, 날짜는 열 때마다 오늘을 기준으로 다시 매겨서 '오늘' 칸이 비지 않게 함. 돈과 주식은 바꾸지 않음
export function withDemo(a) {
  const have = new Set(a.orders.map((o) => o.id));
  const list = a.demo ? a.orders : [...a.orders, ...DEMO().filter((o) => !have.has(o.id))];
  const redate = (o) => {
    const ago = o.ago ?? (o.id <= 4 ? 0 : undefined); // 1~4번은 처음부터 '오늘' 주문으로 넣은 예시
    if (ago === undefined) return o;
    const day = ago ? dayAgo(ago) : today();
    const until = o.keep === undefined ? o.until : o.keep < 0 ? dayAgo(-o.keep) : dayAfter(today(), o.keep);
    return { ...o, day, fills: o.fills.map((f) => ({ ...f, day })), ...(until && { until }) };
  };
  return withWhy({ ...a, demo: true, orders: list.map(redate) });
}

// 수수료 약 0.015%, 팔 때 세금 0.20% (2026년부터. 코스피는 거래세 0.05%와 농어촌특별세 0.15%, 코스닥은 거래세 0.20%). ETF는 거래세가 없음
const SELL_TAX = 0.002;
export const feeOf = (code, amount, side) => (isUS(code) ? amount * 0.0025 : Math.round(amount * 0.00015) + (side === 'sell' && sym(code).sector !== 'ETF' ? Math.floor(amount * SELL_TAX) : 0));
// 수수료와 세금을 나눠서
export const costsOf = (code, amount, side) => {
  const all = feeOf(code, amount, side), fee = isUS(code) ? all : Math.round(amount * 0.00015);
  return [fee, all - fee];
};
const live = (o) => o.state === '대기' || o.state === '예약';
const holds = (o) => live(o) || o.state === '확인 중'; // 접수됐는지 모르는 주문도 돈과 수량을 묶어 둠
const same = (a, b) => isUS(a) === isUS(b);

// 답을 못 받은 고치기가 있으면, 돈과 수량은 고치기 전과 후 중 큰 쪽으로 묶어 둠
const newLeft = (o) => (o.pending?.what === 'amend' ? o.pending.qty - (o.qty - o.left) : 0);
const heldQty = (o) => Math.max(o.left, newLeft(o));
const heldCost = (o) => Math.max(o.price * o.left, o.pending?.what === 'amend' ? o.pending.price * newLeft(o) : 0);

// 대기 중인 매수 주문이 묶어 둔 돈을 뺀, 지금 쓸 수 있는 돈 (미국 종목은 달러)
export function freeCash(a, code, skip) {
  const held = a.orders.filter((o) => holds(o) && o.side === 'buy' && o.id !== skip && same(o.code, code)).reduce((s, o) => s + heldCost(o) * 1.0002, 0);
  return Math.max(0, (isUS(code) ? a.usd : a.cash) - held);
}
export function sellable(a, code, skip) {
  const held = a.orders.filter((o) => holds(o) && o.side === 'sell' && o.id !== skip && o.code === code).reduce((s, o) => s + heldQty(o), 0);
  return Math.max(0, (a.holdings[code]?.qty ?? 0) - held);
}
export const priceFor = (s, q, book) => (s.kind === '시장가' ? (s.side === 'buy' ? book?.asks[0]?.price : book?.bids[0]?.price) ?? q.price : s.price);
export function maxQty(a, s, price, fx, skip) {
  if (s.side === 'sell') return sellable(a, s.code, skip);
  if (sym(s.code).noBuy) return 0;
  const cap = a.limits.per / (isUS(s.code) ? fx : 1);
  return Math.max(0, Math.floor(Math.min(freeCash(a, s.code, skip) / 1.0002, cap) / (price || 1)));
}
export const usedCount = (a) => a.orders.filter((o) => o.day === today() && o.state !== '거절' && o.state !== '접수 안 됨').length;

// 넣기 전에 막아야 하는 이유. 문제가 없으면 null
export function check(a, s, q, price, fx, skip, now) {
  const st = sym(s.code);
  if (st.blocked) return st.blocked;
  if (st.noBuy && s.side === 'buy') return st.noBuy;
  if (now && !now.open && s.kind !== '예약 주문') return `지금은 장이 닫혀 있어요. ${now.next}에 열려요.`;
  if (st.vi && s.kind === '시장가') return 'VI가 발동해서 지금은 시장가로 주문할 수 없어요. 지정가로 넣어 주세요.';
  // 앞의 주문, 고치기, 취소가 접수됐는지 모르는 동안에는 같은 방향의 주문을 막음. 다시 넣으면 두 번 사거나 팔 수 있어서
  const unsure = a.orders.find((o) => o.code === s.code && o.side === s.side && (o.state === '확인 중' || (o.pending && live(o))));
  if (unsure) {
    const what = !unsure.pending ? '앞에 넣은 %s 주문을' : unsure.pending.what === 'cancel' ? '앞의 %s 주문 취소를' : '앞의 %s 주문 고치기를';
    return `${what.replace('%s', s.side === 'buy' ? '매수' : '매도')} 확인하고 있어요. 확인이 끝난 뒤에 ${skip == null ? '넣어' : '고쳐'} 주세요.`;
  }
  if (!(s.qty > 0) || s.qty % 1) return '수량을 1주 이상 적어 주세요.';
  if (!(price > 0)) return '가격을 적어 주세요.';
  if (s.kind !== '시장가') {
    if (Math.abs(snap(s.code, price) - price) > 1e-6) return `가격은 ${tickOf(s.code, price).toLocaleString('ko-KR')}${isUS(s.code) ? '달러' : '원'} 단위로 적어 주세요.`;
    const { top, low } = limitsOf(s.code, q);
    if (!isUS(s.code) && s.kind !== '예약 주문' && (price > top || price < low)) return `오늘은 ${low.toLocaleString('ko-KR')}원에서 ${top.toLocaleString('ko-KR')}원 사이로 적어 주세요.`;
  }
  if (s.kind === '예약 주문' && !(s.when && s.when.price > 0)) return '언제 주문할지 가격을 적어 주세요.';
  if (s.kind === '예약 주문' && s.until && s.until < today()) return '유효기간이 지난 예약이에요.';
  if (s.side === 'sell') return s.qty > sellable(a, s.code, skip) ? `팔 수 있는 수량은 ${sellable(a, s.code, skip)}주예요.` : null;
  const amount = price * s.qty;
  if (amount + feeOf(s.code, amount, 'buy') > freeCash(a, s.code, skip) + 1) return '주문할 수 있는 돈이 모자라요.';
  if (amount * (isUS(s.code) ? fx : 1) > a.limits.per) return `주문 한 건의 상한 ${a.limits.per.toLocaleString('ko-KR')}원을 넘어요.`;
  if (skip == null && usedCount(a) >= a.limits.count) return `오늘 주문 ${a.limits.count}번을 모두 썼어요.`;
  if (a.loss >= a.limits.loss) return '오늘 손실 한도에 닿아서 새로 살 수 없어요. 가진 주식은 팔 수 있어요.';
  return null;
}

function apply(a, o, f) {
  const amount = f.price * f.qty;
  const cost = feeOf(o.code, amount, o.side);
  const h = a.holdings[o.code];
  const holdings = { ...a.holdings };
  let { cash, usd, loss } = a;
  let got; // 팔아서 확정한 차익
  const pay = (v) => (isUS(o.code) ? (usd += v) : (cash += v));
  if (o.side === 'buy') {
    pay(-amount - cost);
    const qty = (h?.qty ?? 0) + f.qty;
    holdings[o.code] = { qty, avg: ((h?.avg ?? 0) * (h?.qty ?? 0) + amount) / qty };
  } else {
    pay(amount - cost);
    got = (f.price - (h?.avg ?? f.price)) * f.qty;
    if (got < 0 && !isUS(o.code)) loss -= got;
    const left = (h?.qty ?? 0) - f.qty;
    if (left > 0) holdings[o.code] = { ...h, qty: left };
    else delete holdings[o.code];
  }
  const left = o.left - f.qty;
  const orders = a.orders.map((x) => (x.id === o.id ? { ...x, left, fills: [...x.fills, { ...f, day: today() }], fee: (x.fee ?? 0) + cost, state: left > 0 ? '대기' : '체결', ...(got !== undefined && { pnl: (x.pnl ?? 0) + got }) } : x));
  return { ...a, cash, usd, loss, holdings, orders };
}
const put = (a, id, more) => ({ ...a, orders: a.orders.map((o) => (o.id === id ? { ...o, ...more } : o)) });

// 지금 호가에서 바로 되는 만큼 체결
function cross(a, id, book, q) {
  let acc = a;
  const get = () => acc.orders.find((o) => o.id === id);
  const o = get();
  const rows = (o.side === 'buy' ? book?.asks : book?.bids) ?? [{ price: q.price, qty: Infinity }];
  const good = (p) => o.kind === '시장가' || (o.side === 'buy' ? p <= o.price : p >= o.price);
  const can = rows.filter((r) => good(r.price)).reduce((s, r) => s + r.qty, 0);
  if (o.tif === 'FOK' && can < o.left) return put(acc, id, { state: '취소', why: '한 번에 전부 체결할 수 없어서 취소했어요.' });
  for (const r of rows) {
    const n = Math.min(get().left, r.qty);
    if (!good(r.price) || n <= 0) break;
    acc = apply(acc, get(), { price: r.price, qty: n, time: nowTime() });
  }
  if (get().left > 0 && (o.tif === 'IOC' || o.kind === '시장가')) acc = put(acc, id, { state: get().fills.length ? '체결' : '취소', why: `바로 체결되지 않은 ${get().left}주는 취소했어요.` });
  return acc;
}

// 장이 닫혀 있으면 예약만 받음. asking이면 보냈지만 답을 아직 못 받은 것이라 '확인 중'으로 적어 둠
export function place(a, s, q, book, fx, now = { open: true, next: '' }, asking = false) {
  const price = priceFor(s, q, book);
  const why = check(a, s, q, price, fx, undefined, now);
  const o = { ...s, price, id: a.nextId, left: s.qty, day: today(), time: nowTime(), at: Date.now(), fills: [], state: why ? '거절' : asking ? '확인 중' : s.kind === '예약 주문' ? '예약' : '대기', ...(why && { why }) };
  let acc = { ...a, nextId: a.nextId + 1, orders: [o, ...a.orders] };
  if (o.state === '대기') acc = cross(acc, o.id, book, q);
  return { account: acc, order: acc.orders.find((x) => x.id === o.id) };
}
// 고치기나 취소를 보냈는데 답이 아직 없을 때. 이미 끝난 주문이거나 앞의 답을 기다리는 주문이면 아무것도 하지 않음
export function request(a, id, c) {
  const o = a.orders.find((x) => x.id === id);
  if (!o || !live(o) || o.pending) return a;
  return put(a, id, { pending: c.what === 'amend' ? { ...c, qty: c.qty + (o.qty - o.left), state: o.state } : { what: 'cancel', state: o.state } });
}
// 답이 온 고치기를 지금 주문에 적용할 수 있는지. 그사이 새 수량만큼 체결됐거나 예약이 이미 나갔으면 못 고침
export const amendable = (o) => o.pending?.what === 'amend' && live(o) && o.state === o.pending.state && newLeft(o) > 0;

// 늦던 답이 왔을 때. 새 주문은 접수돼 있었으면 그때부터 평소처럼 다루고, 아니면 없던 것으로 함.
// 고치기와 취소는 접수돼 있었으면 그때 적용하고, 아니면 원래 주문을 그대로 둠
export function answer(a, id, received, q, book) {
  const o = a.orders.find((x) => x.id === id);
  if (!o) return a;
  if (o.state === '확인 중') {
    if (!received) return put(a, id, { state: '접수 안 됨', why: '서버에 접수된 기록이 없어요. 필요하면 다시 넣어 주세요.' });
    if (o.kind === '예약 주문') return put(a, id, { state: '예약' });
    return cross(put(a, id, { state: '대기' }), id, book, q);
  }
  const p = o.pending;
  if (!p) return a;
  const acc = put(a, id, { pending: undefined });
  if (!received) return acc;
  if (p.what === 'cancel') return cancel(acc, id);
  return amendable(o) ? amend(acc, id, p.price, newLeft(o), q, book, p.when ? { when: p.when, until: p.until } : {}) : acc;
}

// 시세가 바뀔 때마다: 예약 조건이 맞으면 주문으로 바꾸고, 대기 주문은 가격이 닿으면 체결. 바뀐 게 없으면 같은 것을 돌려줌.
// auto가 false면 예약은 살피지 않음 (시세가 끊겨 있어서 값을 믿기 어려울 때)
export function onPrice(a, code, q, book, auto = true) {
  let acc = a;
  for (const o of a.orders) {
    if (o.code !== code || !live(o)) continue;
    if (o.state === '예약') {
      const hit = o.when && (o.when.op === '이상' ? q.price >= o.when.price : q.price <= o.when.price);
      if (hit && auto && !acc.stopped && !o.hold && !(o.until && o.until < today())) acc = cross(put(acc, o.id, { state: '대기', day: today(), time: nowTime(), at: Date.now(), why: `${o.when.price.toLocaleString('ko-KR')} ${o.when.op} 조건이 맞아서 주문했어요.` }), o.id, book, q);
    } else if (o.side === 'buy' ? q.price <= o.price : q.price >= o.price) acc = apply(acc, o, { price: o.price, qty: o.left, time: nowTime() });
    else if (o.kind === '조건부 지정가' && o.day === today() && nowTime() >= '15:20:00' && nowTime() < '15:30:00') acc = cross(put(acc, o.id, { kind: '시장가', why: '장 마감 전이라 시장가로 바꿨어요.' }), o.id, book, q);
  }
  return acc;
}
export const cancel = (a, id) => (a.orders.some((o) => o.id === id && live(o)) ? put(a, id, { state: '취소', why: '직접 취소했어요.' }) : a);
// 예약을 잠깐 멈추거나 다시 켬. 끝난 예약은 다시 켤 수 없음
export const pause = (a, id, on) => (a.orders.some((o) => o.id === id && o.state === '예약') ? put(a, id, { hold: on }) : a);
// 자동 실행 멈춤: 예약을 모두 멈춰 둠. 다시 켠 뒤에도 예약은 하나씩 직접 켜야 움직임. 갑자기 주문이 나가지 않게.
// 저장됐는지 확인 중인 예약도 멈춰 둠
export const stop = (a) => ({ ...a, stopped: true, orders: a.orders.map((o) => (o.state === '예약' || (o.state === '확인 중' && o.kind === '예약 주문') ? { ...o, hold: true } : o)) });
// 끝난 예약을 목록에서 지움
export const forget = (a, id) => ({ ...a, orders: a.orders.filter((o) => o.id !== id || o.state !== '만료') });
// 장이 끝나면 그날 낸 주문은 없어지고, 유효기간이 지난 예약은 끝남. 바뀐 게 없으면 같은 것을 돌려줌
export function sweep(a, closedAt) {
  const day = today();
  const over = (o) => (o.at ? o.at < closedAt(o.code) : o.day < day); // 낸 뒤에 장이 한 번 끝났는지
  const shut = (code) => new Date(closedAt(code) + 9 * 3_600_000).toISOString().slice(0, 10) === day; // 오늘 장이 이미 끝났는지
  const end = (o) => {
    if (o.state === '대기' && over(o)) return { ...o, state: o.fills.length ? '체결' : '만료', why: `장이 끝나서 남은 ${o.left}주는 없어졌어요.` };
    if (o.state === '예약' && o.until && (o.until < day || (o.until === day && shut(o.code) && over(o)))) return { ...o, state: '만료', why: '유효기간이 끝난 예약이에요.' };
    return null;
  };
  return a.orders.some(end) ? { ...a, orders: a.orders.map((o) => end(o) ?? o) } : a;
}
export function amend(a, id, price, qty, q, book, more = {}) {
  const o = a.orders.find((x) => x.id === id);
  if (!o || !live(o)) return a;
  const acc = put(a, id, { price, qty: qty + (o.qty - o.left), left: qty, ...(o.state === '예약' && more) });
  return o.state === '대기' ? cross(acc, id, book, q) : acc;
}
// 날짜가 바뀌면 오늘 횟수와 손실을 새로 셈
export const newDay = (a) => (a.day === today() ? a : { ...a, day: today(), loss: 0 });

// 원화 예수금의 정산 예정. 산 돈은 거래일로 이틀 뒤에 빠져나가고 판 돈은 이틀 뒤에 들어옴.
// a.cash는 체결을 모두 반영한 값이라, 그날까지 정산되지 않은 것을 거꾸로 뺌. 오늘, 다음 거래일, 그다음 거래일 순
export function settlement(a) {
  const now = today();
  const moves = a.orders.filter((o) => !isUS(o.code)).flatMap((o) => o.fills.map((f) => {
    const amount = f.price * f.qty, cost = feeOf(o.code, amount, o.side);
    return { due: dayAfter(f.day ?? o.day, 2), v: o.side === 'buy' ? -(amount + cost) : amount - cost };
  }));
  return [now, dayAfter(now, 1), dayAfter(now, 2)].map((day) => ({ day, cash: a.cash - moves.filter((m) => m.due > day).reduce((s, m) => s + m.v, 0) }));
}

// 본전 가격: 팔 때 수수료와 세금을 내고도 산 값과 살 때 낸 수수료가 남는 가장 낮은 호가
export function breakEven(code, h) {
  const need = h.avg * h.qty + feeOf(code, h.avg * h.qty, 'buy');
  let p = isUS(code) ? Math.floor(h.avg * 100) / 100 : Math.floor(h.avg / tickOf(code, h.avg)) * tickOf(code, h.avg);
  while (p * h.qty - feeOf(code, p * h.qty, 'sell') < need) p = isUS(code) ? Math.round(p * 100 + 1) / 100 : p + tickOf(code, p);
  return p;
}

// 사고 난 뒤의 모습 미리 계산
export function after(a, s, price, q) {
  const h = a.holdings[s.code];
  const now = h ? (q.price - h.avg) * h.qty : 0;
  if (s.side === 'buy') {
    const qty = (h?.qty ?? 0) + s.qty;
    const avg = qty ? ((h?.avg ?? 0) * (h?.qty ?? 0) + price * s.qty) / qty : 0;
    return { qty, avg, now, nowPct: h ? (q.price / h.avg - 1) * 100 : 0, then: (q.price - avg) * qty, thenPct: avg ? (q.price / avg - 1) * 100 : 0, got: 0 };
  }
  const qty = Math.max(0, (h?.qty ?? 0) - s.qty);
  const amount = price * s.qty;
  return { qty, avg: h?.avg ?? 0, now, nowPct: h ? (q.price / h.avg - 1) * 100 : 0, then: h ? (q.price - h.avg) * qty : 0, thenPct: h ? (q.price / h.avg - 1) * 100 : 0, got: h ? amount - feeOf(s.code, amount, 'sell') - h.avg * s.qty : 0 };
}
// 평균 단가를 target까지 낮추는 데 필요한 수량 = 보유 수량 × (평균 − 목표) ÷ (목표 − 주문 가격)
export function toAverage(h, price, target) {
  if (price >= h.avg || target >= h.avg || target <= price) return null;
  return Math.ceil((h.qty * (h.avg - target)) / (target - price));
}
