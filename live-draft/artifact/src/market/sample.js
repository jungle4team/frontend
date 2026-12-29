import { OPEN, SESSION, aggregate, isIntraday, merge, perDay, slotOf, timeOf } from '../chart/frames.js';
import { sessionMinute, splitDay } from '../series.js';
import { tickSize } from '../format.js';
import { isOpenDay, lastOpenDay } from './calendar.js';
import { SYMS, isUS, learn, sym } from './symbols.js';
import { sampleCompany, sampleStanding } from './company.js';
import { PARTS, ok, pctOf } from './types.js';

// 예시 시세. 실제 시세를 연결하기 전까지 모든 블록이 움직이게 하려고 지어낸 값이에요.
// 같은 종목은 언제 봐도 같은 과거가 나오고, 오늘 값만 조금씩 움직여요.

const DAY = 86_400_000;
// 한 호가의 크기. ETF는 주식과 달리 2,000원 미만은 1원, 그 위는 모두 5원
export const tickOf = (code, p) => (isUS(code) ? 0.01 : sym(code).sector === 'ETF' ? (p < 2000 ? 1 : 5) : tickSize(p));
export const snap = (code, p) => { const t = tickOf(code, p); return isUS(code) ? Math.round(p * 100) / 100 : Math.round(p / t) * t; };
// 오늘의 상한가와 하한가. 증권사가 알려 준 값이 있으면 그것을 쓰고, 없으면 어제 종가의 30%를 호가 단위로 자른 만큼 위아래로 계산함.
// 두 배 ETF는 폭도 두 배. 상장 첫날은 공모가의 60~400%라서 받은 값이 있어야 맞음
export const limitsOf = (code, q) => (q.top && q.floor ? { top: q.top, low: q.floor } : bandOf(code, q.prev));
export const bandOf = (code, prev) => { const t = tickOf(code, prev); const s = sym(code); const w = Math.floor((prev * 0.3) / t + 1e-9) * t * (s.sector === 'ETF' && /레버리지|2X|곱버스/i.test(s.name) ? 2 : 1); const top = prev + w; const low = prev - w; return { top: Math.floor(top / tickOf(code, top)) * tickOf(code, top), low: Math.ceil(low / tickOf(code, low)) * tickOf(code, low) }; };
export const rng = (seed) => {
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return () => ((h = (Math.imul(h, 1103515245) + 12345) | 0), ((h >>> 8) & 0xffff) / 0xffff);
};
const bell = (r) => (r() + r() + r() + r() - 2) * 1.1;

// interface Day extends Bar { sec: number; mkt: number; f: number; g: number; }
// interface Plan { from: number; to: number; r: number[]; sec: number; mkt: number; title: string; say: string; more: string; proof: [string, string][]; }

