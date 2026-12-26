import type { Bar, ExtraLine, ExtraPane, Level, Point } from './types';
import { ema, sma, type Series } from './indicators';

// 엔진 안에 없는 지표. 여기서 계산해서 setExtras와 setLevels로 얹음

const closeOf = (b: Bar[]) => b.map((x) => x.close);
const range = (b: Bar[], i: number) => (i ? Math.max(b[i].high - b[i].low, Math.abs(b[i].high - b[i - 1].close), Math.abs(b[i].low - b[i - 1].close)) : b[i].high - b[i].low);

export function atr(b: Bar[], n = 14): Series {
  const tr = b.map((_, i) => range(b, i));
  let p: number | null = null;
  return tr.map((v, i) => (i < n - 1 ? null : (p = p == null ? tr.slice(0, n).reduce((a, x) => a + x, 0) / n : (p * (n - 1) + v) / n)));
}
export function cci(b: Bar[], n = 20): Series {
  const tp = b.map((x) => (x.high + x.low + x.close) / 3);
  const m = sma(tp, n);
  return tp.map((v, i) => {
    if (m[i] == null) return null;
    let d = 0;
    for (let j = i - n + 1; j <= i; j++) d += Math.abs(tp[j] - m[i]!);
    return d ? (v - m[i]!) / ((0.015 * d) / n) : 0;
  });
}
export function dmi(b: Bar[], n = 14): { plus: Series; minus: Series; adx: Series } {
  const pd = [0];
  const md = [0];
  for (let i = 1; i < b.length; i++) {
    const u = b[i].high - b[i - 1].high;
    const d = b[i - 1].low - b[i].low;
    pd.push(u > d && u > 0 ? u : 0);
    md.push(d > u && d > 0 ? d : 0);
  }
  const T = ema(b.map((_, i) => range(b, i)), n);
  const [P, M] = [ema(pd, n), ema(md, n)];
  const plus = P.map((v, i) => (T[i] ? (v! / T[i]!) * 100 : 0));
  const minus = M.map((v, i) => (T[i] ? (v! / T[i]!) * 100 : 0));
  return { plus, minus, adx: ema(plus.map((v, i) => (v + minus[i] ? (Math.abs(v - minus[i]) / (v + minus[i])) * 100 : 0)), n) };
}
export function psar(b: Bar[], step = 0.02, max = 0.2): Series {
  if (b.length < 2) return b.map(() => null);
  const out: Series = [null];
  let up = b[1].close >= b[0].close;
  let af = step;
  let ep = up ? b[0].high : b[0].low;
  let s = up ? b[0].low : b[0].high;
  for (let i = 1; i < b.length; i++) {
    s += af * (ep - s);
    const [p, q] = [b[i - 1], b[i - 2] ?? b[i - 1]];
    if (up) {
      s = Math.min(s, p.low, q.low);
      if (b[i].low < s) [up, s, ep, af] = [false, ep, b[i].low, step];
      else if (b[i].high > ep) [ep, af] = [b[i].high, Math.min(max, af + step)];
    } else {
      s = Math.max(s, p.high, q.high);
      if (b[i].high > s) [up, s, ep, af] = [true, ep, b[i].high, step];
      else if (b[i].low < ep) [ep, af] = [b[i].low, Math.min(max, af + step)];
    }
    out.push(s);
  }
  return out;
}

// ---------- 나만의 수식: 글자를 직접 읽어서 계산 (eval을 쓰지 않음) ----------
type Tree = { n: number } | { v: 'O' | 'H' | 'L' | 'C' | 'V' } | { op: string; a: Tree; b?: Tree } | { f: string; args: Tree[] };
const win = (n: number, fn: (s: number[]) => number) => (x: Series): Series =>
  x.map((_, i) => {
    if (i < n - 1) return null;
    const s = x.slice(i - n + 1, i + 1);
    return s.some((v) => v == null) ? null : fn(s as number[]);
  });
const WIN: Record<string, (x: Series, n: number) => Series> = {
  MA: (x, n) => win(n, (s) => s.reduce((a, b) => a + b, 0) / n)(x),
  EMA: (x, n) => ema(x, n),
  REF: (x, n) => x.map((_, i) => (i >= n ? x[i - n] : null)),
  HIGHEST: (x, n) => win(n, (s) => Math.max(...s))(x),
  LOWEST: (x, n) => win(n, (s) => Math.min(...s))(x),
  STD: (x, n) => win(n, (s) => { const m = s.reduce((a, b) => a + b, 0) / n; return Math.sqrt(s.reduce((a, b) => a + (b - m) ** 2, 0) / n); })(x),
};
const TWO: Record<string, (a: number, b: number) => number> = { MAX: Math.max, MIN: Math.min };

