import { SYMS, isUS, sym } from './symbols.js';
import { rng } from './sample.js';
import { pctOf } from './types.js';

// 회사 자료로 하는 계산. 재무 숫자는 예시 시세일 때는 지어낸 값, 실제 시세일 때는 공시에서 온 값이고, 비율과 점수는 그 숫자와 지금 가격으로 계산함.
// 사실과 계산만 보여 주고, 사라거나 팔라는 말은 하지 않음

const PSR = {
  '005930': [1.4, 0.1, 2.0], '000660': [2, 0.35, 0.6], '035420': [3, 0.17, 0.5], '035720': [2.3, 0.06, 0.2], '373220': [3, 0.03, 0], '005380': [0.35, 0.08, 4.5], '017670': [0.65, 0.1, 6.2], '096770': [0.15, 0.01, 0],
  '033780': [2.3, 0.2, 4.6], '015760': [0.2, 0.06, 0.8], '105560': [1.5, 0.1, 3.4], NVDA: [20, 0.6, 0.03], AAPL: [8, 0.31, 0.4], TSLA: [9, 0.07, 0],
};
const kept = new Map();
const YEARS = ['2023', '2024', '2025'];
const capAt = (code, price) => price * sym(code).shares * (isUS(code) ? 100 : 1); // 억 원 (미국은 백만 달러)

/* 예시 회사 자료 */
export function sampleCompany(code) {
  const s = sym(code);
  if (s.sector === 'ETF') return null;
  const old = kept.get(code);
  if (old) return old;
  let c;
  if (s.demo) {
    // 가상 종목은 회계 착시가 보이는 사례로 고정
    const [sales, op, net, dep, ppe, cfo, capex, recv, debt, once] = [[2100, 2290, 2496], [130, 230, 420], [95, 178, 330], [168, 172, 150], [1200, 1560, 1875], [140, 128, 135], [230, 410, 520], [310, 395, 545], [600, 1050, 1450], [0, 8, 61]];
    c = { years: YEARS.map((label, i) => ({ label, sales: sales[i], op: op[i], net: net[i], dep: dep[i], ppe: ppe[i], cfo: cfo[i], capex: capex[i], recv: recv[i], debt: debt[i], once: once[i] })), quarters: ['25.4Q', '26.1Q', '26.2Q', '26.3Q'].map((label, i) => ({ label, sales: 600 + i * 18, op: 88 + i * 9, net: 70 + i * 7 })), equity: capAt(code, s.base) / 0.9, debtRatio: 142, dividend: 0, avg: { per: 14, pbr: 1.3, psr: 0.9, ev: 6.5, pfcf: 18 } };
  } else {
    const r = rng(`${code}#co`);
    const [psr, margin, dividend] = PSR[code] ?? [1.5, 0.1, 1];
    const cap = capAt(code, s.base);
    const base = cap / psr;
    const grow = 1 + (r() - 0.3) * 0.3;
    const row = (sales) => {
      const op = sales * margin * (0.75 + r() * 0.5);
      return { sales, op, net: op * (0.7 + r() * 0.15) };
    };
    const y = YEARS.map((_, i) => row(base * grow ** (i - 2)));
    const depR = (/반도체|2차|조선|정유/.test(s.sector) ? 0.12 : /인터넷|금융/.test(s.sector) ? 0.04 : 0.07) * (0.85 + r() * 0.3);
    const rate = 0.1 + r() * 0.05;
    const recvR = 0.11 + r() * 0.03;
    const debt = cap * (r() * 0.25 - 0.15);
    const years = y.map((v, i) => {
      const dep = v.sales * depR * (0.97 + r() * 0.06);
      const cfo = (v.net + dep) * (0.95 + r() * 0.15);
      return { label: YEARS[i], ...v, dep, ppe: dep / (rate * (0.99 + r() * 0.02)), cfo, capex: Math.min(dep * (1.05 + r() * 0.35), cfo * 0.85), recv: v.sales * recvR * (0.99 + r() * 0.02), debt: debt * [1.04, 1.02, 1][i], once: v.net * (0.01 + r() * 0.04) };
    });
    const l = years[2];
    const pbr = isUS(code) ? 4 + r() * 30 : 0.6 + r() * 2.4;
    const j = () => 0.85 + r() * 0.35;
    c = {
      years, quarters: ['25.4Q', '26.1Q', '26.2Q', '26.3Q'].map((label) => ({ label, ...row((base / 4) * (0.9 + r() * 0.25)) })), equity: cap / pbr, debtRatio: 20 + r() * 110, dividend,
      avg: { per: (cap / l.net) * j(), pbr: pbr * j(), psr: (cap / l.sales) * j(), ev: ((cap + l.debt) / (l.op + l.dep)) * j(), pfcf: (cap / (l.cfo - l.capex)) * j() },
    };
  }
  kept.set(code, c);
  return c;
}

