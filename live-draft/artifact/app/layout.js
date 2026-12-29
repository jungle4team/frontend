// 블록의 자리, 움직임, 다시 그리기. 자리는 가로 48칸, 세로 24칸에 [왼쪽, 위, 너비, 높이]로 적음
import { S, M, ALL, STOCK, HANDS, NAME, SHORT, $, $$, cv, root, load, save, go, keepLook } from './core.js';
import { typ, DECO, render, pins, extraChart, syncCharts } from './multi.js';
import { VIEW } from './blocks.js';
import { chartNode, chartSized } from './chart.js';

export const GX = 48, GY = 24;
export const MIN = { chart: [14, 9], why: [7, 4], flow: [7, 5], info: [7, 5], cmp: [6, 4], book: [6, 7], trades: [5, 4], watch: [6, 5], order: [7, 12], acct: [8, 1],
  brIdx: [12, 4], brFlow: [10, 8], brSum: [9, 6], brIssue: [10, 8], brNews: [12, 8], brCal: [9, 7], acSum: [14, 4], acHold: [14, 6], acRsv: [9, 8], acOrd: [12, 7], anSum: [12, 4], anCurve: [9, 7], anFirst: [9, 5], anMix: [10, 8], txt: [3, 1], line: [1, 1], tabs: [12, 5] };
const own = k => !STOCK.includes(k); // 다른 화면의 칸
const TALL = new Set(['watch', 'info', 'brIssue', 'brNews', 'brCal', 'acHold', 'acOrd']); // 좁은 화면에서 높이를 정해 두고 안에서 넘겨 보는 블록
const MY0 = [['chart', 10, 0, 26, 14], ['watch', 0, 0, 10, 12], ['flow', 0, 12, 10, 12], ['why', 36, 0, 12, 8], ['order', 36, 8, 12, 16], ['info', 10, 14, 14, 10], ['book', 24, 14, 12, 10]];
let W = 0, H = 0, cw = 0, ch = 0, GAP = 7, REM = 16;
export const stack = () => innerWidth <= 1180;

const row = (L, ids, wt, x, y, w, h) => { const sum = ids.reduce((a, k) => a + wt[k], 0); let c = 0, at = 0; for (const k of ids) { c += wt[k]; const e = Math.round(c / sum * w); L[k] = [x + at, y, e - at, h]; at = e } };
/* 켜진 블록으로 빈칸 없이 채움. 양옆은 글자가 들어갈 만큼만, 나머지는 가운데가 가져감 */
const WT = { why: 3.2, flow: 3, info: 3.2, cmp: 2.4, trades: 1.7 }, NEED = { why: 21, flow: 20.5, info: 22, cmp: 18, trades: 13 };
function plan(on, big) {
  const L = {}, em = REM * .84, t = on.has('acct') ? 1 : 0, l0 = ['watch', 'book'].filter(k => on.has(k)), l = l0.length && on.has('trades') ? [...l0, 'trades'] : l0, b = Object.keys(WT).filter(k => on.has(k) && !l.includes(k)), lw = l.length ? Math.max(7, Math.ceil(em * 18.5 / cw)) : 0, rw = on.has('order') ? Math.max(8, Math.ceil(em * 22 / cw)) : 0, m = GX - lw - rw, n = GY - t;
  if (t) L.acct = [0, 0, GX, 1];
  const share = l.length === 3 ? [.31, .46, .23] : l.length === 2 ? l[1] === 'trades' ? [.62, .38] : [.48, .52] : [1]; let ly = t; l.forEach((k, i) => { const e = i === l.length - 1 ? GY : ly + Math.round(n * share[i]); L[k] = [0, ly, lw, e - ly]; ly = e });
  if (rw) L.order = [GX - rw, t, rw, n];
  if (big && on.has(big)) { const h = Math.round(n * .62); L[big] = [lw, t, m, h]; L.chart = [lw, t + h, m, n - h]; return L }
  const rows = []; let r = [], used = 0; for (const k of b) { const w = Math.ceil(NEED[k] * em / cw); if (r.length && used + w > m) { rows.push(r); r = []; used = 0 } r.push(k); used += w } if (r.length) rows.push(r);
  let h = rows.length ? rows.length === 1 ? 9 : 7 : 0; if (rows.length > 1 && ch && (n - h * rows.length) * ch < 280) h = 6; /* 낮은 화면에서는 아래 칸을 줄여 차트가 눌리지 않게 함 */
  rows.forEach((ids, i) => row(L, ids, WT, lw, GY - h * (rows.length - i), m, h)); L.chart = [lw, t, m, n - h * rows.length]; return L;
}
/* 영역(탭 나누기) 안의 블록은 자리를 영역의 왼쪽 위부터 셈. 화면의 자리로 바꿔 줌 */
export const absOf = (L, i) => { const a = i[5]?.p && L.find(x => x[0] === i[5].p); return a ? [a[1] + i[1], a[2] + i[2], i[3], i[4]] : i.slice(1, 5) };
export const shown = (L, i) => { if (!i[5]?.p) return true; const a = L.find(x => x[0] === i[5].p); return !!a && (a[5]?.cur || 0) === (i[5].g || 0) };
/* 좁은 화면에서 쌓는 순서. 영역 안의 블록은 영역의 탭 줄 바로 뒤에 모음 */
const stackOrder = (i, n) => { const a = i?.[5]?.p && S.my.find(x => x[0] === i[5].p); return a ? (a[2] * GX + a[1]) * 1e4 + 1 + i[2] * GX + i[1] : (n[1] * GX + n[0]) * 1e4 + 1 };
const myPlan = () => Object.fromEntries(S.my.filter(i => shown(S.my, i)).map(i => [i[0], absOf(S.my, i)]));
const layout = () => S.tab === 'stock' ? plan(S.on, S.big) : S.tab === 'my' && S.linked ? myPlan() : {}; // 나머지 화면은 블록 대신 account.js와 mypage.js가 그림
export const isOn = k => S.tab === 'my' ? S.my.some(i => typ(i[0]) === k) : S.on.has(k);
export const box = ([x, y, w, h]) => { const l = Math.round(x * cw), t = Math.round(y * ch); return [l, t, Math.round((x + w) * cw) - GAP - l, Math.round((y + h) * ch) - GAP - t] };