function read(src: string): Tree {
  const tk = src.match(/\d+(?:\.\d+)?|[A-Za-z_]\w*|[-+*/(),]|\S/g) ?? [];
  const bad = tk.find((t) => !/^(\d+(\.\d+)?|[A-Za-z_]\w*|[-+*/(),])$/.test(t));
  if (bad) throw Error(`쓸 수 없는 글자예요: ${bad}`);
  let p = 0;
  const eat = (t: string) => {
    if (tk[p++] !== t) throw Error(`'${t}'가 필요해요`);
  };
  const sum = (): Tree => {
    let a = mul();
    while (tk[p] === '+' || tk[p] === '-') a = { op: tk[p++], a, b: mul() };
    return a;
  };
  const mul = (): Tree => {
    let a = neg();
    while (tk[p] === '*' || tk[p] === '/') a = { op: tk[p++], a, b: neg() };
    return a;
  };
  const neg = (): Tree => (tk[p] === '-' ? (p++, { op: 'neg', a: neg() }) : atom());
  const atom = (): Tree => {
    const t = tk[p++];
    if (t == null) throw Error('식이 중간에 끝났어요');
    if (t === '(') {
      const e = sum();
      eat(')');
      return e;
    }
    if (/^\d/.test(t)) return { n: Number(t) };
    const u = t.toUpperCase();
    if (tk[p] === '(') {
      p++;
      const args = [sum()];
      while (tk[p] === ',') {
        p++;
        args.push(sum());
      }
      eat(')');
      if (!WIN[u] && !TWO[u] && u !== 'ABS') throw Error(`모르는 함수예요: ${t}`);
      return { f: u, args };
    }
    if (!/^[OHLCV]$/.test(u)) throw Error(`모르는 이름이에요: ${t}`);
    return { v: u as 'C' };
  };
  const tree = sum();
  if (p < tk.length) throw Error(`남은 글자가 있어요: ${tk.slice(p).join(' ')}`);
  return tree;
}
function run(t: Tree, b: Bar[]): Series {
  const both = (x: Series, y: Series, f: (a: number, b: number) => number | null): Series => x.map((v, i) => (v == null || y[i] == null ? null : f(v, y[i]!)));
  if ('n' in t) return b.map(() => t.n);
  if ('v' in t) return b.map((x) => x[({ O: 'open', H: 'high', L: 'low', C: 'close', V: 'volume' } as const)[t.v]]);
  if ('op' in t) {
    const x = run(t.a, b);
    if (t.op === 'neg') return x.map((v) => (v == null ? null : -v));
    return both(x, run(t.b!, b), (u, w) => (t.op === '+' ? u + w : t.op === '-' ? u - w : t.op === '*' ? u * w : w ? u / w : null));
  }
  if (WIN[t.f]) {
    const n = t.args[1];
    if (t.args.length !== 2 || !('n' in n)) throw Error(`${t.f}(값, 기간)처럼 기간은 숫자로 적어 주세요`);
    if (n.n < 1 || n.n > 200 || n.n % 1) throw Error('기간은 1부터 200까지 정수로 적어 주세요');
    return WIN[t.f](run(t.args[0], b), n.n);
  }
  if (t.f === 'ABS') return run(t.args[0], b).map((v) => (v == null ? null : Math.abs(v)));
  if (t.args.length !== 2) throw Error(`${t.f}(값, 값)처럼 두 개를 적어 주세요`);
  return both(run(t.args[0], b), run(t.args[1], b), TWO[t.f]);
}
export const formula = (src: string, b: Bar[]): Series => run(read(src), b).map((v) => (v != null && Number.isFinite(v) ? v : null));

export interface MyFormula { id: string; name: string; src: string; where: 'price' | 'pane'; color: string; }
export const EXAMPLES: Omit<MyFormula, 'id' | 'color'>[] = [
  { name: '이격도 20', src: 'C / MA(C,20) * 100', where: 'pane' },
  { name: '거래량 비율', src: 'V / MA(V,20) * 100', where: 'pane' },
  { name: '20일 최고가', src: 'HIGHEST(H,20)', where: 'price' },
  { name: '변동성 돌파선', src: 'O + (REF(H,1) - REF(L,1)) * 0.5', where: 'price' },
  { name: '볼린저 %B', src: '(C - (MA(C,20) - 2 * STD(C,20))) / (4 * STD(C,20)) * 100', where: 'pane' },
];