// export interface Ratios { cap: number; per: number | null; perNow: number | null; evName: string; pbr: number | null; psr: number | null; ev: number | null; pfcf: number | null; roe: number | null; margin: number | null; fcf: number | null; }
// q를 주면 PER과 PBR은 증권사가 계산한 값에 맞춤 (우선주까지 넣어 계산한 값)
export function ratios(c, code, price, q) {
  const l = c.years[c.years.length - 1];
  const cap = capAt(code, price);
  const fcf = l.cfo == null || l.capex == null ? null : l.cfo - l.capex;
  const { net, op, sales, debt, dep } = l;
  // 최근 네 분기 순이익. 작년 이익과 크게 다르면 PER도 크게 달라짐
  const four = c.quarters.length === 4 && c.quarters.every((x) => x.net != null) ? c.quarters.reduce((a, x) => a + x.net, 0) : null;
  const work = op == null ? null : dep == null ? op : op + dep; // 감가상각비가 주석에만 있는 회사는 영업이익으로 견줌
  const own = net != null && net > 0 ? cap / net : null;
  const per = q?.per ?? own;
  return {
    cap, fcf, per, perNow: four && four > 0 ? (cap / four) * (per && own ? per / own : 1) : null, pbr: q?.pbr ?? (c.equity ? cap / c.equity : null), psr: sales ? cap / sales : null,
    ev: debt == null || work == null || work <= 0 ? null : (cap + debt) / work, evName: dep == null ? 'EV/영업이익' : 'EV/EBITDA',
    pfcf: fcf && fcf > 0 ? cap / fcf : null, roe: c.equity && net != null ? (net / c.equity) * 100 : null, margin: sales && op != null ? (op / sales) * 100 : null,
  };
}