/* ───────── 움직임: 껍데기는 옛 자리에서 새 자리로 늘고 줄며 가고, 내용은 늘어나지 않고 따라가며 바뀜 ───────── */
const MOVE = { duration: 320, easing: 'cubic-bezier(.32,.72,0,1)' }, IN = { duration: 180, delay: 50, easing: 'ease-out', fill: 'backwards' }, OUT = { duration: 110, easing: 'ease-out', fill: 'forwards' }, SWAP = { duration: 180, easing: 'ease-out' };
export const calm = matchMedia('(prefers-reduced-motion:reduce)');
export const BK = {}; let uid = 0;
/* 칸이 새로 나타날 때 조금 커지며 떠오름. 상세 창의 블록과 내 계좌의 칸이 같이 씀 */
export const appear = el => el.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { ...IN, duration: 240, easing: MOVE.easing });
/* 블록을 놓는 층. 주식현황(상세 창)은 다른 화면 위에 뜨고, 그때만 층이 창 모양이 되고 뒤가 어두워짐.
   창은 data-act로 닫음: 창 밖(뒤의 어두운 곳)과 오른쪽 위의 닫기 단추 */
const stage = document.createElement('div'); stage.id = 'stage';
const scrim = Object.assign(document.createElement('button'), { id: 'scrim', tabIndex: -1 }); scrim.dataset.act = 'closeSheet'; scrim.dataset.v = 'out'; scrim.setAttribute('aria-hidden', 'true');
const shutBtn = Object.assign(document.createElement('button'), { className: 'sheet-x', textContent: '×' }); shutBtn.dataset.act = 'closeSheet'; shutBtn.setAttribute('aria-label', '상세 창 닫기'); shutBtn.title = '닫기 (Esc)';
cv.append(scrim, stage, shutBtn);
/* 창 밖을 누를 때 노치나 알림함, 차트 메뉴가 열려 있었으면 그것만 접고 창은 둠. 누르는 순간의 상태를 적어 둠 */
scrim.addEventListener('pointerdown', () => scrim.dataset.hold = $('#notch').dataset.s || !$('#inbox').hidden || document.activeElement?.matches('option') || cv.querySelector('details[open]') ? '1' : '');
/* 블록이 놓인 자리를 잴 기준. 좁은 화면에서는 층이 없어져서(display:contents) 바깥 칸을 씀 */
const base = () => stage.clientWidth ? stage : cv;
/* 블록 하나의 틀. 같은 블록을 더 놓으면 그때 만듦 */
function ensure(id) {
  if (BK[id]) return BK[id];
  const t = typ(id), el = document.createElement('section'); el.className = 'block out'; el.dataset.b = t; el.dataset.i = id; el.setAttribute('aria-label', NAME[t]); if (HANDS.has(t)) el.dataset.agent = 'off-limits'; el.innerHTML = '<div class="shell"></div><div class="halo"></div>'; stage.append(el);
  BK[id] = { k: id, el, shell: el.children[0], bd: null, pool: new Map(), an: [], vis: false, r: null }; go.blockMade?.(el);
  return BK[id];
}
for (const k of ALL) ensure(k);
const IDS = () => Object.keys(BK);
export const tone = () => S.dark ? 'dark' : 'light';
const FREE = { why: 26, flow: 28, info: 40, book: 34, trades: 24, watch: 34, order: 62, acct: 12, cmp: 20 };
function size(k, w, h) { const E = REM * .84, one = k === 'acct' && h != null && h < E * 5, px = .9, py = one ? 0 : .7; return { E, one, W: w - 2 * px * E, H: (h || 0) - 2 * py * E, w: (w - 2 * px * E) / E, h: h == null ? FREE[k] : (h - 2 * py * E) / E, u: ++uid } }
/* 한 번 만든 칸은 크기별로 간직해 두고 다시 씀 */
function take(b, w, h) {
  const t = typ(b.k);
  if (b.k === 'chart') { const n = chartNode(); if (!n.parentNode) b.shell.after(n); n.style.cssText = `width:${w}px;height:${h}px`; n.className = 'bd ' + tone(); chartSized(size('chart', w, h)); return [n, false] }
  if (t === 'chart') { const n = extraChart(b.k); if (!n.parentNode) b.shell.after(n); n.style.cssText = `width:${w}px;height:${h}px`; n.className = 'bd mc ' + tone(); return [n, false] }
  const key = w + ',' + h, P = b.pool; let n = P.get(key); if (!n) { n = document.createElement('div'); n.s = size(t, w, h); n.base = 'bd' + (n.s.one ? ' line' : ''); n.style.cssText = `width:${w}px;${h == null ? '' : `height:${h}px`}`; b.shell.after(n) }
  P.delete(key); P.set(key, n); for (const [q, m] of P) { if (P.size < 7) break; if (m !== n && m !== b.bd && m.classList.contains('zz')) { m.remove(); P.delete(q) } }
  n.className = n.base + ' ' + tone(); return [n, true];
}
const sleep = n => { if (n === chartNode() || n.classList.contains('mc')) return; n.className = n.base + ' zz ' + tone(); n.op = 0 };
/* 내용을 새로 넣거나 고친 뒤에 고르는 상자의 값을 맞춤. 다른 화면의 칸에만 씀 */
const synced = n => { for (const s of n.querySelectorAll('select')) { const o = s.querySelector('option[selected]'); if (o && s.value !== o.value) s.value = o.value } };
/* 글 블록에 적는 중이면 글은 그대로 두고 모양만 고침. 새로 그리면 한글이 합쳐지다 끊김 */
function restyle(k, n) {
  const a = document.activeElement; if (!a?.isContentEditable || !n.contains(a)) return false;
  tpl.innerHTML = render(k, n.s); const q = tpl.content.querySelector('[contenteditable]'); if (!q) return false;
  for (const t of q.attributes) if (a.getAttribute(t.name) !== t.value) a.setAttribute(t.name, t.value);
  return true;
}
/* 탭 나누기 영역에 직접 고른 색. 정해 둔 색은 index.html이 칠함 */
const tint = k => { if (typ(k) !== 'tabs') return; const c = S.my.find(i => i[0] === k)?.[5]?.c; BK[k].el.style.setProperty('--area', c?.[0] === '#' ? `color-mix(in srgb,${c} 20%,var(--panel))` : '') };
const fill = (k, n) => { tint(k); if (restyle(k, n)) return; n.innerHTML = render(k, n.s); if (own(typ(k)) || n.querySelector('.my-sym')) synced(n) };
/* 블록 이름으로 부르면 그 블록이 여러 개여도 모두 */
const each = ks => ks.flatMap(k => k.includes('~') ? [k] : IDS().filter(id => typ(id) === k));
/* 넘치는 블록을 한꺼번에 재고, 덜 중요한 것(data-x가 큰 것)부터 한꺼번에 덜어냄 */
function fit(L) {
  for (const n of L) n.querySelectorAll('[data-x][hidden]').forEach(x => x.hidden = false);
  for (let i = 0; i < 6; i++) { const out = []; for (const n of L) { const o = n.scrollHeight - n.clientHeight; if (o < 2) continue; let s = 0; for (const x of [...n.querySelectorAll('[data-x]:not([hidden])')].filter(x => !x.closest('.list,.pn')).sort((p, q) => q.dataset.x - p.dataset.x)) { if (s >= o) break; s += x.offsetHeight; out.push(x) } } if (!out.length) break; out.forEach(x => x.hidden = true) }
  for (const n of L) n.querySelectorAll('.evs,table.tb').forEach(m => { const c = m.matches('table') ? [...m.querySelectorAll('tr')] : [...m.children]; if (c.length > 1 && c.filter(x => !x.hidden).length < 2) m.hidden = true });
}
const VISIBLE = () => IDS().filter(k => BK[k].vis);
/* 상세 창은 200ms 동안 살짝 커지며 뜨고, 닫힐 때는 더 빠르게 사라짐. 움직임을 줄이도록 해 둔 컴퓨터에서는 흐려지기만 함 */
const EASE_OUT = 'cubic-bezier(.23,1,.32,1)';
let leaving = null, held = 0;
const sheetAnim = out => {
  const f = calm.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(.98)' }, { opacity: 1, transform: 'none' }], o = { duration: out ? 140 : 200, easing: EASE_OUT, direction: out ? 'reverse' : 'normal', fill: out ? 'forwards' : 'none' };
  return [stage.animate(f, o), scrim.animate([{ opacity: 0 }, { opacity: 1 }], o), shutBtn.animate([{ opacity: 0 }, { opacity: 1 }], o)];
};
/* 화면이 상세 창으로 바뀌었는지, 창에서 벗어났는지에 따라 층의 모양을 맞춤. 새로 열렸으면 true */
function sheet(anim) {
  const want = S.tab === 'stock', have = cv.classList.contains('detail');
  if (want) {
    if (leaving) { leaving.forEach(a => a.cancel()); leaving = null }
    if (have) return false;
    held = stack() ? scrollY : 0; cv.classList.add('detail'); if (stack()) scrollTo(0, 0); measure(); return true;
  }
  if (!have || leaving) return false;
  const done = () => { leaving?.forEach(a => a.cancel()); leaving = null; cv.classList.remove('detail'); if (stack()) scrollTo(0, held); measure(); apply({ anim: false }) };
  if (!anim || document.hidden || S.tab === 'my' || stack()) { leaving = null; cv.classList.remove('detail'); if (stack()) scrollTo(0, held); measure(); return false }
  leaving = sheetAnim(true); leaving[0].onfinish = done; return false;
}
export function apply({ anim = true, hold = null } = {}) {
  if (S.tab === 'my') for (const i of S.my) ensure(i[0]);
  M.feed.also?.(pins());
  const opened = sheet(anim); if (opened) anim = false;
  const R = base(), L = layout(), st = stack(), c0 = R.getBoundingClientRect(), z = c0.width / R.offsetWidth || 1, from = {}, stale = [], ghosts = {}; anim = anim && !document.hidden;
  if (anim) for (const k of IDS()) { const b = BK[k]; if (b.vis && k !== hold) { const q = b.shell.getBoundingClientRect(); from[k] = [(q.left - c0.left) / z + R.scrollLeft, (q.top - c0.top) / z + R.scrollTop, q.width / z, q.height / z, +getComputedStyle(b.bd).opacity]; b.el.querySelectorAll('.gh').forEach(g => g.op = +getComputedStyle(g).opacity) } }
  root.className = tone(); cv.classList.toggle('edit', S.edit);
  for (const k of IDS()) {
    const b = BK[k], n = L[k]; if (k === hold || !n && (!b.vis || leaving)) continue; // 창이 닫히는 동안에는 블록을 그대로 두고 창째로 흐려짐
    b.an.forEach(a => a.cancel()); b.an = []; b.el.querySelectorAll('.gh').forEach(g => { const o = g.op; sleep(g); g.op = o });
    if (!n) { b.vis = false; const bye = () => { if (!b.vis) b.el.classList.add('out') }; if (!anim) { bye(); continue } const a = b.el.animate(calm.matches ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1 }, { opacity: 0, transform: 'scale(.98)' }], OUT); b.an = [a]; a.onfinish = () => { bye(); a.cancel() }; continue }
    b.el.classList.remove('out'); const t = typ(k), mine = S.tab === 'my' ? S.my.find(i => i[0] === k) : null; const q = st ? [0, 0, W - GAP, t === 'chart' ? Math.round(REM * (innerWidth < 760 ? 26 : 32)) : TALL.has(t) ? Math.round(REM * 26) : null] : box(n); b.r = q;
    if (!st && mine?.[5]?.p) { q[0] += 4; q[2] -= 8; q[3] -= 4 } /* 영역 안의 블록은 영역 색이 둘레에 보이게 조금 안으로 */
    b.el.style.cssText = st ? `order:${S.tab === 'my' ? stackOrder(mine, n) : ['acct', 'chart', 'why', 'order'].indexOf(t) + 1 || 9};${q[3] ? `height:${q[3]}px` : ''}` : `left:${q[0]}px;top:${q[1]}px;width:${q[2]}px;height:${q[3]}px`;
    const head = S.edit && S.tab === 'my' && !st && !DECO.includes(t) && q[3] >= REM * 6.5 ? Math.round(REM * 2.1) : 0; // 낮은 블록은 이름 줄이 블록을 통째로 덮음
    b.el.classList.toggle('my-short', !head && !!S.edit && !DECO.includes(t));
    const [nb, old] = take(b, q[2], head ? q[3] - head : q[3]), o = b.bd; if (old) stale.push(b); if (nb !== o) { b.bd = nb; if (o) { if (from[k]) { o.classList.add('gh'); ghosts[k] = o } else sleep(o) } }
  }
  for (const b of stale) fill(b.k, b.bd); fit(stale.map(b => b.bd));
  if (st) for (const k in L) { const b = BK[k]; b.r = [b.el.offsetLeft, b.el.offsetTop, b.el.offsetWidth, b.el.offsetHeight] }
  for (const k in L) {
    const b = BK[k]; if (k === hold) continue; const f = from[k]; if (!anim) { b.vis = true; continue }
    if (!b.vis) { b.vis = true; b.an.push(appear(b.el)); continue }
    const [x, y, w, h] = b.r, dx = f[0] - x, dy = f[1] - y, mv = !calm.matches && (Math.abs(dx) + Math.abs(dy) + Math.abs(f[2] - w) + Math.abs(f[3] - h) > 1), t0 = { transform: `translate(${dx}px,${dy}px)` }, t1 = { transform: 'none' }, g = ghosts[k];
    if (mv) { const sc = [{ transform: `translate(${dx}px,${dy}px) scale(${f[2] / w},${f[3] / h})` }, t1]; b.an.push(b.shell.animate(sc, MOVE), b.bd.animate([t0, t1], MOVE)); if (typ(k) === 'chart' && Math.abs(f[2] - w) + Math.abs(f[3] - h) > 1) b.an.push(b.bd.animate([{ opacity: .25 }, { opacity: 1 }], IN)); if (g) b.an.push(g.animate([t0, t1], MOVE)) }
    if (g) { b.an.push(b.bd.animate([{ opacity: b.bd.op || 0 }, { opacity: 1 }], IN)); b.bd.op = 0; const a = g.animate([{ opacity: f[4] }, { opacity: 0 }], OUT); b.an.push(a); a.onfinish = () => { sleep(g); a.cancel() } }
  }
  syncCharts();
  enterTab();
  go.bars();
  for (const n of cv.children) if (n !== stage && n !== scrim && n !== shutBtn) n.inert = cv.classList.contains('detail'); // 창 뒤의 화면은 키보드로도 못 들어감
  if (opened && !document.hidden) sheetAnim(false);
}
/* 자리는 그대로이고 내용만 바뀔 때: 같은 구조면 바뀐 글자와 값만 고침. 구조가 달라진 곳이 있으면 true */
function patch(a, b, hot) {
  const x = [...a.childNodes], y = [...b.childNodes]; if (x.length !== y.length) { a.replaceChildren(...y); hot.add(a); return true } let ch = false;
  x.forEach((p, i) => { const q = y[i]; if (p.nodeName !== q.nodeName) { p.replaceWith(q); ch = true; return } if (p.nodeType === 3) { if (p.data !== q.data) { p.data = q.data; hot.add(p.parentElement) } return } if (p.nodeType !== 1) return;
    /* title은 툴팁이 data-tip으로 옮겨 놓음(app/tip.js). 그대로 두 이름을 같은 것으로 봄 */
    const moved = p.hasAttribute('data-tip');
    for (const t of q.attributes) { const n = moved && t.name === 'title' ? 'data-tip' : t.name; if (p.getAttribute(n) !== t.value) p.setAttribute(n, t.value) } for (const t of [...p.attributes]) if (t.name !== 'hidden' && !q.hasAttribute(t.name) && !(t.name === 'data-tip' && q.hasAttribute('title'))) p.removeAttribute(t.name); if (patch(p, q, hot)) ch = true }); return ch;
}
const tpl = document.createElement('template');
/* 블록이 아닌 칸(내 계좌)도 같은 방법으로 바뀐 글자와 값만 고침 */
export function morph(n, html) { tpl.innerHTML = html; patch(n, tpl.content, new Set()) }
/* 글자를 적는 중인 칸(keep)은 건드리지 않고 그 앞뒤만 새것으로 바꿈. 칸을 새로 만들면 한글이 합쳐지다 끊김 */
const BASE = CSS.supports('appearance', 'base-select');
const typing = n => { const a = document.activeElement; return a && n.contains(a) && a.matches('input:not([type=checkbox]),textarea') ? a : null };
function around(a, b, keep, sel) {
  const p = [...a.childNodes].find(c => c === keep || c.contains(keep)), L = [...b.childNodes], q = L.find(c => c.nodeType === 1 && (c.matches(sel) || c.querySelector(sel))); if (!p || !q) return false; const at = L.indexOf(q);
  while (a.firstChild !== p) a.firstChild.remove(); while (p.nextSibling) p.nextSibling.remove(); p.before(...L.slice(0, at)); p.after(...L.slice(at + 1));
  for (const t of q.attributes) if (t.name !== 'value' && p.getAttribute(t.name) !== t.value) p.setAttribute(t.name, t.value); for (const t of [...p.attributes]) if (t.name !== 'value' && !q.hasAttribute(t.name)) p.removeAttribute(t.name);
  return p === keep || around(p, q, keep, sel);
}
const keepTyping = (k, n) => { const t = typing(n); if (!t) return false; const sel = t.dataset.f ? `[data-f="${t.dataset.f}"]` : t.dataset.o ? `[data-o="${t.dataset.o}"]` : null; if (!sel) return false; tpl.innerHTML = render(k, n.s); return around(n, tpl.content, t, t.tagName.toLowerCase() + sel) };
// left가 true면 글자를 다 적고 칸을 떠나는 중. 누르고 있는 단추가 새것으로 바뀌면 누른 것이 사라지므로 값만 고침
export function refresh(ks, glide, left) {
  const hot = new Set(), re = [];
  for (const k of each(ks)) { const b = BK[k]; if (!b?.vis || typ(k) === 'chart') continue; const n = b.bd;
    /* 다른 화면의 칸: 언제나 바뀐 것만 고쳐서 스크롤과 적던 글자를 지킴. 긴 글을 적는 동안에는 건드리지 않음 */
    if (own(typ(k))) { tint(k); if (restyle(k, n) || n.contains(document.activeElement) && document.activeElement.matches('textarea')) continue; tpl.innerHTML = render(k, n.s); patch(n, tpl.content, hot); synced(n); continue }
    if (!left && typing(n) && keepScroll(n, () => keepTyping(k, n))) { re.push(n); continue } if (n.querySelector(BASE ? '.my-sym option:focus' : '.my-sym:focus')) continue; tpl.innerHTML = render(k, n.s); if (patch(n, tpl.content, hot)) re.push(n); if (n.querySelector('.my-sym')) synced(n) }
  if (re.length) fit(re); if (glide) hot.forEach(e => e.isConnected && e.animate([{ opacity: 0 }, { opacity: 1 }], SWAP));
}
/* 통째로 다시 그림. 적고 있던 칸과 스크롤 자리는 지킴 */
const keepScroll = (n, f) => { const y = n.querySelector('.list')?.scrollTop, v = f(), l = y && n.querySelector('.list'); if (l) l.scrollTop = y; return v };
export function redraw(...ks) {
  for (const k of each(ks)) { const b = BK[k]; if (!b.vis || typ(k) === 'chart') continue; if (own(typ(k))) { refresh([k]); continue } const n = b.bd; if (typing(n) && keepScroll(n, () => keepTyping(k, n))) { fit([n]); continue } const a = n.contains(document.activeElement) ? document.activeElement : null, id = a?.id, sel = a?.dataset.f ? `[data-f="${a.dataset.f}"]` : a?.dataset.o ? `[data-o="${a.dataset.o}"]${a.dataset.v ? `[data-v="${CSS.escape(a.dataset.v)}"]` : ''}` : id ? '#' + id : a?.dataset.act ? `[data-act="${a.dataset.act}"][data-v="${CSS.escape(a.dataset.v ?? '')}"]` : null, at = a?.selectionStart, y = n.querySelector('.list')?.scrollTop; fill(k, n); fit([n]); if (y) { const l = n.querySelector('.list'); if (l) l.scrollTop = y } const e = sel && n.querySelector(sel); if (e) { e.focus({ preventScroll: true }); if (at != null && e.setSelectionRange) try { e.setSelectionRange(at, at) } catch { /* 숫자 칸 */ } } }
}
export function repaintAll() { const L = VISIBLE().filter(k => typ(k) !== 'chart'); for (const k of L) fill(k, BK[k].bd); fit(L.map(k => BK[k].bd)); syncCharts() }