// 삼성전자는 이야기를 직접 적음. 숫자는 끝에서 몇 번째 날인지
const SAMSUNG = [
  { from: 172, to: 169, r: [-1.1, -2.6, -1.4, -0.5], sec: -5.2, mkt: -1.9, title: '반도체 업종 전체 하락', say: '반도체 업종이 한꺼번에 내렸어요.', more: '업종과 거의 같은 폭이라 이 종목만의 일은 아니었어요.', proof: [['기사', '반도체 수요 둔화 우려']] },
  { from: 98, to: 95, r: [2.9, 1.8, 0.7, 1.0], sec: 2.6, mkt: 0.8, title: '2분기 실적이 예상보다 높음', say: '2분기 잠정 실적이 시장 예상보다 높게 나왔어요.', more: '발표한 날 가장 크게 올랐어요.', proof: [['공시', '2분기 잠정 실적'], ['기사', '메모리 가격 상승 영향']] },
  { from: 58, to: 56, r: [-3.4, -2.1, -1.3], sec: -2.9, mkt: -1.1, title: '3분기 실적이 예상보다 낮음', say: '3분기 잠정 실적이 시장 예상보다 낮게 나왔어요.', more: '발표한 날 가장 크게 내렸고, 이틀 더 이어졌어요.', proof: [['공시', '3분기 잠정 실적'], ['기사', '반도체 부문 이익이 줄어든 배경']] },
  { from: 41, to: 39, r: [-1.2, -3.1, -0.9], sec: -4.4, mkt: -1.6, title: '미국 수출 규제 보도', say: '미국이 반도체 수출 규제를 넓힌다는 보도가 나왔어요.', more: '같은 업종도 비슷하게 내려서, 이 종목만의 일은 아니었어요.', proof: [['기사', '미국, 반도체 수출 규제 확대 검토'], ['기사', '국내 반도체 종목 동반 하락']] },
  { from: 24, to: 21, r: [1.4, 4.2, 2.0, 1.1], sec: 2.7, mkt: 0.9, title: '자사주 매입 공시', say: '자사주 10조 원어치를 사들이겠다고 공시했어요.', more: '업종보다 훨씬 많이 올라서, 이 종목만의 소식이 크게 작용한 것으로 보여요.', proof: [['공시', '자기주식 취득 결정'], ['기사', '3개월에 걸쳐 시장에서 매입 예정']] },
  { from: 4, to: 2, r: [1.3, 1.6, 2.2], sec: 2.4, mkt: 0.8, title: 'HBM 공급 계약 보도', say: '새 HBM 공급 계약을 맺었다는 보도가 나왔어요.', more: '아직 회사가 공시로 확인한 내용은 아니에요.', proof: [['기사', '차세대 HBM 공급 계약 체결 보도'], ['기사', '장비·소재 종목도 함께 상승']] },
];
const cause = (s, up, k) => {
  const U = [
    { title: '실적이 예상보다 높음', say: '잠정 실적이 시장 예상보다 높게 나왔어요.', more: '발표한 날 가장 크게 올랐어요.', proof: [['공시', '영업(잠정)실적'], ['기사', '실적이 좋아진 배경']] },
    { title: '외국인과 기관이 함께 삼', say: '외국인과 기관이 며칠 동안 함께 샀어요.', more: '뚜렷한 공시는 없었어요.', proof: [['기사', '외국인과 기관 동반 순매수']] },
    { title: `${s.sector} 업종 전체 상승`, say: `${s.sector} 업종이 한꺼번에 올랐어요.`, more: '업종과 비슷한 폭이라 이 종목만의 일은 아니었어요.', proof: [['기사', `${s.sector} 업종 동반 상승`]] },
    { title: '공급 계약 공시', say: '새 공급 계약을 맺었다고 공시했어요.', more: '계약 금액은 공시 원문에서 확인할 수 있어요.', proof: [['공시', '단일판매·공급계약 체결'], ['기사', '새 계약의 규모와 기간']] },
  ];
  const D = [
    { title: '실적이 예상보다 낮음', say: '잠정 실적이 시장 예상보다 낮게 나왔어요.', more: '발표한 날 가장 크게 내렸어요.', proof: [['공시', '영업(잠정)실적'], ['기사', '이익이 줄어든 배경']] },
    { title: `${s.sector} 업종 전체 하락`, say: `${s.sector} 업종이 한꺼번에 내렸어요.`, more: '업종과 비슷한 폭이라 이 종목만의 일은 아니었어요.', proof: [['기사', `${s.sector} 업종 동반 하락`]] },
    { title: '오른 뒤 나온 매물', say: '며칠 오른 뒤 이익을 챙기려는 매물이 나왔다는 보도가 있었어요.', more: '회사 공시는 없었어요.', proof: [['기사', '단기 상승 뒤 매물 출회']] },
  ];
  return (up ? U[k % U.length] : D[k % D.length]);
};
function plansFor(s) {
  if (s.code === '005930') return SAMSUNG;
  const r = rng(`${s.code}#ev`);
  const out = [];
  let at = 5 + Math.floor(r() * 9);
  for (let k = 0; k < 6; k++) {
    const len = 1 + Math.floor(r() * 4);
    const up = r() > 0.46;
    const moves = Array.from({ length: len }, () => (up ? 1 : -1) * (0.7 + r() * 2.6));
    const total = moves.reduce((a, b) => a + b, 0);
    const c = cause(s, up, Math.floor(r() * 4));
    const wide = /업종 전체/.test(c.title);
    out.unshift({ from: at + len - 1, to: at, r: moves, sec: total * (wide ? 0.95 : 0.35), mkt: total * 0.2, ...c });
    at += len + 14 + Math.floor(r() * 26);
  }
  return out;
}

const COUNT = 780; // 3년 남짓
const capOf = (s) => (s.region === 'US' ? s.base * s.shares * 0.1384 : (s.base * s.shares) / 1e4); // 조 원