// 숫자를 그대로 믿기 전에 볼 여섯 가지. 공시에 필요한 값이 없으면 그 항목은 건너뜀
// export interface Check { title: string; level: '괜찮음' | '주의' | '경고'; short: string; text: string; }
export function checks(c, code, price, q) {
  if (c.years.length < 3) return [];
  const m = ratios(c, code, price, q);
  const Y = c.years.slice(-3);
  const [a, b, l] = Y;
  const has = (...keys) => Y.every((y) => keys.every((k) => y[k] != null));
  const u = isUS(code) ? '백만 달러' : '억 원';
  const f = (v) => `${Math.round(v).toLocaleString('ko-KR')}${u}`;
  const lv = (bad, so) => (bad ? '경고' : so ? '주의' : '괜찮음');
  const L = [];
  if (m.per && m.perNow && (m.perNow / m.per > 1.5 || m.perNow / m.per < 0.67)) {
    const more = m.perNow < m.per;
    L.push({ title: 'PER 기준', level: '주의', short: `작년 이익 ${m.per.toFixed(1)}배, 최근 네 분기 ${m.perNow.toFixed(1)}배`, text: `최근 네 분기 이익이 작년보다 크게 ${more ? '늘어서' : '줄어서'}, 어느 이익으로 계산하느냐에 따라 PER이 많이 달라요.` });
  }
  if (has('dep', 'ppe', 'op', 'net') && Y.every((y) => y.ppe > 0)) {
    const rate = Y.map((y) => y.dep / y.ppe);
    const drop = (rate[2] - rate[0]) * 100;
    const extra = l.ppe * rate[0] - l.dep;
    const net = l.net - extra * 0.78;
    const k = lv(drop < -2, drop < -0.8);
    L.push({ title: '감가상각', level: k, short: `유형자산의 ${(rate[0] * 100).toFixed(1)}% → ${(rate[2] * 100).toFixed(1)}%`, text: k === '괜찮음' ? (drop > 0.8 ? '설비를 비용으로 터는 속도가 빨라졌어요. 이익은 그만큼 적게 잡혀요.' : '설비를 비용으로 터는 속도가 3년 동안 거의 같아요.') : `설비를 비용으로 터는 속도가 느려져서 이익이 커 보일 수 있어요. ${a.label}년 속도로 되돌리면 영업이익은 ${f(l.op)}이 아니라 ${f(l.op - extra)}, PER은 ${m.per ? `${m.per.toFixed(1)}배` : '적자'}가 아니라 ${net > 0 ? `${(m.cap / net).toFixed(1)}배` : '적자'}예요.` });
  }
  if (has('cfo', 'net') && Y.every((y) => y.net > 0)) {
    const conv = Y.map((y) => y.cfo / y.net);
    const k = lv(conv[2] < 0.6 && conv[2] < conv[0], conv[2] < 0.9);
    L.push({ title: '이익과 현금', level: k, short: `들어온 현금 ÷ 순이익 ${conv[0].toFixed(2)} → ${conv[2].toFixed(2)}`, text: k === '괜찮음' ? '장부의 이익만큼 현금도 들어왔어요.' : `장부 이익 100원 가운데 실제로 들어온 현금은 ${Math.round(conv[2] * 100)}원이에요.` });
  }
  if (has('recv', 'sales') && b.recv > 0 && b.sales > 0) {
    const [gR, gS] = [(l.recv / b.recv - 1) * 100, (l.sales / b.sales - 1) * 100];
    const k = lv(gR - gS > 15, gR - gS > 5);
    L.push({ title: '못 받은 돈', level: k, short: `외상 매출 ${gR >= 0 ? '+' : ''}${gR.toFixed(0)}%, 매출 ${gS >= 0 ? '+' : ''}${gS.toFixed(0)}%`, text: k === '괜찮음' ? '외상으로 판 금액이 매출보다 크게 늘지 않았어요.' : '외상으로 판 금액이 매출보다 빨리 늘었어요. 물건은 넘겼지만 아직 못 받은 돈이 많아졌다는 뜻이에요.' });
  }
  if (has('cfo', 'capex')) {
    const fcf = Y.map((y) => y.cfo - y.capex);
    const minus = fcf.filter((v) => v < 0).length;
    const k = lv(minus === 3 && Y.every((y) => (y.net ?? 0) > 0), fcf[2] < 0);
    L.push({ title: '남는 현금', level: k, short: k === '괜찮음' ? `${f(fcf[2])}, 시가총액이 ${m.pfcf?.toFixed(1)}배` : `3년 가운데 ${minus}년이 마이너스`, text: k === '괜찮음' ? '번 현금에서 설비 투자를 빼도 현금이 남아요.' : `번 현금보다 설비 투자가 커서 ${fcf.map(f).join(', ')}이에요.` });
  }
  if (l.once != null && l.net != null && l.net > 0) {
    const once = (l.once / l.net) * 100;
    const k = lv(false, once > 15);
    L.push({ title: '한 번뿐인 이익', level: k, short: `순이익의 ${once.toFixed(0)}%`, text: k === '괜찮음' ? '자산을 판 것 같은 한 번뿐인 이익이 적어요.' : `순이익의 ${once.toFixed(0)}%가 자산을 판 것 같은 한 번뿐인 이익이에요.` });
  }
  if (has('debt')) {
    const k = lv(false, a.debt > 0 && l.debt > a.debt * 1.5);
    L.push({ title: '빚', level: k, short: l.debt < 0 ? `가진 현금이 ${f(-l.debt)} 더 많음` : `${f(a.debt)} → ${f(l.debt)}`, text: k === '주의' ? `빚이 2년 사이 ${(l.debt / a.debt).toFixed(1)}배로 늘었어요.` : l.debt < 0 ? '빌린 돈보다 가진 현금이 많아요.' : '빚의 변화가 크지 않아요.' });
  }
  return L;
}