// ai가 true면 AI가 켜고 끄는 것. AI는 주문 단추가 있는 블록(HANDS)을 켜거나 끌 수 없고, 자리를 만들려고 줄이지도 않음
export function toggle(k, on = !isOn(k), ai = false) { if (ai && HANDS.has(k) || S.tab !== 'my' && own(k)) return false; if (on === isOn(k)) return true; if (S.tab === 'my') { if (myToggle(k, on, ai) === false) return false } else { S.on[on ? 'add' : 'delete'](k); if (S.big === k) S.big = null; keepLook() } apply(); return true }
/* AI가 바꾼 배치를 되돌림. 주문 블록은 지금 그대로 둠. from은 AI가 바꾼 뒤의 내 탭이라, 그때 바뀐 것만 되돌림 */
export function arrange(on, my, from) {
  if (on) { const o = S.on.has('order'); S.on = new Set(on); if (o) S.on.add('order'); if (S.big && !S.on.has(S.big)) S.big = null; keepLook() }
  if (my) myBack(my, from);
  apply();
}
/* 종목을 눌렀을 때: 내 탭에 종목을 보는 블록이 있으면 그 자리에서 종목만 바꾸고, 없으면 상세 창을 띄움 */
const BYSYM = ['chart', 'book', 'trades', 'why', 'flow', 'cmp', 'info', 'order'];
/* 탭에 지금 보는 종목을 따라가는 블록이 눈에 보이는지 */
const follows = L => L.some(i => BYSYM.includes(typ(i[0])) && !i[5]?.s && shown(L, i));
export function showSym(c) {
  const t = S.tab === 'home' && S.linked ? homeTab() : null;
  /* 홈에서 누르면 골라 둔 내 탭을 엶. 누른 종목이 먼저라서 탭의 시작 종목은 이번에는 쓰지 않음 */
  if (t && follows(t.id === D.cur ? S.my : t.my)) { myOpen(t.id); entered = t.id; go.sym(c); go.tab('my'); return }
  if (t) go.toast('홈', `'${t.name}' 탭에는 종목을 따라가는 블록이 없어서 상세 창을 열었어요.`);
  go.sym(c); if (!(S.tab === 'my' && S.my.some(i => BYSYM.includes(typ(i[0])) && !i[5]?.s))) go.tab('stock'); // 종목을 먼저 바꿔서 창이 그 종목으로 바로 열림
}
/* 상세 창의 지금 배치를 내 탭의 블록 목록으로. withHands가 아니면 주문 블록을 빼고 다시 채움 */
export const planStock = withHands => Object.entries(plan(new Set([...S.on].filter(k => withHands || !HANDS.has(k))), null)).map(([k, r]) => [k, ...r]);
export function enlarge(k) { S.big = S.big === k ? null : k; apply() }

