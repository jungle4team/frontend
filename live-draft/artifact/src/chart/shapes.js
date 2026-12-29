// 그리기 도구마다 화면에 놓을 모양(칠할 면, 선, 글자, 손잡이)을 만듦.
// 칠하기, 누르기 판정, 도구 막대 자리, 가격축 표시가 모두 같은 모양과 같은 값을 씀
import { isIntraday } from './frames.js';

export const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const EXT = [0, 0.618, 1, 1.272, 1.618, 2.618]; // 확장
const WIDE = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]; // 피보나치 채널
const FAN = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
export const TEXT_SIZES = [12, 14, 17, 21]; // 글은 굵기 1~4를 글자 크기로 씀
const FAR = 6000; // 화면 밖까지 뻗는 선의 길이

// 점 (x, y)와 선분 a-b 사이의 거리
export function segGap(x, y, a, b) {
  const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
  const u = Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / len2));
  return Math.hypot(x - a.x - u * (b.x - a.x), y - a.y - u * (b.y - a.y));
}
const along = (from, to) => {
  const k = FAR / (Math.hypot(to.x - from.x, to.y - from.y) || 1);
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}; // from에서 to 쪽으로 화면 밖까지
const clampBar = (eng, t) => Math.min(eng.bars.length - 1, Math.max(0, eng.idxAt(t)));
const rate = (from, to) => `${to >= from ? '+' : ''}${((to / from - 1) * 100).toFixed(2)}%`;

// 회귀 채널: 두 날짜 사이 종가의 평균선과 흩어진 정도
export function regression(eng, d) {
  const i = clampBar(eng, d.a.t);
  const j = clampBar(eng, d.b.t);
  const i1 = Math.min(i, j);
  const i2 = Math.max(i, j);
  const n = i2 - i1 + 1;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let k = 0; k < n; k++) {
    const v = eng.bars[i1 + k].close;
    sx += k; sy += v; sxx += k * k; sxy += k * v;
  }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const base = (sy - slope * sx) / n;
  let ss = 0;
  for (let k = 0; k < n; k++) ss += (eng.bars[i1 + k].close - base - slope * k) ** 2;
  return { i1, i2, v1: base, v2: base + slope * (n - 1), sd: Math.sqrt(ss / n) };
}

// 기준일 평균가: 그 봉부터 거래량으로 나눠 낸 평균 가격 (봉마다 고가·저가·종가의 가운데를 씀)
export function vwap(eng, d) {
  const out = [];
  let pv = 0, vol = 0, sum = 0;
  for (let i = clampBar(eng, d.a.t); i < eng.bars.length; i++) {
    const b = eng.bars[i];
    const mid = (b.high + b.low + b.close) / 3;
    const w = b.volume || 0;
    pv += mid * w; vol += w; sum += mid;
    out.push({ i, v: vol ? pv / vol : sum / (out.length + 1) });
  }
  return out;
}

// 가격축과 날짜축에 표시할 값
export function axisOf(eng, d) {
  switch (d.tool) {
    case 'hline': return { prices: [d.a.p], dates: [] };
    case 'vline': return { prices: [], dates: [d.a.t] };
    case 'cross': return { prices: [d.a.p], dates: [d.a.t] };
    case 'text':
    case 'brush': return { prices: [], dates: [] };
    case 'avwap': {
      const L = vwap(eng, d);
      return { prices: L.length ? [L[L.length - 1].v] : [], dates: [d.a.t] };
    }
    case 'reg': {
      const r = regression(eng, d);
      return { prices: r ? [r.v1, r.v2] : [], dates: [d.a.t, d.b.t] };
    }
    default: return { prices: [d.a.p, d.b.p, ...(d.c ? [d.c.p] : [])], dates: [d.a.t, d.b.t] };
  }
}