function build(s) {
  const r = rng(`${s.code}#days`);
  const plans = plansFor(s);
  const times = [];
  for (let t = lastOpenDay(); times.length < COUNT; t -= DAY) if (isOpenDay(t)) times.unshift(t);
  const scale = capOf(s) / 432;
  const raw = [];
  let p = 100;
  let trend = 100;
  for (let i = 0; i < COUNT; i++) {
    const back = COUNT - 1 - i;
    const e = plans.find((q) => back <= q.from && back >= q.to);
    trend *= 1 + Math.sin(i / 90 + s.code.length) * 0.0011 + 0.0002;
    const pct = e ? e.r[e.from - back] : bell(r) * 1.05 + ((trend - p) / p) * 3;
    const o = p * (1 + (e ? pct * 0.25 : bell(r) * 0.3) / 100);
    const c = p * (1 + pct / 100);
    const n = e ? e.from - e.to + 1 : 1;
    raw.push({
      o, c, h: Math.max(o, c) * (1 + r() * 0.007), l: Math.min(o, c) * (1 - r() * 0.007),
      v: (e ? 2.1 + r() : 0.75 + r() * 0.6) * (s.shares * 1e8 * 0.0022),
      sec: e ? e.sec / n : pct * 0.55 + bell(r) * 0.5, mkt: e ? e.mkt / n : pct * 0.3 + bell(r) * 0.4,
      f: (pct * 620 + bell(r) * 500) * scale, g: (pct * 260 + bell(r) * 380) * scale,
    });
    p = c;
  }
  const k = s.base / p;
  const days = raw.map((d, i) => {
    const [open, close] = [snap(s.code, d.o * k), snap(s.code, d.c * k)];
    return { time: times[i], open, close, high: Math.max(open, close, snap(s.code, d.h * k)), low: Math.min(open, close, snap(s.code, d.l * k)), volume: Math.round(d.v), sec: d.sec, mkt: d.mkt, f: Math.round(d.f), g: Math.round(d.g) };
  });
  return { days, plans };
}

// interface One { days: Day[]; plans: Plan[]; minutes: Bar[]; quote: Quote; book: Book; prints: Print[]; frames: Map<Frame, { head: Bar | null; bars: Bar[] }>; anchor: number; id: number; }

// 오늘 봉을 빼고 지난 거래일까지. 쉬는 날에는 마지막 봉이 이미 지난 날이라 그대로 둠.
// 움직인 이유(plans)는 끝에서 센 날수로 적혀 있어서 하루씩 당김
function beforeToday(days, plans) {
  const now = Date.now() + 9 * 3_600_000;
  if (days[days.length - 1].time < now - (now % DAY)) return { days, plans };
  return { days: days.slice(0, -1), plans: plans.filter((p) => p.to > 0).map((p) => ({ ...p, from: p.from - 1, to: p.to - 1 })) };
}

const minuteBars = (s, day, n = SESSION) =>
  splitDay(day, n, tickOf(s.code, day.close), rng(`${s.code}m${day.time}`)()).map((b) => (s.region === 'US' ? { ...b, open: snap(s.code, b.open), close: snap(s.code, b.close), high: snap(s.code, b.high), low: snap(s.code, b.low) } : b));
const REPLAY = 14 * 60; // 연결 전에 지난 거래일을 다시 보여 줄 때 시작하는 시각 (오후 2시, 분)
const clock = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(11, 19);

export class SampleFeed {
  all = new Map();
  subs = new Set();
  main = '005930';
  others = [];
  timer = 0;