/* ───────── 내 탭: 같은 블록을 직접 놓음. 탭을 여러 개 두고, 되돌리기 기록은 탭마다 따로 둠 ───────── */
const KEY = 'draft4-mytabs', hist = new Map(), hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3], copy = () => structuredClone(S.my);
export const valid = L => Array.isArray(L) && L.every(i => Array.isArray(i) && MIN[typ(i[0])] && (i.length === 5 || i.length === 6 && !!i[5] && typeof i[5] === 'object'));
/* 구분선은 길이만 바꿈. 두께 쪽은 늘 한 칸 */
export function thin(L) { for (const i of L) if (typ(i[0]) === 'line') i[i[5]?.d === 'v' ? 3 : 4] = 1; return L }
let D = load(KEY, null);
if (!Array.isArray(D?.list) || !D.list.every(t => t.name && valid(t.my))) { const old = load('draft4-my', null); D = { cur: 1, next: 2, list: [{ id: 1, name: '기본', my: valid(old) ? old : structuredClone(MY0) }] } } // 탭이 하나였을 때 저장한 배치는 '기본' 탭으로 옮김
const tab = () => D.list.find(t => t.id === D.cur) ?? D.list[0];
for (const t of D.list) thin(t.my);
D.cur = tab()?.id ?? 0; S.my = tab()?.my ?? [];
/* 지금 화면의 배치를 지금 탭에 적어 둠. 탭이 하나도 없으면 적을 곳이 없음 */
const stash = () => { const t = tab(); if (t) t.my = S.my };
const store = () => { stash(); save(KEY, D) };
const past = () => hist.get(D.cur) ?? hist.set(D.cur, { undo: [], redo: [] }).get(D.cur);
const keep = o => { if (JSON.stringify(o) === JSON.stringify(S.my)) return; const h = past(); h.undo.push(o); h.redo.length = 0; store() };
/* 탭을 바꾸고, 만들고, 이름을 바꾸고, 지움. 다시 그리기는 부르는 쪽에서 함 */
const open = id => { D.cur = id; S.my = tab()?.my ?? []; endEdit(); save(KEY, D) };
export const myTabs = () => D.list.map(t => ({ id: t.id, name: t.name, on: t.id === D.cur, start: t.start, follows: follows(t.id === D.cur ? S.my : t.my) }));
/* 홈에서 종목을 눌렀을 때 여는 화면. 적어 두지 않았거나 그 탭을 지웠으면 상세 창 */
export const homeTab = () => D.list.find(t => t.id === D.home);
export function setHomeTab(id) { if (id) D.home = id; else delete D.home; store() }
/* 탭의 시작 종목. 비워 두면 마지막에 보던 종목 그대로 */
export function myStart(code) { const t = tab(); if (!t) return; if (code) t.start = code; else delete t.start; store() }
/* 내 탭을 새로 볼 때 그 탭의 시작 종목을 띄움. 상세 창을 열었다 닫는 것은 새로 보는 것이 아님 */
let entered = null;
const enterTab = () => { const id = S.tab === 'my' || S.tab === 'stock' && S.opener === 'my' ? D.cur : null; if (id === entered) return; entered = id; const c = id && tab()?.start; if (c && c !== S.sym) queueMicrotask(() => go.sym(c)) };
export function myOpen(id) { if (id === D.cur || !D.list.some(t => t.id === id)) return false; stash(); open(id); return true }
export const MYMAX = 8; // 위 메뉴에 놓는 내 탭의 수
export function myAdd(name, my) { if (D.list.length >= MYMAX) return null; stash(); let n = name; for (let i = 2; D.list.some(t => t.name === n); i++) n = `${name} ${i}`; const t = { id: D.next++, name: n, my: structuredClone(my) }; D.list.push(t); open(t.id); return t.id }
export function myRename(id, name) { const t = D.list.find(t => t.id === id); if (t && name) { t.name = name; store() } }
export function myRemove(id) { const i = D.list.findIndex(t => t.id === id); if (i < 0) return null; stash(); const [t] = D.list.splice(i, 1); open(D.cur === id ? D.list[Math.max(0, i - 1)]?.id ?? 0 : D.cur); return { t, i } }
export function myRestore({ t, i }) { stash(); D.list.splice(i, 0, t); open(t.id) }
/* 블록 이름만 받아 탭을 채움. 가로로 긴 줄은 위에, 차트는 왼쪽에 크게, 나머지는 열에 나눠 담고 남는 높이는 최소 높이에 맞춰 나눔.
   자리가 모자라면 뒤의 것부터 빠짐 */
