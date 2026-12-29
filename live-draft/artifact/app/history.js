// 계좌 분석이 보는 지난 기록과 계산. 화면은 app/analysis.js.
// 거래는 내 계좌의 주문 기록을 그대로 쓰고, 계좌에 남은 것보다 앞선 기간만 예시로 지어냄. 위험 계수, 배당 지급일, 행동 기록도 예시
import { sym, isUS, paper, ratios } from '../src/market/index.js';
import { rng } from '../src/market/sample.js';
import { isOpenDay } from '../src/market/calendar.js';
import { A, M, DAY, q, fx, daysOf, REAL } from './core.js';
import { dividends } from './account.js';

export const iso = t => new Date(t).toISOString().slice(0, 10);
export const todayT = () => Date.parse(paper.today());
export const cal = () => daysOf('005930').map(d => d.time); // 거래일. 모든 종목이 같은 달력
/* t 이하의 마지막 거래일 자리 */
export const at = (D, t) => { let lo = 0, hi = D.length - 1, r = -1; while (lo <= hi) { const m = lo + hi >> 1; if (D[m] <= t) { r = m; lo = m + 1 } else hi = m - 1 } return r };
export const closeAt = (c, i) => { const d = daysOf(c); return d[Math.max(0, Math.min(d.length - 1, i))]?.close ?? 0 };
/* 환율: 오늘 값에서 시작해 거꾸로 흔들린 예시 */
const wave = t => 22 * Math.sin(t / DAY / 41) + 9 * Math.sin(t / DAY / 13);
export const fxAt = t => Math.round((fx() + wave(t) - wave(todayT())) * 10) / 10;
export const rate = (c, t) => isUS(c) ? (t ? fxAt(t) : fx()) : 1;

export const held = () => Object.entries(A.now.holdings).map(([c, h]) => { const price = q(c).price || h.avg, r = rate(c); return { c, h, price, value: h.qty * price * r, cost: h.qty * h.avg * r, name: sym(c).name, sector: sym(c).sector } }).sort((a, b) => b.value - a.value);
export const total = () => A.now.cash + A.now.usd * fx() + held().reduce((s, r) => s + r.value, 0);
export const invested = () => held().reduce((s, r) => s + r.cost, 0);

/* ───────── 시연에서 고르는 것 ───────── */
/* 투자 성향: 지어낸 기록의 보유 기간(gap, 거래일), 적어 둔 목적(goals), 주문 전에 본 화면(near, far)을 바꿔서 성향이 다르게 나오게 함. hunter는 처음 예시 */
const WHO = {
  hunter: {},
  patient: { gap: [45, 90], exit: .15, goals: ['장기 보유', '장기 보유', '장기 보유', '배당 수익'] },
  dividend: { gap: [16, 30], exit: .15, goals: ['배당 수익', '배당 수익', '배당 수익', '장기 보유'] },
  careful: { gap: [15, 28], exit: .15, goals: ['장기 보유', '단기 매매'], near: { news: .4, fin: .3, file: .2 }, far: { fin: .55, file: .45 } },
};
/* calm: 한빛테크를 산 이유가 아직 뒤집히기 전 */
let pick = { who: 'hunter', calm: false };
export function setDemo(next) { pick = { ...pick, ...next }; memo = {} }