  // 예시 시세는 언제나 움직임. 장이 닫혔을 때, 끊겼을 때, VI가 걸렸을 때를 확인하려면 바꿔 볼 수 있음
  play = { shut: false, cut: false };
  back = 0; // 끊겼다가 이어지는 중이면 끝나는 때. 연결 신호만 돌아온 것이라, 새 체결과 호가를 받기 전에는 정상으로 보지 않음
  // KIS API를 연결하기 전: 오늘 시세를 못 받으므로 지난 거래일의 오후 장(REPLAY부터)이 다시 흐르는 것처럼 보여 줌
  stale = false;
  begun = Date.now();
  setStale(on) { this.stale = on; this.begun = Date.now(); this.all.clear(); }
  replay = () => REPLAY * 60_000 + Date.now() - this.begun; // 다시 보여 주는 날의 0시부터 흐른 시간
  minute = () => (this.stale ? Math.min(SESSION - 1, Math.floor(this.replay() / 60_000) - OPEN) : sessionMinute());
  heard = Date.now();
  pretend(p) {
    if (p.shut != null) this.play.shut = p.shut;
    if (p.cut != null) { this.back = this.play.cut && !p.cut && !this.play.shut && !p.now ? Date.now() + 3500 : 0; this.play.cut = p.cut; }
    if (p.vi) learn(p.vi[0], { vi: p.vi[1] }, true);
    if (p.price) { const v = this.of(p.price[0]); v.anchor = v.quote.price = snap(p.price[0], p.price[1]); this.move(p.price[0], true); }
    this.subs.forEach((f) => f([this.main, ...(p.price ? [p.price[0]] : [])]));
  }
  phase = () => (this.stale ? '전날 시세' : this.play.shut ? '장 마감' : '장중');
  trading = () => !this.stale && !this.play.shut;
  closedAt = () => { if (this.play.shut) return Date.now(); const t = Date.now() + 9 * 3_600_000; return t - (t % DAY) - 9 * 3_600_000; }; // 하루가 지나면 끝난 것으로 봄
  whole = () => true;
  status() {
    if (this.stale) {
      const d = new Date(this.of(this.main).days.at(-1).time);
      return { name: '전날 시세', live: false, word: `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 다시 보기`, at: null, delay: null, note: 'KIS API를 연결하기 전이라 지난 거래일을 다시 보여 드려요. 모두 지어낸 예시예요.' };
    }
    return { name: '예시 시세', live: false, word: this.play.cut ? '끊김' : this.play.shut ? '장 닫힘' : this.back ? '복구 중' : '정상', at: this.heard, delay: null, note: '시세, 잔고, 공시, 기사는 모두 지어낸 예시예요.' };
  }

  of(code) {
    let v = this.all.get(code);
    if (v) return v;
    const s = sym(code);
    let { days, plans } = build(s);
    if (this.stale) ({ days, plans } = beforeToday(days, plans));
    const today = days[days.length - 1];
    const prev = days[days.length - 2];
    const year = days.slice(-245);
    const price = today.close;
    const r = rng(`${code}#q`);
    v = {
      days, plans, anchor: price, id: 0, frames: new Map(),
      minutes: minuteBars(s, today, (this.minute() ?? SESSION - 1) + 1),
      quote: {
        price, prev: prev.close, open: today.open, high: today.high, low: today.low, volume: today.volume, value: today.volume * price,
        high52: Math.max(...year.map((d) => d.high)), low52: Math.min(...year.map((d) => d.low)), per: s.sector === 'ETF' ? null : 8 + r() * 18, pbr: s.sector === 'ETF' ? null : 0.6 + r() * 2.4,
      },
      book: { asks: [], bids: [], strength: 92 + r() * 26 },
      prints: [],
    };
    this.fillBook(code, v, r);
    const t = tickOf(code, price);
    const now = this.stale ? this.replay() : Date.now() + 9 * 3_600_000;
    v.prints = Array.from({ length: 40 }, (_, i) => ({ id: ++v.id, time: new Date(now - (i + 1) * 2700).toISOString().slice(11, 19), price: snap(code, price + (r() > 0.55 ? t : 0)), qty: Math.max(1, Math.ceil(r() ** 3 * this.lot(s))), buy: r() > 0.45 }));
    this.all.set(code, v);
    return v;
  }
  lot = (s) => Math.max(4, Math.round((s.shares * 1e8 * 0.0022) / 6000));
  fillBook(code, v, r = Math.random) {
    const t = (p) => tickOf(code, p);
    const s = sym(code);
    const size = () => Math.max(3, Math.round(this.lot(s) * (1.6 + r() * 36)));
    const old = new Map([...v.book.asks, ...v.book.bids].map((x) => [x.price, x.qty]));
    let up = v.quote.price;
    let dn = v.quote.price;
    v.book.bids = Array.from({ length: 10 }, (_, i) => {
      if (i) dn = snap(code, dn - t(dn - t(dn) / 2));
      return { price: dn, qty: old.get(dn) ?? size() };
    });
    v.book.asks = Array.from({ length: 10 }, () => {
      up = snap(code, up + t(up));
      return { price: up, qty: old.get(up) ?? size() };
    });
  }

  quote = (code) => this.of(code).quote;
  book = (code) => ok(this.of(code).book);
  prints = (code) => ok(this.of(code).prints);
  days = (code) => this.of(code).days;