const STRIP = { acct: 2, brIdx: 4, acSum: 4, anSum: 5 };
export function lay(keys) {
  const out = [], K = [...new Set(keys)]; let top = 0;
  for (const k of K.filter(k => STRIP[k])) { if (top + STRIP[k] > 12) continue; out.push([k, 0, top, GX, STRIP[k]]); top += STRIP[k] }
  const rest = K.filter(k => !STRIP[k]), H = GY - top, need = L => L.reduce((s, k) => s + MIN[k][1], 0);
  const column = (x, w, L, y0 = top, hh = H) => { let y = y0; L.forEach((k, i) => { const h = i === L.length - 1 ? y0 + hh - y : Math.floor(MIN[k][1] * hh / need(L)); out.push([k, x, y, w, h]); y += h }) };
  if (rest.includes('chart')) {
    const side = [], under = []; for (const k of rest.filter(k => k !== 'chart')) (need([...side, k]) <= H ? side : under).push(k);
    const uh = under.length ? Math.min(H - MIN.chart[1], Math.max(...under.slice(0, 2).map(k => MIN[k][1]))) : 0, U = under.slice(0, 2).filter(k => MIN[k][1] <= uh), cw = side.length ? 28 : GX;
    out.push(['chart', 0, top, cw, H - (U.length ? uh : 0)]); U.forEach((k, i) => out.push([k, i * cw / U.length, top + H - uh, cw / U.length, uh])); if (side.length) column(cw, GX - cw, side);
  } else if (rest.length) {
    const C = Array.from({ length: Math.min(3, rest.length) }, () => []);
    for (const k of rest) { const c = [...C].sort((a, b) => need(a) - need(b))[0]; if (need([...c, k]) <= H) c.push(k) }
    const full = C.filter(c => c.length); full.forEach((c, i) => column(i * GX / full.length, GX / full.length, c));
  }
  return out;
}
/* 새 탭의 처음 모습. 말로 만들 때(ai)는 주문 단추가 있는 블록을 뺌 */
const at = L => () => L.map(i => [...i]);
export const PRESETS = {
  blank: { label: '빈 탭', name: '새 탭', my: at([]) },
  crash: { label: '급락 점검', name: '급락 점검', my: at([['watch', 0, 0, 9, 24], ['chart', 9, 0, 27, 24], ['why', 36, 0, 12, 10], ['flow', 36, 10, 12, 14]]) },
  open: { label: '장 시작 전', name: '장 시작 전', my: at([['brIdx', 0, 0, 48, 4], ['brSum', 0, 4, 16, 9], ['brFlow', 0, 13, 16, 11], ['brNews', 16, 4, 20, 20], ['brCal', 36, 4, 12, 20]]) },
  mix: { label: '한눈에 보기', name: '한눈에 보기', my: at([['brIdx', 0, 0, 48, 4], ['watch', 0, 4, 9, 20], ['chart', 9, 4, 27, 12], ['order', 36, 4, 12, 20], ['acHold', 9, 16, 17, 8], ['brIssue', 26, 16, 10, 8]]) },
  trade: { label: '매매 집중', name: '매매 집중', my: at([['chart', 0, 0, 28, 16], ['book', 28, 0, 10, 16], ['order', 38, 0, 10, 24], ['flow', 0, 16, 14, 8], ['trades', 14, 16, 10, 8], ['info', 24, 16, 14, 8]]) },
  stock: { label: '종목 상세 그대로', name: '종목 상세', my: ai => planStock(!ai) },
  brief: { label: '브리핑 그대로', name: '브리핑', my: at([['brIdx', 0, 0, 48, 4], ['brFlow', 0, 4, 16, 10], ['brSum', 0, 14, 16, 10], ['brIssue', 16, 4, 16, 20], ['brNews', 32, 4, 16, 12], ['brCal', 32, 16, 16, 8]]) },
  account: { label: '내 계좌 그대로', name: '내 계좌', my: at([['acSum', 0, 0, 48, 4], ['acHold', 0, 4, 48, 10], ['acRsv', 0, 14, 18, 10], ['acOrd', 18, 14, 30, 10]]) },
  analysis: { label: '계좌 분석 그대로', name: '계좌 분석', my: at([['anSum', 0, 0, 48, 5], ['anCurve', 0, 5, 30, 11], ['anFirst', 30, 5, 18, 11], ['anMix', 0, 16, 48, 8]]) },
};
export function presetBlocks(id, ai) { const L = PRESETS[id].my(ai); if (!ai || !L.some(i => HANDS.has(i[0]))) return L; return lay(L.map(i => i[0]).filter(k => !HANDS.has(k))) }
/* AI 되돌리기에 쓰는 모든 탭의 배치. 주문 단추가 있는 블록은 빼고 적음 */
export const mySnap = () => { stash(); return JSON.stringify({ cur: D.cur, list: D.list.map(t => ({ id: t.id, name: t.name, my: t.my.filter(i => !HANDS.has(typ(i[0]))) })) }) };
function myBack(to, from) {
  stash(); const after = new Map(from.list.map(t => [t.id, t])), before = new Set(to.list.map(t => t.id));
  D.list = D.list.filter(t => before.has(t.id) || !after.has(t.id)); // AI가 만든 탭은 지움
  for (const t of to.list) {
    const a = after.get(t.id); if (a && JSON.stringify(a.my) === JSON.stringify(t.my)) continue; // 그때 바뀌지 않은 탭
    let now = D.list.find(x => x.id === t.id); if (!now) D.list.push(now = { id: t.id, name: t.name, my: [] });
    /* 주문 단추가 있는 블록은 지금 자리에 두고 나머지를 되돌림. 그 자리와 겹치면 지금 모습을 그대로 둠 */
    const h = now.my.filter(i => HANDS.has(typ(i[0]))); if (h.some(o => t.my.some(i => !i[5]?.p && hit(i.slice(1), o.slice(1))))) continue;
    if (now.id === D.cur) past().undo.push(structuredClone(now.my)); // 손으로 되돌리기(Ctrl+Z)로도 돌아갈 수 있게
    now.my = [...structuredClone(t.my), ...h];
  }
  open(from.cur !== to.cur && D.list.some(t => t.id === to.cur) ? to.cur : tab()?.id ?? 0);
}
const free = (r, skip) => !S.my.some(i => i[0] !== skip && !i[5]?.p && hit(r, i.slice(1)));
function myToggle(k, on, ai) {
  if (!tab()) { if (!ai) go.say('내 탭을 먼저 만들어 주세요.'); return false }
  const o = copy(); if (!on) { S.my = S.my.filter(i => typ(i[0]) !== k); keep(o); return }
  const [mw, mh] = MIN[k]; let best = null; for (let h = Math.max(mh, 10); h >= mh && !best; h--) for (let w = Math.max(mw, 12); w >= mw && !best; w--) for (let y = 0; y <= GY - h && !best; y++) for (let x = 0; x <= GX - w; x++) if (free([x, y, w, h])) { best = [x, y, w, h]; break }
  if (!best) {
    const B = S.my.filter(i => !i[5]?.p && !DECO.includes(typ(i[0])) && (!ai || !HANDS.has(typ(i[0])))).sort((a, b) => b[3] * b[4] - a[3] * a[4]).find(i => i[3] - mw >= MIN[typ(i[0])][0] && i[4] >= mh || i[4] - mh >= MIN[typ(i[0])][1] && i[3] >= mw); if (!B) { if (!ai) go.say('자리가 없어요. 다른 블록을 줄이거나 꺼 주세요.'); return false }
    const [bw, bh] = MIN[typ(B[0])]; if (B[4] - mh >= bh && B[3] >= mw) { const h = Math.max(mh, Math.min(Math.floor(B[4] / 2), B[4] - bh)); B[4] -= h; best = [B[1], B[2] + B[4], B[3], h] } else { const w = Math.max(mw, Math.min(Math.floor(B[3] / 2), B[3] - bw)); B[3] -= w; best = [B[1] + B[3], B[2], w, B[4]] }
  }
  S.my.push([k, ...best]); keep(o);
}
export function endEdit() { S.edit = false }
/* 내 탭의 배치 바꾸기(app/myedit.js)가 받는 자판: 옮기기, 크기, 빼기, 끝내기 */
export const editKey = e => go.myKey?.(e) ?? false;