/* ───────── 거래 기록 ───────── */
const UNIVERSE = ['005930', '000660', '373220', '035420', '035720', '033780', '105560', '017670', '015760', '000100', '005380', '000270', '055550', '068270', '012450'];
const two = n => String(n).padStart(2, '0');
const clock = r => r() < .26 ? `09:${two(Math.floor(r() * 29))}:00` : `${two(9 + Math.floor(r() * 6))}:${two(Math.floor(r() * 60))}:00`; // 넷 중 하나는 장이 열리고 30분 안
/* 계좌 기록이 시작되기 전의 매매. 사고판 값은 그날의 예시 종가 */
function older(cut) {
  if (REAL) return []; // 실제 계좌에는 지어낸 매매를 섞지 않음
  const D = cal(), r = rng('ana#trade'), out = [], w = WHO[pick.who] ?? {};
  for (let i = 60; i < D.length && D[i] < cut; i++) {
    if (r() > .25) continue; // 매주 한 번 남짓 사고판 것으로 침
    const code = UNIVERSE[Math.floor(r() * UNIVERSE.length)], bi = i - (w.gap ? Math.round(w.gap[0] + r() * (w.gap[1] - w.gap[0])) : 1 + Math.floor(r() * r() * 50)); if (bi < 1) continue;
    /* 산 값보다 5% 아래로 내려간 것의 절반쯤은 그 자리에서 판 것으로 침 */
    const buy = closeAt(code, bi); let si = i; for (let j = bi + 1; j <= i; j++) if (closeAt(code, j) <= buy * .95) { if (r() < (w.exit ?? .5)) si = j; break }
    const sell = closeAt(code, si), qty = Math.max(1, Math.round((4e5 + r() * 8e5) / buy)), bt = clock(r), st = clock(r);
    const cost = (side, p) => paper.costsOf(code, p * qty, side).reduce((a, b) => a + b, 0);
    out.push({ id: `p${i}b`, pair: `p${i}`, day: D[bi], time: bt, code, side: 'buy', qty, price: buy, gross: 0, cost: cost('buy', buy) },
      { id: `p${i}s`, pair: `p${i}`, day: D[si], time: st, code, side: 'sell', qty, price: sell, gross: (sell - buy) * qty, cost: cost('sell', sell) });
  }
  return out;
}
function mine() {
  const out = [];
  for (const o of A.now.orders) {
    const all = o.fills.reduce((s, f) => s + f.qty, 0), h = A.now.holdings[o.code];
    for (const f of o.fills) {
      const r = rate(o.code), [fee, tax] = paper.costsOf(o.code, f.price * f.qty, o.side), gross = o.side !== 'sell' ? 0 : o.pnl != null ? o.pnl * f.qty / all : h ? (f.price - h.avg) * f.qty : 0;
      out.push({ id: o.id, day: Date.parse(f.day ?? o.day), time: f.time ?? o.time, code: o.code, side: o.side, qty: f.qty, price: f.price, gross: gross * r, cost: (fee + tax) * r });
    }
  }
  return out;
}
let memo = {};
const cached = (k, f) => { const n = cal().length; if (memo.acct !== A.now || memo.n !== n) memo = { acct: A.now, n }; return memo[k] ??= f() };
/* 계좌에 거래가 하나도 없으면(비운 계좌) 지어낸 기록도 없음 */
export const fills = () => cached('fills', () => { const m = mine(); if (!m.length) return []; return [...older(Math.min(...m.map(f => f.day))), ...m].sort((a, b) => a.day - b.day || a.time.localeCompare(b.time)) });

/* ───────── 배당과 이자 ───────── */
export const companyOf = c => { const g = M.feed.company(c); return g.state === 'ok' ? g.data : null };
export const yieldOf = c => (companyOf(c)?.dividend ?? 0) / 100;
/* 배당은 2·5·8·11월 중순에 한 번씩 들어온다고 친 예시(세금 15.4% 뗀 값). 최근 120일은 내 계좌의 배당 예시를 그대로 씀 */
export const incomes = () => cached('inc', () => {
  const F = fills(); if (!F.length || REAL) return []; // 실제 배당과 이자는 아직 받아 오지 않음
  const D = cal(), today = todayT(), recent = today - 120 * DAY, out = [];
  for (const d of dividends().got) out.push({ day: Date.parse(d.day), code: d.c, amount: d.net, kind: '배당' });
  const pay = H => { for (let y = new Date(F[0].day).getUTCFullYear(); y <= new Date(today).getUTCFullYear(); y++) for (const m of [1, 4, 7, 10]) { const t = D[at(D, Date.UTC(y, m, 15)) + 1]; if (t && t >= F[0].day && t < recent) out.push({ day: t, code: H.c, amount: Math.round(H.value * yieldOf(H.c) / 4 * .846), kind: '배당' }) } };
  held().filter(r => yieldOf(r.c)).forEach(pay);
  for (let i = 1; i < D.length; i++) if (D[i] >= F[0].day && iso(D[i]).slice(0, 7) !== iso(D[i - 1]).slice(0, 7)) out.push({ day: D[i], amount: Math.round(A.now.cash * .01 / 12), kind: '이자' });
  return out.sort((a, b) => a.day - b.day);
});