// 같은 업종에서의 자리. 같은 업종이 셋보다 적으면 시장 전체와 견줌
const stocks = SYMS.filter((s) => s.sector !== 'ETF');
export function peers(code) {
  const s = sym(code);
  const same = stocks.filter((x) => x.region === s.region && x.sector === s.sector).map((x) => x.code);
  if (same.length >= 3) return { list: same, wide: false };
  return { list: stocks.filter((x) => x.region === s.region).map((x) => x.code), wide: true };
}
// 견줄 회사들 가운데 몇 번째쯤인지 (100이면 맨 앞). 자료를 받은 회사끼리만 견줌
// export interface Scores { wide: boolean; count: number; items: { name: string; how: string; score: number }[]; }
export function scores(code, feed) {
  const { list, wide } = peers(code);
  const of = (c) => {
    const g = feed.company(c);
    const price = feed.quote(c).price;
    if (g.state !== 'ok' || !g.data.years.length || !price) return null;
    const y = g.data.years;
    const l = y[y.length - 1];
    const m = ratios(g.data, c, price);
    return {
      g: y.length > 2 && l.sales && y[y.length - 3].sales ? Math.sqrt(l.sales / y[y.length - 3].sales) : null, om: m.margin, fm: m.fcf == null || !l.sales ? null : m.fcf / l.sales,
      lev: l.debt == null || !l.op || l.op + (l.dep ?? 0) <= 0 ? null : l.debt / (l.op + (l.dep ?? 0)), ev: m.ev,
    };
  };
  const all = new Map(list.map((c) => [c, of(c)]));
  const me = all.get(code);
  if (!me) return null;
  const count = [...all.values()].filter(Boolean).length;
  const rank = (key, high) => {
    const v = me[key];
    const rest = list.filter((c) => c !== code).map((c) => all.get(c)?.[key]).filter((x) => x != null);
    return v == null || !rest.length ? null : (rest.filter((x) => (high ? v > x : v < x)).length / rest.length) * 100;
  };
  const items = [['성장', '매출이 늘어난 속도', rank('g', true)], ['수익', '영업이익률', rank('om', true)], ['현금', '남는 현금 ÷ 매출', rank('fm', true)], ['안정', '빚이 적을수록', rank('lev', false)], ['가격', '번 돈에 견줘 쌀수록', rank('ev', false)]];
  return { wide, count, items: items.flatMap(([name, how, score]) => (score == null ? [] : [{ name, how, score }])) };
}

export const wordOf = (o) =>
  o.lead && o.place <= 3 && o.sector > 0 ? '강한 업종의 대표' : o.lead ? '업종에서 강한 편' : o.me < o.sector - 1 ? '업종보다 약함' : o.me > o.sector + 1 ? '업종보다 강함' : '업종과 비슷함';

// 예시 종목들로 계산한 업종 흐름과 업종 안에서의 자리
export function sampleStanding(code, feed) {
  const s = sym(code);
  if (s.sector === 'ETF') return null;
  const pool = stocks.filter((x) => x.region === s.region);
  const pct = (c) => pctOf(feed.quote(c));
  const names = [...new Set(pool.map((x) => x.sector))];
  const avg = (n) => {
    const m = pool.filter((x) => x.sector === n);
    return m.reduce((a, x) => a + pct(x.code), 0) / m.length;
  };
  const order = names.map((n) => ({ n, v: avg(n) })).sort((a, b) => b.v - a.v);
  const mates = pool.filter((x) => x.sector === s.sector).map((x) => x.code).sort((a, b) => pct(b) - pct(a));
  const byValue = [...mates].sort((a, b) => feed.quote(b).value - feed.quote(a).value);
  const me = pct(code);
  const sector = avg(s.sector);
  const place = order.findIndex((x) => x.n === s.sector) + 1;
  const many = mates.length > 1;
  return { name: s.sector, sector, place, count: order.length, rank: many ? mates.indexOf(code) + 1 : null, valueRank: many ? byValue.indexOf(code) + 1 : null, word: wordOf({ lead: many && (byValue[0] === code || mates[0] === code) && me >= sector, place, sector, me }) };
}

const THEMES = {
  'HBM과 AI 반도체': ['000660', '005930', 'NVDA'], '자사주와 주주환원': ['005930', '105560', '055550', '033780'], '전기차와 2차전지': ['373220', '086520', '247540', '005380', '000270', 'TSLA', '096770'], 방산: ['012450', '272210', '064350'],
  '원전과 전력': ['034020', '015760'], 'LNG선': ['042660', '329180'], 'AI 플랫폼': ['035420', '035720', 'NVDA'], 고배당: ['017670', '033780', '105560', '055550', '005380'], '바이오 신약': ['196170', '068270', '000100'], '스마트폰 부품': ['900001', '005930', 'AAPL'],
};
export const themesOf = (code) => Object.entries(THEMES).filter(([, L]) => L.includes(code)).map(([name, list]) => ({ name, list }));
export function related(code) {
  const out = new Map();
  for (const t of themesOf(code)) for (const c of t.list) if (c !== code && !out.has(c)) out.set(c, t.name);
  for (const x of stocks) if (x.code !== code && x.sector === sym(code).sector && !out.has(x.code)) out.set(x.code, `${x.sector} 업종`);
  return [...out].map(([c, why]) => ({ code: c, why }));
}