/* 배치 바꾸기가 쓰는 것: 칸 크기, 되돌리기 기록 */
export const cells = () => ({ cw, ch, gap: GAP }), snapshot = () => copy(), record = before => keep(before);
export const histSize = () => { const h = past(); return { undo: h.undo.length, redo: h.redo.length } };
/* 블록 하나의 덧붙임(종목, 봉, 글 모양 등)을 바꿈. hist가 false면 되돌리기 기록에 남기지 않음 */
go.setOpt = (id, p, hist = false) => {
  const before = copy(), i = S.my.find(x => x[0] === id); if (!i) return;
  const o = { ...i[5], ...p }; for (const k in o) if (o[k] === '' || o[k] == null) delete o[k];
  i.length = 5; if (Object.keys(o).length) i.push(o);
  hist ? keep(before) : store();
};
export function stepHistory(redo) { const h = past(), a = redo ? h.redo : h.undo; if (!a.length) return false; (redo ? h.undo : h.redo).push(copy()); S.my = a.pop(); store(); apply(); return true }

export function measure() { REM = parseFloat(getComputedStyle(root).fontSize); GAP = Math.round(REM * .4); const R = base(), w = R.clientWidth + GAP, h = R.clientHeight + GAP, same = w === W && h === H; W = w; H = h; cw = W / GX; ch = H / GY; cv.style.setProperty('--cw', cw + 'px'); cv.style.setProperty('--ch', ch + 'px'); return !same }
/* 블록 목록을 여닫아 폭이 바뀔 때는 블록이 미끄러지듯 옮겨 감 */
let soft = false; export const glideNext = () => { soft = true };
export function watchSize() {
  new ResizeObserver(() => { if (!measure() || stack() && BK.chart.r?.[2] === base().clientWidth) return; for (const k of IDS()) { const b = BK[k]; b.pool.forEach(n => { if (n !== b.bd) n.remove() }); b.pool.clear() } const o = IDS().map(k => BK[k].bd); const glide = soft; soft = false; apply({ anim: glide }); const drop = () => o.forEach(n => n && n.classList.contains('zz') && n.remove()); glide ? setTimeout(drop, 500) : drop() }).observe(cv);
}
Object.assign(go, { refresh, redraw, apply, toggle, enlarge });
export const dock = ['acct', 'watch', 'book', 'why', 'flow', 'info', 'cmp', 'trades', 'order'].map(k => [k, SHORT[k], NAME[k]]);