/* ───────── 기간 리포트 ───────── */
const monday = t => iso(t - (new Date(t).getUTCDay() + 6) % 7 * DAY);
const KEY = { week: monday, month: t => iso(t).slice(0, 7), quarter: t => `${iso(t).slice(0, 4)}-${Math.ceil(+iso(t).slice(5, 7) / 3)}`, year: t => iso(t).slice(0, 4) };
export const nextOpen = t => { do t += DAY; while (!isOpenDay(t)); return t };
const lastOf = (kind, t) => { const k = KEY[kind](t); let x = t, n; while (KEY[kind](n = nextOpen(x)) === k) x = n; return x };
const period = (kind, key, days) => { const last = lastOf(kind, days.at(-1)), pub = kind === 'week' ? last : nextOpen(last), today = todayT(), done = kind === 'week' ? last < today || last === today && paper.nowTime() >= '15:30:00' : pub <= today; return { kind, key, start: days[0], last, days, pub, done } };
export const KEEP = { week: 26, month: 24, quarter: 12, year: 3 };
/* 발행한 리포트(오래된 것부터)와, 다음에 나올 것 */
export function periods(kind) {
  const F = fills(); if (!F.length) return { list: [], next: null };
  const G = new Map(), from = KEY[kind](F[0].day);
  for (const t of cal()) { const k = KEY[kind](t); if (k < from) continue; (G.get(k) ?? G.set(k, []).get(k)).push(t) }
  const all = [...G].map(([key, days]) => period(kind, key, days)), open = all.find(p => !p.done), t = nextOpen(cal().at(-1));
  return { list: all.filter(p => p.done).slice(-KEEP[kind]), next: open ?? period(kind, KEY[kind](t), [t]) };
}
const md = t => { const d = new Date(t); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}` };
export function label(p, short) {
  const d = new Date(p.last), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  if (p.kind === 'week') return short ? md(p.start) : `${m}월 ${Math.ceil(d.getUTCDate() / 7)}주차`;
  if (p.kind === 'month') return short ? `${m}월` : `${y}년 ${m}월`;
  if (p.kind === 'quarter') return short ? `${String(y).slice(2)}년 ${Math.ceil(m / 3)}분기` : `${y}년 ${Math.ceil(m / 3)}분기`;
  return `${y}년`;
}
const sum = (L, k) => L.reduce((s, x) => s + x[k], 0);
/* 이번 주, 지난달처럼 말로 고른 기간의 거래일. back이 1이면 한 기간 앞. 아직 안 끝난 기간은 오늘까지 */
export function around(kind, back = 0) {
  let t = todayT();
  for (let i = 0; i < back; i++) { const k = KEY[kind](t); while (KEY[kind](t) === k) t -= DAY }
  const key = KEY[kind](t), days = cal().filter(d => d <= todayT() && KEY[kind](d) === key);
  return { kind, key, days, start: days[0], last: days.at(-1) };
}
/* 지금 가진 수량을 그때도 갖고 있었다고 친 평가손익 변화와 달러 환율 변화 */
const unreal = (from, to) => { const D = cal(), i = Math.max(0, at(D, from) - 1), j = at(D, to); return held().reduce((s, r) => s + r.h.qty * (closeAt(r.c, j) * rate(r.c, D[j]) - closeAt(r.c, i) * rate(r.c, D[i])), 0) };
const fxMove = (from, to) => { const D = cal(), i = Math.max(0, at(D, from) - 1), j = at(D, to); return A.now.usd * (fxAt(D[j]) - fxAt(D[i])) };
export function stats(start, last) {
  const end = nextOpen(last); // 주말에 넣은 예시 체결도 그 기간에 셈
  const F = fills().filter(f => f.day >= start && f.day < end), I = incomes().filter(x => x.day >= start && x.day < end), sells = F.filter(f => f.side === 'sell');
  const realized = sum(sells, 'gross'), cost = sum(F, 'cost'), div = sum(I.filter(x => x.kind === '배당'), 'amount'), interest = sum(I.filter(x => x.kind === '이자'), 'amount'), confirmed = realized + div + interest - cost, base = invested() || 1;
  return { F, sells, realized, cost, div, interest, confirmed, rate: confirmed / base * 100, win: sells.length ? sells.filter(f => f.gross > 0).length / sells.length * 100 : null, count: new Set(F.map(f => f.id)).size };
}
export const change = (start, last) => { const s = stats(start, last); return { ...s, unreal: unreal(start, last), fxd: fxMove(start, last) } };
/* 그래프와 달력의 칸. 주간·월간은 거래일마다, 분기·연간은 달마다 */
export function steps(p) {
  const by = p.kind === 'week' || p.kind === 'month' ? p.days.map(t => [t, t, md(t)]) : [...new Set(p.days.map(t => iso(t).slice(0, 7)))].map(m => { const L = p.days.filter(t => iso(t).startsWith(m)); return [L[0], L.at(-1), `${+m.slice(5)}월`] });
  const base = invested() || 1; let cum = 0;
  return by.map(([a, b, name]) => { const s = stats(a, b); cum += s.confirmed; return { name, pnl: s.confirmed, count: s.count, sold: s.sells.length > 0, bought: s.F.length > 0, cum: cum / base * 100, cumWon: cum } });
}
/* 종목·업종별 실현손익(비용을 뺀 값) */
export function byStock(F) {
  const M2 = new Map(); for (const f of F) if (f.side === 'sell') M2.set(f.code, (M2.get(f.code) ?? 0) + f.gross - f.cost);
  return [...M2].map(([c, v]) => ({ c, name: sym(c).name, sector: sym(c).sector, v })).sort((a, b) => b.v - a.v);
}
export const bySector = L => [...L.reduce((m, x) => m.set(x.sector, (m.get(x.sector) ?? 0) + x.v), new Map())].map(([name, v]) => ({ name, v })).sort((a, b) => b.v - a.v);
/* 실제로 출렁인 기록: 최근 60거래일 */
export function swing() {
  const D = cal(), n = D.length, from = Math.max(1, n - 60), H = held();
  const eq = i => A.now.cash + A.now.usd * fxAt(D[i]) + H.reduce((s, r) => s + r.h.qty * closeAt(r.c, i) * rate(r.c, D[i]), 0);
  let prev = eq(from), peak = prev, mdd = 0, worst = 0, worstDay = D[from]; const rets = [];
  for (let i = from + 1; i < n; i++) { const e = eq(i); peak = Math.max(peak, e); mdd = Math.min(mdd, e / peak - 1); if (e - prev < worst) { worst = e - prev; worstDay = D[i] } rets.push(e / prev - 1); prev = e }
  const lim = A.now.limits.loss, loss = new Map(); for (const f of fills()) if (f.day >= D[from] && f.side === 'sell' && f.gross < 0) loss.set(f.day, (loss.get(f.day) ?? 0) - f.gross);
  const mean = rets.reduce((a, b) => a + b, 0) / (rets.length || 1), sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length || 1)), L = [...loss.values()];
  return { mdd: mdd * 100, worst, worstDay, hit: L.filter(v => v >= lim).length, near: L.filter(v => v >= lim * .8 && v < lim).length, vol: sd * 100, from: D[from], to: D[n - 1], lim };
}

/* ───────── 위험과 분산 ───────── */
/* [코스피 대비 베타, 연 변동성 %]. 예시 값이고, 실제 서비스는 최근 1년 주가로 계산함 */
const COEF = { '005930': [1.05, 26], '000660': [1.45, 39], '373220': [1.1, 36], '035420': [1.0, 30], '035720': [1.05, 34], '033780': [.4, 15], '105560': [.85, 24], '017670': [.5, 16], '015760': [.55, 22], '000100': [.65, 28], '900001': [1.2, 44], NVDA: [1.3, 46] };
export const coef = c => COEF[c] ?? (() => { const r = rng(c + '#risk'); return [+(.5 + r()).toFixed(2), Math.round(18 + r() * 28)] })();
const MKT = 16, FXV = 7;
export function corr(a, b) {
  if (a === b) return 1; const [ba, va] = coef(a), [bb, vb] = coef(b);
  return Math.max(-.2, Math.min(.92, ba * bb * MKT * MKT / (va * vb) + (sym(a).sector === sym(b).sector ? .24 : 0)));
}
/* items: [{c, value}] 주식, usd: 원으로 바꾼 달러, all: 현금까지 더한 총자산 */
export function measure(items, usd, all) {
  const L = items.filter(x => x.value > 0).map(x => ({ c: x.c, w: x.value / all, vol: coef(x.c)[1] / 100, beta: coef(x.c)[0] })); if (usd > 0) L.push({ c: 'USD', w: usd / all, vol: FXV / 100, beta: 0 });
  const rho = (a, b) => a === b ? 1 : a === 'USD' || b === 'USD' ? -.3 : corr(a, b), cov = (x, y) => rho(x.c, y.c) * x.vol * y.vol;
  const marg = L.map(x => L.reduce((s, y) => s + y.w * cov(x, y), 0)), vari = L.reduce((s, x, i) => s + x.w * marg[i], 0), sd = Math.sqrt(Math.max(0, vari));
  const rc = Object.fromEntries(L.map((x, i) => [x.c, vari ? x.w * marg[i] / vari * 100 : 0]));
  const st = L.filter(x => x.c !== 'USD'), sw = st.reduce((s, x) => s + x.w, 0) || 1, n = st.map(x => x.w / sw);
  const own = st.reduce((s, x, i) => s + st.reduce((t, y, j) => t + n[i] * n[j] * cov(x, y), 0), 0), wsd = st.reduce((s, x, i) => s + n[i] * x.vol, 0);
  return { vol: sd * 100, var95: 1.65 * sd / Math.sqrt(252) * all, beta: st.reduce((s, x) => s + x.w * x.beta, 0), rc, nW: n.length ? 1 / n.reduce((s, v) => s + v * v, 0) : 0, nC: own ? wsd * wsd / own : 0, wsd: wsd * 100, stockVol: Math.sqrt(own) * 100 };
}
/* 종목 하나의 계산값 */
export function one(c, price) {
  const co = companyOf(c); if (!co) return null;
  const r = ratios(co, c, price), [b, v] = coef(c), Y = co.years, grow = k => Y.length > 1 && Y.at(-2)[k] > 0 ? (Y.at(-1)[k] / Y.at(-2)[k] - 1) * 100 : null;
  return { beta: b, vol: v, per: r.per > 0 ? r.per : null, pbr: r.pbr, ev: r.ev, margin: r.margin, sales: grow('sales'), op: grow('op'), yield: (co.dividend ?? 0) };
}
/* 재무 건강: 영업이익이 이자비용보다 적음, 순손실, 흑자인데 영업현금흐름이 음수. 이자비용은 차입금의 4.5%로 친 예시 */
export function health(c) {
  const co = companyOf(c); if (!co) return null; const y = co.years.at(-1), interest = Math.max(0, y.debt) * .045, bad = [];
  if (y.op < interest) bad.push('영업이익이 이자비용보다 적어요'); if (y.net < 0) bad.push('순손실이 났어요'); if (y.net > 0 && y.cfo != null && y.cfo < 0) bad.push('흑자인데 영업현금흐름이 마이너스예요');
  return { bad, watch: !bad.length && y.net > 0 && y.cfo != null && y.cfo < y.net * .7, y, interest };
}

/* ───────── 구매 이유 ───────── */
export const GOALS = ['장기 보유', '배당 수익', '단기 매매'], TAGS = ['실적 성장', '주주환원', '업황·테마', '배당', '저평가'];
/* 적어 둔 이유를 뉴스·공시와 견준 예시 판정. [판정, 설명, [[종류, 제목, 날짜, 본문]]] */
const CHECK = {
  '005930': ['강해짐', '적어 둔 이유와 같은 방향의 공시가 있어요.', [['공시', '자기주식 취득 결정', '12.01', '보통주 자사주를 사들이겠다고 공시했어요. 취득 기간과 금액은 원문에서 확인할 수 있어요.'], ['기사', '차세대 HBM 공급 계약 체결 보도', '12.22', '회사가 공시로 확인한 내용은 아직 아니에요.']]],
  '000660': ['강해짐', '적어 둔 이유와 같은 방향의 소식이 있어요.', [['기사', '메모리 가격 상승이 이어진다는 전망', '12.18', '여러 매체가 데이터센터용 메모리 수요가 늘고 있다고 전했어요.']]],
  '373220': ['유지', '반대 방향 보도가 있지만, 이유를 뒤집는 확정 공시는 없어요.', [['기사', '전기차 수요 둔화 우려', '12.15', '올해 4분기 전기차 판매가 기대에 못 미칠 수 있다는 보도예요.']]],
  '035420': ['유지', '관련 소식은 있지만 이유를 바꿀 내용은 아니에요.', [['기사', 'AI 검색 서비스 개편 발표', '12.10', '검색 화면에 AI 요약을 더하겠다는 발표예요.']]],
  '900001': ['사라짐', '이유의 전제가 취소됐다는 확정 공시가 나왔어요.', [['공시', '신규 시설투자 계획 철회', '12.23', '새 공장을 짓기로 한 계획을 철회한다고 공시했어요.']]],
};
const CALM = ['유지', '이유를 뒤집는 소식은 없어요.', [['기사', '새 공장 착공 일정 확인', '12.05', '회사가 착공 일정을 다시 알렸다는 보도예요.']]];
export const check = c => (c === '900001' && pick.calm ? CALM : CHECK[c]) ?? ['유지', '이유와 관련된 새 뉴스·공시가 없어요.', []];

/* ───────── 행동 기록 ───────── */
/* 주문 전에 본 화면과 살 때의 등락률. 둘 다 지어낸 예시. 살 때의 등락률은 장중 값이라 일봉과 같지 않고, 예시 시세는 하루 움직임이 작아서 따로 지어냄 */
export const buys = () => cached('buys', () => {
  const F = fills(), D = cal(), out = [], used = new Set(), w = WHO[pick.who] ?? {};
  for (const f of F) {
    if (f.side !== 'buy') continue; const i = at(D, f.day); if (i < 1) continue; const r = rng(`buy#${f.code}#${iso(f.day)}#${f.id}`), p = v => r() < v;
    const near = { chart: p(.92), book: p(.85), news: p(w.near?.news ?? .47), fin: p(w.near?.fin ?? .04), file: p(w.near?.file ?? .04), ai: p(.61) }, far = { chart: p(.55), book: p(.3), news: p(.71), fin: p(w.far?.fin ?? .09), file: p(w.far?.file ?? .08), ai: p(.38) };
    const u = r(), chg = u < .03 ? -5 - r() * 3 : u < .13 ? -2 - r() * 3 : u < .6 ? (r() - .5) * 4 : u < .87 ? 2 + r() * 3 : 5 + r() * 7;
    const sell = f.pair ? F.find(s => s.id === f.pair + 's') : F.find(s => s.side === 'sell' && s.code === f.code && s.day >= f.day && !used.has(s)); if (sell) used.add(sell);
    const hold = (sell ? at(D, sell.day) : D.length - 1) - i;
    const later = k => i + k < D.length ? (closeAt(f.code, i + k) / closeAt(f.code, i) - 1) * 100 - M.feed.compare(f.code, D[i + 1], D[i + k]).market : null;
    out.push({ day: f.day, time: f.time, code: f.code, price: f.price, i, chg, near, far, seenFin: ['fin', 'file'].some(k => near[k] || far[k]), hold, sold: !!sell, pnl: sell ? sell.gross : null, ex5: later(5), ex20: later(20), goal: (f.pair && w.goals ? w.goals[Math.floor(r() * w.goals.length)] : A.now.why?.[f.code]?.goal) ?? GOALS[Math.floor(r() * 3)] });
  }
  return out.reverse();
});
export const median = L => { const s = [...L].sort((a, b) => a - b), m = s.length >> 1; return s.length ? s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 : null };
/* 손절 기준을 지킨 비율: 산 값보다 stop% 아래로 내려간 적이 있는 매수 가운데, 그날이나 다음 거래일에 판 것 */
export function stopKept(stop) {
  let hit = 0, kept = 0;
  for (const b of buys()) { const end = b.i + b.hold; for (let j = b.i + 1; j <= end; j++) if (closeAt(b.code, j) <= b.price * (1 - stop / 100)) { hit++; if (b.sold && end - j <= 1) kept++; break } }
  return { hit, kept };
}
/* 급등락: 최근 60거래일 가운데 시장이 가장 크게 움직인 여섯 날을 '코스피 급등락일'로 친 예시 */
export function visits() {
  const D = cal().slice(-60), r = rng('visit#1'), d = daysOf('005930').slice(-60), sum2 = [0, 0], n = [0, 0], cut = d.map(x => Math.abs(x.mkt ?? 0)).sort((a, b) => b - a)[5];
  D.forEach((_, i) => { const big = Math.abs(d[i].mkt ?? 0) >= cut ? 1 : 0; sum2[big] += 3 + Math.floor(r() * 3) + (big ? 7 : 0); n[big]++ });
  return { usual: n[0] ? sum2[0] / n[0] : 0, big: n[1] ? sum2[1] / n[1] : 0, days: n[1] };
}
/* 종목 조회: 최근 석 달의 예시에 이번에 실제로 본 것(seen)을 더함 */
const SEEN = { '005930': 128, '000660': 116, NVDA: 74, '012450': 186, '035420': 41, '373220': 33, '035720': 27, '105560': 18, '017670': 9, '033780': 12, '000100': 7, '015760': 4, '900001': 22, '005380': 38, '042660': 64 };
export const views = seen => { const m = new Map(Object.entries(SEEN)); for (const v of seen) m.set(v.code, (m.get(v.code) ?? 0) + 1); return [...m].map(([c, n]) => ({ c, name: sym(c).name, sector: sym(c).sector, n })).sort((a, b) => b.n - a.n) };
/* 투자 성향: 보유 기간과 본 화면으로 가름 */
export function style() {
  const B = buys(); if (B.length < 3) return null;
  const hold = median(B.filter(b => b.sold).map(b => b.hold)) ?? 0, news = B.filter(b => b.near.news || b.far.news).length / B.length, fin = B.filter(b => b.seenFin).length / B.length, div = B.filter(b => b.goal === '배당 수익').length / B.length;
  const T = hold <= 12 && news >= .5 ? { name: '이슈 사냥꾼', line: '소식이 나오면 빠르게 들어가고, 며칠에서 몇 주 지켜봐요.', who: '조지 소로스', fact: '1992년 영국 파운드가 떨어질 것에 걸어 크게 번 펀드매니저예요.', diff: '소로스의 그 거래는 주식이 아니라 통화였어요.' }
    : hold >= 40 ? { name: '오래 기다리는 투자', line: '한 번 사면 오래 지켜봐요.', who: '워런 버핏', fact: '좋은 회사를 오래 갖고 있는 것으로 알려진 투자자예요.', diff: '버핏은 살 때 재무를 먼저 읽는 것으로 알려져 있어요.' }
      : div >= .35 ? { name: '배당 모으기', line: '배당을 보고 사는 일이 많아요.', who: '존 템플턴', fact: '싸게 사서 오래 갖는 방식으로 알려진 투자자예요.', diff: '템플턴은 여러 나라에 나눠 투자했어요.' }
        : { name: '살피며 고르는 투자', line: '사기 전에 여러 화면을 오가며 살펴봐요.', who: '피터 린치', fact: '아는 회사를 직접 살펴보고 고르는 것으로 알려진 펀드매니저예요.', diff: '린치는 살 때마다 회사의 이익을 확인했어요.' };
  return { ...T, hold, news: news * 100, fin: fin * 100, total: B.length, filled: fills().length };
}
/* 업종, 지수, 환율이 움직일 때의 예상 영향(추정) */
export function stress(kind, name, p) {
  const H = held(); let rows;
  if (kind === 'sector') rows = H.filter(r => r.sector === name).map(r => [r.name, r.value * p / 100]);
  else if (kind === 'market') rows = H.filter(r => !isUS(r.c)).map(r => [r.name, r.value * coef(r.c)[0] * p / 100]);
  else rows = [['달러 예수금', A.now.usd * fx() * p / 100], ...H.filter(r => isUS(r.c)).map(r => [r.name, r.value * p / 100])].filter(x => x[1]);
  const all = total(), v = rows.reduce((s, x) => s + x[1], 0); return { rows: rows.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4), v, pct: all ? v / all * 100 : 0, all };
}