export type ExtraKey = 'env' | 'sar' | 'adx' | 'cci' | 'atr';
export function extrasOf(b: Bar[], keys: ExtraKey[], mine: MyFormula[], color: { a: string; b: string; up: string; down: string; soft: string }): { lines: ExtraLine[]; panes: ExtraPane[] } {
  const lines: ExtraLine[] = [];
  const panes: ExtraPane[] = [];
  const has = (k: ExtraKey) => keys.includes(k);
  if (has('env')) {
    const m = sma(closeOf(b), 20);
    lines.push({ name: '엔벨로프 +5%', data: m.map((v) => (v == null ? null : v * 1.05)), color: color.soft, dash: [5, 4] }, { name: '−5%', data: m.map((v) => (v == null ? null : v * 0.95)), color: color.soft, dash: [5, 4] });
  }
  if (has('sar')) lines.push({ name: 'SAR', data: psar(b), color: color.soft, dots: true });
  if (has('adx')) {
    const d = dmi(b);
    panes.push({ id: 'adx', title: 'ADX(14)', min: 0, max: 70, levels: [25], lines: [{ name: 'ADX', data: d.adx, color: color.a }, { name: '+DI', data: d.plus, color: color.up }, { name: '−DI', data: d.minus, color: color.down }] });
  }
  if (has('cci')) panes.push({ id: 'cci', title: 'CCI(20)', levels: [-100, 100], lines: [{ name: 'CCI', data: cci(b), color: color.a }] });
  if (has('atr')) panes.push({ id: 'atr', title: 'ATR(14)', lines: [{ name: 'ATR', data: atr(b), color: color.b }] });
  for (const f of mine) {
    let data: Series;
    try {
      data = formula(f.src, b);
    } catch {
      continue; // 잘못된 식은 만들 때 걸러지므로 여기서는 건너뜀
    }
    if (f.where === 'price') lines.push({ name: f.name, data, color: f.color });
    else panes.push({ id: f.id, title: f.name, lines: [{ name: '값', data, color: f.color }] });
  }
  return { lines, panes };
}

// ---------- 지지선과 저항선: 앞뒤 span봉보다 높거나 낮은 꼭짓점을 찾아, 비슷한 가격(±1.2%)끼리 한 선으로 묶음 ----------
export interface SrSetting { span: number; by: 'tail' | 'close'; }
export interface SrLine { price: number; kind: '지지' | '저항'; touches: Point[]; }
export function supports(b: Bar[], { span, by }: SrSetting, snap: (v: number) => number): SrLine[] {
  const L = b.slice(-130);
  const hi = (x: Bar) => (by === 'close' ? x.close : x.high);
  const lo = (x: Bar) => (by === 'close' ? x.close : x.low);
  const pts: Point[] = [];
  for (let i = span; i < L.length - span; i++) {
    const near = L.slice(i - span, i + span + 1);
    if (near.every((x) => hi(x) <= hi(L[i]))) pts.push({ t: L[i].time, p: hi(L[i]) });
    if (near.every((x) => lo(x) >= lo(L[i]))) pts.push({ t: L[i].time, p: lo(L[i]) });
  }
  const now = L[L.length - 1].close;
  const groups: { v: number; ps: Point[] }[] = [];
  for (const q of [...pts].sort((x, y) => x.p - y.p)) {
    const g = groups.find((c) => Math.abs(c.v - q.p) <= now * 0.012);
    if (g) {
      g.ps.push(q);
      g.v = g.ps.reduce((a, x) => a + x.p, 0) / g.ps.length;
    } else groups.push({ v: q.p, ps: [q] });
  }
  const lines = groups.map((g): SrLine => ({ price: snap(g.v), kind: g.v >= now ? '저항' : '지지', touches: g.ps.sort((x, y) => x.t - y.t) }));
  // 닿은 횟수가 많은 선부터, 같으면 지금 가격에 가까운 선부터. 크게 볼 때는 위아래로 하나씩만
  const pick = (k: SrLine['kind']) => lines.filter((l) => l.kind === k).sort((x, y) => y.touches.length - x.touches.length || Math.abs(x.price - now) - Math.abs(y.price - now)).slice(0, span >= 8 ? 1 : 2);
  return [...pick('저항'), ...pick('지지')].sort((x, y) => y.price - x.price);
}
export const srLevels = (list: SrLine[], up: string, down: string): Level[] =>
  list.map((l) => ({ price: l.price, color: l.kind === '저항' ? up : down, label: `${l.kind}선, ${l.touches.length}번 닿음`, from: l.touches[0].t, touches: l.touches, at: 1 }));