  closed(code, f) {
    const v = this.of(code);
    let c = v.frames.get(f);
    if (c) return c;
    const past = v.days.slice(0, -1);
    const today = v.days[v.days.length - 1];
    if (isIntraday(f)) {
      const n = Math.min(past.length, Math.ceil(2400 / perDay(f)));
      c = { bars: aggregate(past.slice(-n).flatMap((d) => minuteBars(sym(code), d)), f), head: null };
    } else {
      const bars = f === 'day' ? past : aggregate(past, f);
      const same = slotOf(f, bars[bars.length - 1].time) === slotOf(f, today.time);
      c = same ? { bars: bars.slice(0, -1), head: bars[bars.length - 1] } : { bars, head: null };
    }
    v.frames.set(f, c);
    return c;
  }
  last = (code, f) => {
    const v = this.of(code);
    const today = v.days[v.days.length - 1];
    if (isIntraday(f)) {
      const m = v.minutes;
      const slot = slotOf(f, m[m.length - 1].time);
      let i = m.length - 1;
      while (i > 0 && slotOf(f, m[i - 1].time) === slot) i--;
      return aggregate(m.slice(i), f)[0];
    }
    const { head } = this.closed(code, f);
    return head ? merge(head, today) : { ...today, time: timeOf(f, slotOf(f, today.time)) };
  };
  bars = (code, f) => ok([...this.closed(code, f).bars, ...(isIntraday(f) ? aggregate(this.of(code).minutes, f) : [this.last(code, f)])]);
  older = async () => null;