// o: { right, bottom, on(선택함), draft(그리는 중), C(색), font, family }
export function shapeOf(eng, d, o) {
  const { right, bottom, C } = o;
  const main = eng.panes[0];
  const s = { fills: [], lines: [], paths: [], arrows: [], texts: [], labels: [], handles: [], pts: [] };
  const a = eng.toXY(d.a);
  const b = eng.toXY(d.b ?? d.a);
  const c = d.c ? eng.toXY(d.c) : null;
  const near = o.on || o.draft; // 선택했거나 그리는 중일 때만 붙이는 글자
  const line = (p, q, style) => s.lines.push([p, q, style]);
  const fill = (pts, alpha, color) => s.fills.push({ pts, alpha, color });
  const label = (text, x, y, color, align) => s.labels.push({ text, x, y, color, align });
  const grip = (p, part) => s.handles.push({ x: p.x, y: p.y, part });
  const wide = (text) => { eng.ctx.font = o.font; return eng.ctx.measureText(text).width; };
  const head = (from, to, color) => {
    const w = 6 + (d.width || 2) * 1.5;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    s.arrows.push({ color, pts: [to, { x: to.x - w * Math.cos(ang - 0.45), y: to.y - w * Math.sin(ang - 0.45) }, { x: to.x - w * Math.cos(ang + 0.45), y: to.y - w * Math.sin(ang + 0.45) }] });
  };
  // 오르는 선은 끝점 왼쪽 위에, 내리는 선은 오른쪽 위에 적어 봉을 덜 덮음
  const slopeLabel = () => {
    if (!near) return;
    const text = `${rate(d.a.p, d.b.p)} · ${Math.abs(eng.idxAt(d.b.t) - eng.idxAt(d.a.t))}봉`;
    const upward = (b.y < a.y) === (b.x > a.x);
    label(text, upward ? Math.max(4, b.x - wide(text) - 10) : b.x + 10, b.y - 12);
  };
  // 높이가 좁아 겹치는 글자는 건너뛰며 적음
  const stack = (rows, place) => {
    let last = null;
    for (const r of rows) {
      if (last !== null && Math.abs(r.y - last) < 12) continue;
      last = r.y;
      label(r.text, place(r), r.y);
    }
  };
  s.pts = [a, b, ...(c ? [c] : [])];

  switch (d.tool) {
    case 'hline':
      line({ x: 0, y: a.y }, { x: right, y: a.y });
      grip({ x: right / 2, y: a.y }, 'all');
      s.pts = [a];
      break;
    case 'vline':
      line({ x: a.x, y: 0 }, { x: a.x, y: bottom });
      grip({ x: a.x, y: main.h / 2 }, 'all');
      s.pts = [a];
      break;
    case 'cross':
      line({ x: 0, y: a.y }, { x: right, y: a.y });
      line({ x: a.x, y: 0 }, { x: a.x, y: main.h });
      grip(a, 'all');
      s.pts = [a];
      break;
    case 'trend':
    case 'ray':
    case 'ext':
    case 'arrow':
      line(d.tool === 'ext' ? along(b, a) : a, d.tool === 'ray' || d.tool === 'ext' ? along(a, b) : b);
      if (d.tool === 'arrow') head(a, b);
      slopeLabel();
      grip(a, 'a'); grip(b, 'b');
      break;
    case 'curve': {
      // 곡선의 한가운데가 c를 지나게 하는 조절점. c가 없으면 직선이 됨
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const q = c ? { x: 2 * c.x - mid.x, y: 2 * c.y - mid.y } : mid;
      const pts = [];
      for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        pts.push({ x: (1 - u) ** 2 * a.x + 2 * u * (1 - u) * q.x + u * u * b.x, y: (1 - u) ** 2 * a.y + 2 * u * (1 - u) * q.y + u * u * b.y });
      }
      s.paths.push({ pts });
      grip(a, 'a'); grip(b, 'b'); if (c) grip(c, 'c');
      break;
    }
    case 'channel':
    case 'fibch': {
      grip(a, 'a'); grip(b, 'b'); if (c) grip(c, 'c');
      if (!c || Math.abs(b.x - a.x) < 1) { line(a, b); break; }
      const at = (x) => a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
      const off = c.y - at(c.x); // 기준선에서 세로로 벌어진 만큼
      const x0 = Math.min(a.x, b.x);
      const pt = (x, f) => ({ x, y: at(x) + off * f });
      const end = Math.max(right, x0 + 1);
      fill([pt(x0, 0), pt(end, 0), pt(end, 1), pt(x0, 1)], 0.07);
      for (const f of d.tool === 'channel' ? [0, 0.5, 1] : WIDE) line(pt(x0, f), pt(end, f), d.tool === 'channel' && f === 0.5 ? { width: 1, dash: [6, 5], soft: true } : undefined);
      if (d.tool === 'fibch') {
        const x = Math.min(right - 50, Math.max(a.x, b.x) + 6);
        stack(WIDE.map((f) => ({ text: `${(f * 100).toFixed(1)}%`, y: at(x) + off * f })).sort((p, q) => p.y - q.y), () => x);
      }
      break;
    }
    case 'pitchfork': {
      grip(a, 'a'); grip(b, 'b'); if (c) grip(c, 'c');
      if (!c) { line(a, b, { dash: [4, 4] }); break; }
      const m = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
      const out = (p) => along(p, { x: p.x + m.x - a.x, y: p.y + m.y - a.y });
      fill([b, out(b), out(c), c], 0.06);
      line(a, out(a)); line(b, out(b)); line(c, out(c));
      line(b, c, { width: 1 });
      break;
    }
    case 'reg': {
      const r = regression(eng, d);
      if (!r) { line(a, b, { dash: [4, 4] }); grip(a, 'a'); grip(b, 'b'); break; }
      const at = (i, v) => ({ x: eng.xOf(i), y: eng.y(main, v) });
      const gap = 2 * r.sd;
      fill([at(r.i1, r.v1 + gap), at(r.i2, r.v2 + gap), at(r.i2, r.v2 - gap), at(r.i1, r.v1 - gap)], 0.07);
      line(at(r.i1, r.v1), at(r.i2, r.v2), { width: 1, dash: [6, 5] });
      line(at(r.i1, r.v1 + gap), at(r.i2, r.v2 + gap));
      line(at(r.i1, r.v1 - gap), at(r.i2, r.v2 - gap));
      if (near) label(`${rate(r.v1, r.v2)} · ${r.i2 - r.i1}봉`, at(r.i2, r.v2).x + 8, at(r.i2, r.v2).y);
      const flip = eng.idxAt(d.a.t) > eng.idxAt(d.b.t);
      grip(at(flip ? r.i2 : r.i1, flip ? r.v2 : r.v1), 'a');
      grip(at(flip ? r.i1 : r.i2, flip ? r.v1 : r.v2), 'b');
      s.pts = [at(r.i1, r.v1 + gap), at(r.i2, r.v2 - gap)];
      break;
    }
    case 'fib': {
      const x1 = Math.min(a.x, b.x);
      const lv = (f) => b.y + (a.y - b.y) * f; // 0%는 끝점, 100%는 시작점
      fill([{ x: x1, y: lv(0.382) }, { x: right, y: lv(0.382) }, { x: right, y: lv(0.618) }, { x: x1, y: lv(0.618) }], 0.07);
      FIB.forEach((f) => line({ x: x1, y: lv(f) }, { x: right, y: lv(f) }));
      stack(FIB.map((f) => ({ text: `${(f * 100).toFixed(1)}%  ${eng.price(d.b.p + (d.a.p - d.b.p) * f)}`, y: lv(f) })), (r) => {
        const left = x1 - wide(r.text) - 10; // 봉을 가리지 않게 시작점 왼쪽에. 자리가 없으면 안쪽에
        return left >= 4 ? left : Math.max(4, x1 + 8);
      });
      line(a, b, { width: 1, dash: [3, 3], soft: true });
      grip(a, 'a'); grip(b, 'b');
      break;
    }
    case 'fibext': {
      grip(a, 'a'); grip(b, 'b'); if (c) grip(c, 'c');
      line(a, b, { width: 1, dash: [3, 3], soft: true });
      if (!c) break;
      line(b, c, { width: 1, dash: [3, 3], soft: true });
      const price = (f) => d.c.p + (d.b.p - d.a.p) * f; // 되돌림이 끝난 점에서 처음 움직임의 몇 배
      const y = (f) => eng.y(main, price(f));
      fill([{ x: c.x, y: y(0.618) }, { x: right, y: y(0.618) }, { x: right, y: y(1) }, { x: c.x, y: y(1) }], 0.07);
      EXT.forEach((f) => line({ x: c.x, y: y(f) }, { x: right, y: y(f) }));
      stack(EXT.map((f) => ({ text: `${(f * 100).toFixed(1)}%  ${eng.price(price(f))}`, y: y(f) })), (r) => {
        const left = c.x - wide(r.text) - 10;
        return left >= 4 ? left : Math.max(4, c.x + 8);
      });
      break;
    }
    case 'fibfan': {
      grip(a, 'a'); grip(b, 'b');
      s.paths.push({ pts: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], closed: true, style: { width: 1, dash: [3, 3], soft: true } });
      const thin = { width: Math.max(1, (d.width || 2) - 1) };
      const byPrice = (f) => ({ x: b.x, y: b.y + (a.y - b.y) * f });
      const byTime = (f) => ({ x: b.x + (a.x - b.x) * f, y: b.y });
      FAN.forEach((f) => line(a, along(a, byPrice(f)), f ? thin : undefined));
      FAN.slice(1).forEach((f) => line(a, along(a, byTime(f)), thin));
      const x = b.x + (b.x >= a.x ? 6 : -40);
      stack(FAN.map((f) => ({ text: `${f * 100}%`, y: byPrice(f).y })).sort((p, q) => p.y - q.y), () => x);
      break;
    }
    case 'rect':
    case 'measure': {
      const pts = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
      grip(a, 'a'); grip(b, 'b');
      if (d.tool === 'rect') {
        fill(pts, 0.1);
        s.paths.push({ pts, closed: true });
        label(`${rate(d.a.p, d.b.p)} · ${Math.abs(eng.idxAt(d.b.t) - eng.idxAt(d.a.t))}봉`, Math.min(a.x, b.x) + 6, Math.min(a.y, b.y) + 12);
        break;
      }
      // 재기: 오르면 빨강, 내리면 파랑
      const color = d.b.p >= d.a.p ? C.up : C.down;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      fill(pts, 0.1, color);
      s.paths.push({ pts, closed: true, style: { width: 1, color, dash: [] } });
      line({ x: mx, y: a.y }, { x: mx, y: b.y }, { width: 1.5, color, dash: [] });
      line({ x: a.x, y: my }, { x: b.x, y: my }, { width: 1.5, color, dash: [] });
      head({ x: mx, y: a.y }, { x: mx, y: b.y }, color);
      head({ x: a.x, y: my }, { x: b.x, y: my }, color);
      const bars = Math.abs(eng.idxAt(d.b.t) - eng.idxAt(d.a.t));
      const ms = Math.abs(d.b.t - d.a.t);
      const span = !isIntraday(eng.frame) ? `${Math.round(ms / 864e5)}일` : ms >= 864e5 ? `${Math.floor(ms / 864e5)}일 ${Math.round((ms % 864e5) / 36e5)}시간` : `${Math.floor(ms / 36e5)}시간 ${Math.round((ms % 36e5) / 6e4)}분`;
      const sign = d.b.p >= d.a.p ? '+' : '−';
      const top = Math.min(a.y, b.y);
      const y = top > 42 ? top - 28 : Math.max(a.y, b.y) + 14;
      label(`${sign}${eng.price(Math.abs(d.b.p - d.a.p))} (${rate(d.a.p, d.b.p)})`, mx, y, color, 'center');
      label(`${bars}봉 · ${span}`, mx, y + 16, color, 'center');
      break;
    }
    case 'ellipse': {
      const pts = [];
      for (let i = 0; i < 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        pts.push({ x: (a.x + b.x) / 2 + (Math.abs(b.x - a.x) / 2) * Math.cos(t), y: (a.y + b.y) / 2 + (Math.abs(b.y - a.y) / 2) * Math.sin(t) });
      }
      fill(pts, 0.1);
      s.paths.push({ pts, closed: true });
      grip(a, 'a'); grip(b, 'b');
      break;
    }
    case 'position': {
      // 기준(a)에서 목표(b)와 손절(c)까지. 기준보다 위는 빨강, 아래는 파랑
      const x1 = a.x;
      const x2 = Math.max(b.x, c ? c.x : b.x, a.x + 40);
      const tone = (p) => (p >= d.a.p ? C.up : C.down);
      const zone = (q, p) => {
        fill([{ x: x1, y: a.y }, { x: x2, y: a.y }, { x: x2, y: q.y }, { x: x1, y: q.y }], 0.13, tone(p));
        line({ x: x1, y: q.y }, { x: x2, y: q.y }, { color: tone(p) });
      };
      zone(b, d.b.p);
      if (c) zone(c, d.c.p);
      line({ x: x1, y: a.y }, { x: x2, y: a.y });
      const gain = Math.abs(d.b.p - d.a.p);
      const loss = c ? Math.abs(d.c.p - d.a.p) : 0;
      label(`목표 ${eng.price(d.b.p)} (${rate(d.a.p, d.b.p)})`, x2 + 8, b.y, tone(d.b.p));
      if (c) label(`손절 ${eng.price(d.c.p)} (${rate(d.a.p, d.c.p)})`, x2 + 8, c.y, tone(d.c.p));
      label(`기준 ${eng.price(d.a.p)}${loss ? ` · 손익비 1 : ${(gain / loss).toFixed(2)}` : ''}`, x2 + 8, a.y);
      grip({ x: x1, y: a.y }, 'a'); grip({ x: x2, y: b.y }, 'b'); if (c) grip({ x: x2, y: c.y }, 'c');
      s.pts = [{ x: x1, y: a.y }, { x: x2, y: b.y }, ...(c ? [{ x: x2, y: c.y }] : [])];
      break;
    }
    case 'text': {
      const size = TEXT_SIZES[(d.width || 2) - 1] ?? 14;
      const rows = (d.text || '').split('\n');
      eng.ctx.font = `${size}px ${o.family}`;
      const w = Math.max(...rows.map((r) => eng.ctx.measureText(r).width)) + 12;
      const h = rows.length * size * 1.4 + 6;
      const box = { x: a.x, y: a.y - size * 0.7 - 3, w, h, rows, size };
      s.texts.push(box);
      s.pts = [{ x: box.x, y: box.y }, { x: box.x + w, y: box.y + h }];
      break;
    }
    case 'brush': {
      const pts = (d.pts ?? [d.a, d.b]).map((p) => eng.toXYFine(p));
      s.paths.push({ pts });
      if (o.on) { grip(pts[0], 'all'); grip(pts[pts.length - 1], 'all'); }
      s.pts = pts;
      break;
    }
    case 'avwap': {
      const L = vwap(eng, d);
      if (!L.length) break;
      const pts = L.map((p) => ({ x: eng.xOf(p.i), y: eng.y(main, p.v) }));
      if (pts.length < 2) pts.push({ x: pts[0].x + eng.spacing / 2, y: pts[0].y });
      s.paths.push({ pts });
      if (near) label(`${eng.dateOf(eng.bars[L[0].i].time)}부터 평균 ${eng.price(L[L.length - 1].v)}`, pts[0].x + 8, pts[0].y - 14);
      grip(pts[0], 'a');
      s.pts = [pts[0]];
      break;
    }
    default:
      break;
  }
  return s;
}

// 그 자리에 모양이 있는지. 옅은 보조선은 빼고, 면은 테두리만 잡힘 (안쪽을 끌면 차트가 움직여야 하므로)
export function hits(s, x, y) {
  for (const [a, b, style] of s.lines) if (!style?.soft && segGap(x, y, a, b) <= 6) return true;
  for (const p of s.paths) {
    if (p.style?.soft) continue;
    const n = p.pts.length;
    for (let i = 0; i < (p.closed ? n : n - 1); i++) if (segGap(x, y, p.pts[i], p.pts[(i + 1) % n]) <= 6) return true;
  }
  return s.texts.some((t) => x >= t.x - 3 && x <= t.x + t.w + 3 && y >= t.y - 3 && y <= t.y + t.h + 3);
}