  compare(code, from, to) {
    const L = this.of(code).days.filter((d) => d.time >= from && d.time <= to);
    return { sector: L.reduce((a, d) => a + d.sec, 0), market: L.reduce((a, d) => a + d.mkt, 0) };
  }
  flows(code) {
    if (isUS(code)) return { state: 'none', why: '미국 종목은 투자자별 자료가 없어요.' };
    const D = this.of(code).days;
    return ok(D.slice(-245).map((d, i, L) => ({ time: d.time, pct: (d.close / (i ? L[i - 1].close : D[D.length - 246].close) - 1) * 100, person: -d.f - d.g, foreign: d.f, inst: d.g, live: !this.stale && i === L.length - 1 })).reverse());
  }
  flowsIn(code, from, to) {
    const F = this.flows(code);
    if (F.state !== 'ok') return F;
    return ok(F.data.filter((d) => d.time >= from - (from % DAY) && d.time <= to).map((d) => {
      const r = rng(`${code}#inst${d.time}`);
      const v = PARTS.map(() => (r() - 0.45) * Math.abs(d.inst) * 0.5);
      v[2] += d.inst - v.reduce((a, b) => a + b, 0);
      return { ...d, parts: v };
    }));
  }
  foreignRatio = (code) => (isUS(code) ? null : 8 + rng(`${code}#fr`)() * 45);
  program(code) {
    if (isUS(code)) return { state: 'none', why: '미국 종목은 프로그램매매 자료가 없어요.' };
    const r = rng(`${code}#prog`);
    const sc = Math.max(0.5, capOf(sym(code)) * 4);
    const arb = { buy: r() * sc * 0.25, sell: r() * sc * 0.25 };
    const non = { buy: sc * (0.8 + r()), sell: sc * (0.8 + r()) };
    const total = arb.buy - arb.sell + non.buy - non.sell;
    const T = ['09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '13:00', '14:00', '15:00', '15:30'];
    let w = 0;
    const walk = T.map(() => (w += (r() - 0.5) * sc * 0.4));
    return ok({ rows: [['차익', arb.buy, arb.sell], ['비차익', non.buy, non.sell]], by: '시각', path: T.map((t, i) => [t, walk[i] + ((total - walk[T.length - 1]) * (i + 1)) / T.length]) });
  }
  shorts(code) {
    if (isUS(code)) return { state: 'none', why: '미국 종목은 공매도 자료가 없어요.' };
    const s = sym(code);
    const r = rng(`${code}#short`);
    const hot = !!s.demo;
    const n = s.shares * 1e8;
    const rows = this.of(code).days.slice(-8).reverse().map((d) => {
      const ratio = hot ? 10 + r() * 8 : 1 + r() * 6;
      const qty = Math.round((d.volume * ratio) / 100);
      return { time: d.time, qty, amount: (qty * d.close) / 1e8, ratio };
    });
    const br = hot ? 2.5 + r() * 1.5 : 0.1 + r() * 1.3;
    return ok({ rows, balance: (n * br) / 100, balanceRatio: br, change: (r() - 0.5) * 0.2, lend: ((n * br) / 100) * (3 + r() * 3), hot });
  }
  credit(code) {
    if (isUS(code)) return { state: 'none', why: '미국 종목은 신용거래 자료가 없어요.' };
    const s = sym(code);
    const r = rng(`${code}#credit`);
    const n = s.shares * 1e8;
    let bal = (n * (s.demo ? 5 + r() * 3 : 0.05 + r() * 1.8)) / 100;
    const rows = this.of(code).days.slice(-9, -1).reverse().map((d) => {
      const fresh = bal * (0.03 + r() * 0.05);
      const paid = bal * (0.03 + r() * 0.05);
      const row = { time: d.time, fresh, paid, balance: bal, ratio: (bal / n) * 100 };
      bal = Math.max(0, bal - fresh + paid);
      return row;
    });
    return ok({ rows, lent: rows[0].balance * (0.005 + r() * 0.02) });
  }
  news(code) {
    const s = sym(code);
    const hit = NEWS.filter((n) => n.codes.includes(code));
    const base = hit.length ? hit : NEWS.filter((n) => n.codes.some((c) => sym(c).sector === s.sector)).slice(0, 3);
    return ok(base.length ? base : [{ id: `${code}-0`, kind: '기사', title: `${s.sector} 업종에 새로 나온 큰 소식은 없어요`, source: '예시 매체', when: '오늘', text: '예시 자료에 이 종목 소식을 넣지 않았어요.', codes: [code] }]);
  }
  reports(code) {
    const s = sym(code);
    if (s.demo || s.sector === 'ETF') return { state: 'none', why: '이 종목을 다룬 증권사 리포트가 없어요.' };
    const r = rng(`${code}#rep`);
    const why = { 매수: ['업황 개선과 수주 확대 기대', '실적 추정치 상향', '주주환원 확대 가능성'], 중립: ['밸류에이션 부담', '실적 개선 속도 확인 필요'], 매도: ['업황 둔화로 실적 하향 위험', '경쟁 심화로 마진 압박'] };
    const houses = ['가나증권', '다라증권', '마바증권', '사아증권', '자차증권'].sort(() => r() - 0.5).slice(0, 3 + Math.floor(r() * 2));
    return ok(houses.map((house, i) => {
      const x = r() + 0.1;
      const opinion = x > 0.55 ? '매수' : x > 0.2 ? '중립' : '매도';
      const up = opinion === '매수' ? 0.15 + r() * 0.2 : opinion === '중립' ? -0.03 + r() * 0.1 : -0.1 - r() * 0.15;
      const t = s.base * (1 + up);
      const unit = s.region === 'US' ? 1 : t >= 100000 ? 1000 : 100;
      return { house, opinion, target: Math.round(t / unit) * unit, day: `12/${22 - Math.floor(r() * 12)}`, why: why[opinion][i % why[opinion].length] };
    }).sort((a, b) => b.day.localeCompare(a.day, undefined, { numeric: true })));
  }
  moves(code) {
    const { days, plans } = this.of(code);
    const n = days.length;
    return plans.map((e, i) => {
      const a = n - 1 - e.from;
      const b = n - 1 - e.to;
      return { id: `${code}-${i}`, from: days[a].time, to: days[b].time, pct: (days[b].close / days[a - 1].close - 1) * 100, title: e.title, say: e.say, more: e.more, proof: e.proof.map(([kind, title]) => ({ kind, title })) };
    });
  }
  mates(code) {
    const s = sym(code);
    const list = SYMS.filter((x) => x.region === s.region && x.sector === s.sector).map((x) => x.code);
    return list.length < 2 || s.sector === 'ETF' ? { state: 'none', why: '예시 자료에 같은 업종 종목이 없어요.' } : ok(list.sort((a, b) => this.quote(b).value - this.quote(a).value));
  }
  about = (code) => ok({ industry: sym(code).sector, listed: null });
  ranking(kind, region) {
    const L = SYMS.filter((s) => s.region === region).map((s) => s.code);
    const p = (c) => pctOf(this.quote(c));
    return ok(L.sort((a, b) => (kind === '오름' ? p(b) - p(a) : kind === '내림' ? p(a) - p(b) : kind === '거래량' ? this.quote(b).volume - this.quote(a).volume : this.quote(b).value - this.quote(a).value)));
  }
  company(code) {
    const c = sampleCompany(code);
    return c ? ok(c) : { state: 'none', why: 'ETF는 재무제표 대신 따라가는 지수를 봐요.' };
  }
  standing = (code) => sampleStanding(code, this);
  indexes() {
    return [
      { name: '코스피', value: '2,612.46', pct: 0.84 }, { name: '코스닥', value: '742.10', pct: -0.31 }, { name: '나스닥', value: '19,284.62', pct: 1.12 }, { name: '원/달러', value: '1,384.50', pct: 0.17 },
      { name: '기준금리', value: '3.00%', pct: null }, { name: '미 10년물', value: '4.21%', pct: null }, { name: '필라델피아 반도체', value: '5,218.40', pct: 1.1 },
    ];
  }
  usdkrw = () => 1384.5;

  follow(main, others, second) {
    this.main = main;
    this.second = second; // 두 종목 보기의 오른쪽. 보고 있는 종목처럼 자주 움직임
    this.others = others.filter((c) => c !== main && c !== second);
    if (!this.timer) this.timer = window.setInterval(() => this.step(), 250);
  }
  // 내 탭에서 블록마다 따로 고른 종목. 보고 있는 종목처럼 자주 움직임
  also(codes) {
    this.extra = codes;
  }
  onChange(fn) {
    this.subs.add(fn);
    return () => void this.subs.delete(fn);
  }

  // 시세 한 걸음. 보고 있는 종목은 자주, 목록의 종목은 가끔 움직임
  step() {
    if (document.hidden || (!this.stale && (this.play.shut || this.play.cut))) return;
    if (this.back) { if (Date.now() < this.back) return; this.back = 0; }
    this.heard = Date.now();
    const often = [this.main, ...(this.second ? [this.second] : []), ...(this.extra ?? [])];
    const hit = [...often];
    for (let i = 0; i < 2; i++) if (this.others.length) hit.push(this.others[Math.floor(Math.random() * this.others.length)]);
    for (const code of new Set(hit)) this.move(code, often.includes(code));
    this.subs.forEach((f) => f([...new Set(hit)]));
  }
  // 시연: 값을 pct%만큼 빠르게 옮김. 그 뒤로는 옮긴 자리에서 움직임. 하루에 움직일 수 있는 폭은 넘지 않음
  jump(code, pct, done) {
    const v = this.of(code), from = v.quote.price, lim = isUS(code) ? null : limitsOf(code, v.quote), to = from * (1 + pct / 100);
    const goal = snap(code, lim ? Math.max(lim.low, Math.min(lim.top, to)) : to);
    v.anchor = goal;
    let i = 0;
    const go = () => {
      i++;
      this.move(code, code === this.main, i < 10 ? snap(code, from + ((goal - from) * i) / 10) : goal);
      this.subs.forEach((f) => f([code]));
      if (i < 10) setTimeout(go, 80); else done?.();
    };
    go();
  }
  move(code, main, to) {
    const v = this.of(code);
    const s = sym(code);
    const q = v.quote;
    const t = tickOf(code, q.price);
    const pull = Math.max(-0.12, Math.min(0.12, ((v.anchor - q.price) / t) * 0.02)); // 시작 가격에서 멀어지면 되돌아옴
    const r = Math.random();
    const price = to ?? snap(code, q.price + (r < 0.13 - pull ? -t : r > 0.87 - pull ? t : 0));
    const buy = price > q.price || (price === q.price && Math.random() < 0.52);
    const qty = Math.max(1, Math.ceil(Math.random() ** 3 * this.lot(s)));
    const day = v.days[v.days.length - 1];
    Object.assign(day, { close: price, high: Math.max(day.high, price), low: Math.min(day.low, price), volume: day.volume + qty });
    Object.assign(q, { price, high: day.high, low: day.low, volume: day.volume, value: q.value + qty * price });
    let last = v.minutes[v.minutes.length - 1];
    const m = this.minute();
    const at = m === null ? 0 : day.time + (OPEN + m) * 60_000;
    while (at > last.time) v.minutes.push((last = { time: last.time + 60_000, open: last.close, high: last.close, low: last.close, close: last.close, volume: 0 }));
    v.minutes[v.minutes.length - 1] = { ...last, close: price, high: Math.max(last.high, price), low: Math.min(last.low, price), volume: last.volume + qty };
    this.fillBook(code, v);
    if (!main) return;
    const side = buy ? v.book.asks : v.book.bids;
    for (const row of [...v.book.asks, ...v.book.bids]) if (Math.random() < 0.25) row.qty = Math.max(1, Math.round(row.qty * (0.85 + Math.random() * 0.32)));
    side[0].qty = Math.max(1, side[0].qty - qty);
    v.book.strength = Math.max(60, Math.min(160, (v.book.strength ?? 100) + (buy ? 0.12 : -0.12)));
    if (Math.random() < 0.7) v.prints = [{ id: ++v.id, time: this.stale ? new Date(this.replay()).toISOString().slice(11, 19) : clock(), price, qty, buy }, ...v.prints.slice(0, 59)];
    day.f += (buy ? 1 : -1) * Math.random() * capOf(s) * 0.004;
    day.g += (Math.random() - 0.5) * capOf(s) * 0.003;
  }
}

const N = (id, kind, title, source, when, codes, text) => ({ id, kind, title, source, when, codes, text });
export const NEWS = [
  N('n1', '기사', '외국인, 반도체 대형주 3거래일 연속 순매수', '예시 통신사', '10:20', ['005930', '000660'], '외국인이 3거래일 연속 반도체 대형주를 순매수했어요. 누가 샀을까 블록에서 자세히 볼 수 있어요.'),
  N('n2', '공시', '삼성전자 자기주식 취득 결과 보고', 'OpenDART', '08:40', ['005930'], '자기주식 취득을 마쳤다는 결과 보고예요. 취득 규모와 이후 소각 여부를 함께 확인하면 좋아요.'),
  N('n3', '기사', '엔비디아 차세대 GPU 로드맵 공개', '예시 외신', '06:45', ['NVDA', '000660', '005930'], '차세대 GPU 출시 일정과 공급 확대 계획이 공개됐어요. 고대역폭 메모리 수요 기대로 국내 메모리 업체가 함께 언급돼요.'),
  N('n4', '기사', 'SK하이닉스 HBM 공급 확대, 증권가 실적 전망 상향', '예시 증권지', '08:15', ['000660'], '증권가가 HBM 공급 물량 증가를 근거로 실적 전망을 높였어요.'),
  N('n5', '기사', '2차전지 소재주 약세, 전기차 수요 둔화 우려', '예시 경제지', '10:10', ['086520', '247540', '373220'], '전기차 판매 둔화 우려로 양극재 같은 소재 종목이 약세예요.'),
  N('n6', '기사', 'NAVER, AI 검색 서비스 개편 발표', '예시 IT매체', '어제', ['035420'], 'AI 기반 검색 서비스 개편 계획을 발표했어요.'),
  N('n7', '공시', '카카오 주요사항보고서 제출', 'OpenDART', '어제', ['035720'], '주요사항보고서가 제출됐어요. 원문은 OpenDART에서 확인할 수 있어요.'),
  N('n8', '기사', '현대차·기아, 미국 판매 호조', '예시 통신사', '08:00', ['005380', '000270'], '미국 시장 판매량이 늘었다는 집계가 나왔어요.'),
  N('n9', '기사', '은행주, 기준금리 동결에 혼조', '예시 경제지', '09:40', ['105560', '055550'], '기준금리 동결로 순이자마진 전망이 엇갈리며 은행주가 혼조세예요.'),
  N('n10', '기사', '방산 수출 계약 소식에 관련주 동반 강세', '예시 증권지', '09:55', ['012450', '064350', '272210'], '방산 수출 계약 소식이 이어지며 관련 종목이 함께 올랐어요.'),
  N('n11', '기사', '두산에너빌리티, 해외 원전 프로젝트 협력 소식', '예시 경제지', '09:20', ['034020'], '해외 원전 프로젝트 협력 소식에 원전 관련주가 강세예요.'),
  N('n12', '기사', 'LNG선 발주 이어져, 조선사 수주잔고 증가', '예시 증권지', '어제', ['042660', '329180'], 'LNG 운반선 발주가 이어지며 조선사 수주잔고가 늘었어요.'),
  N('n13', '기사', '바이오주, 차익 실현 매물에 하락', '예시 증권지', '10:30', ['196170', '068270', '000100'], '최근 많이 오른 바이오 종목에 차익 실현 매물이 나왔어요.'),
  N('n14', '기사', '국제유가 이틀째 하락, WTI 배럴당 71달러대', '예시 통신사', '07:50', ['096770'], '공급 증가 전망으로 국제유가가 이틀 연속 내렸어요. 정유사에는 재고 평가 부담이 될 수 있어요.'),
  N('n15', '공시', '한빛테크 신규 시설투자 계획 철회 결정', 'OpenDART', '어제', ['900001'], '새 공장을 짓기로 했던 시설투자 계획을 철회한다는 공시예요. 가상 종목의 예시 공시예요.'),
  N('n16', '기사', '뉴욕증시, 기술주 강세에 상승 마감', '예시 통신사', '07:05', ['NVDA', 'AAPL', 'TSLA'], '기술주 중심으로 미국 증시가 올랐어요.'),
];
export const allCodes = SYMS.map((s) => s.code);
