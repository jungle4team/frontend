// 내 탭에 여러 개 놓는 블록: 종목을 따로 고르는 블록, 보기 전용 차트, 글·구분선·탭 나누기.
// 자리는 [id, 왼쪽, 위, 너비, 높이, 덧붙임?]. id는 '블록' 또는 '블록~2'. 덧붙임: s 종목, tf 봉, v 안쪽 화면, p·g 담긴 영역과 그 안의 탭
import { S, M, cv, NAME, go, esc, pct, cls, signed, fp, firstRange, picks, venueOf } from './core.js';
import { VIEW } from './blocks.js';
import { sym, tickOf } from '../src/market/index.js';
import { frameOf } from '../src/market/venue.js';
import { ChartEngine } from '../src/chart/ChartEngine.js';
import { family, loadFont } from './fonts.js';

export const typ = id => id.split('~')[0];
export const STOCKED = ['chart', 'book', 'trades', 'why', 'flow', 'info', 'cmp'];
export const DECO = ['txt', 'line', 'tabs'];
export const MULTI = [...STOCKED, ...DECO];
const item = id => S.my.find(i => i[0] === id);
export const opt = id => item(id)?.[5] ?? {};
export const pinOf = id => S.tab === 'my' ? opt(id).s : undefined;
export const pins = () => S.tab === 'my' ? [...new Set(S.my.map(i => i[5]?.s).filter(c => c && c !== S.sym))] : [];

/* 블록을 그리는 동안만 그 블록이 고른 종목과 안쪽 화면을 보는 것처럼 바꿔 둠 */
function asInst(id, f) {
  const o = opt(id), t = typ(id), was = { sym: S.sym, rg: S.rg, ev: S.ev, rgOff: S.rgOff, drag: S.drag, flow: S.flow };
  if (o.s && o.s !== S.sym) { S.sym = o.s; S.drag = false; firstRange() }
  if (o.v && t === 'flow') S.flow = o.v;
  try { return f() } finally { Object.assign(S, was) }
}
/* 고를 수 있는 종목: 관심, 보유, 최근 본 종목. 다른 종목은 검색해서 한 번 열면 여기에 나옴 */
export const symOptions = cur => [...new Map([...(cur ? [sym(cur)] : []), ...picks()].map(s => [s.code, s])).values()];
const stockPick = id => {
  const o = opt(id);
  return `<select class="my-sym" data-ms="${id}" aria-label="${NAME[typ(id)]} 종목" title="이 블록이 볼 종목"><option value="" ${o.s ? '' : 'selected'}>연동 · ${esc(sym(S.sym).name)}</option>${symOptions(o.s).map(s => `<option value="${s.code}" ${o.s === s.code ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`;
};
const pressed = v => `aria-selected="${v}" aria-pressed="${v}"`;
const own = c => c?.[0] === '#' ? c : ''; // 직접 고른 색. 나머지는 이름으로 적혀 있고 화면 색에 맞춰 index.html이 칠함
/* 편집 중에는 글 블록에 바로 적음. 안내 글은 비어 있을 때 CSS가 보여 줌 */
const writable = ' contenteditable="plaintext-only" spellcheck="false" role="textbox" aria-multiline="true" aria-label="글 내용" data-ph="글을 적어 주세요"';
const empty = (o, id) => S.edit && !S.my.some(i => i[5]?.p === id && (i[5].g ?? 0) === (o.cur ?? 0));
const DECOVIEW = {
  txt: o => { loadFont(o.f); return `<div class="my-tx" data-al="${o.al ?? 'c'}" data-c="${o.c ?? ''}"${S.edit ? writable : ''} style="--z:${o.z ?? 18}px;font-weight:${o.b ? 800 : 500}${family(o.f) ? `;font-family:${family(o.f)}` : ''}${own(o.c) ? `;color:${o.c}` : ''}">${esc(o.t ?? '')}</div>` },
  line: o => `<div class="my-ln ${o.d === 'v' ? 'v' : 'h'}" data-c="${o.c ?? ''}" style="--lw:${o.w ?? 2}px;--ls:${o.ls ?? 'solid'}"><i${own(o.c) ? ` style="border-color:${o.c}"` : ''}></i></div>`,
  tabs: (o, id) => `<div class="my-area" data-c="${o.c ?? ''}"><div role="tablist" aria-label="안쪽 탭">${(o.n ?? []).map((n, g) => `<button role="tab" data-mg="${id}" data-v="${g}" ${pressed(g === (o.cur ?? 0))}>${esc(n)}</button>`).join('')}</div>${empty(o, id) ? `<div class="my-area-empty"><button data-w="take" data-pop="take">+ 있는 블록 넣기</button><span>또는 블록을 여기로 끌어 놓아요</span></div>` : ''}</div>`,
};
/* 블록의 내용. 내 탭에서는 종목을 보는 블록의 이름 옆에 종목 고르는 상자를 붙임 */
export function render(id, s) {
  const t = typ(id);
  if (DECO.includes(t)) return DECOVIEW[t](opt(id), id);
  if (S.tab !== 'my' || !STOCKED.includes(t)) return VIEW[t](s);
  return asInst(id, () => VIEW[t](s)).replace(/<h2>(?:<i class="mark"[^>]*><\/i>)?(?:<b>[^<]*<\/b>)?/, m => m + stockPick(id));
}

/* ───────── 둘째부터의 차트: 봉만 보는 차트. 그리기와 지표 도구는 첫 차트에 있음 ───────── */
const TF = [['1m', '1분'], ['5m', '5분'], ['day', '일'], ['week', '주'], ['month', '월']];
const XC = new Map();
export function extraChart(id) {
  let c = XC.get(id);
  if (!c) {
    const n = document.createElement('div'); n.className = n.base = 'bd mc';
    n.innerHTML = '<h2 class="mc-bar"></h2><div class="mc-px px"></div><div class="mc-plot"></div>';
    n.addEventListener('click', e => { const b = e.target.closest('[data-mtf]'); if (b) { go.setOpt(id, { tf: b.dataset.mtf }); syncCharts() } });
    c = { n, E: null, key: '', head: '', px: '' }; XC.set(id, c);
  }
  return c.n;
}
const put = (c, part, el, html) => { if (c[part] !== html) { c[part] = html; el.innerHTML = html } };
/* 종목, 봉, 화면 색이 바뀌면 다시 넣고, 값만 움직이면 끝 봉만 바꿈 */
export function syncCharts(changed) {
  if (S.tab !== 'my') return;
  for (const [id, c] of XC) {
    if (!item(id) || !c.n.clientHeight) continue;
    const o = opt(id), code = o.s || S.sym, tf = o.tf || 'day', venue = venueOf(code), x = M.feed.quote(code, venue), d = x.price - x.prev;
    put(c, 'head', c.n.children[0], `<b>차트</b>${stockPick(id)}<span class="mc-tf" role="group" aria-label="봉">${TF.map(([v, n]) => `<button data-mtf="${v}" aria-pressed="${v === tf}">${n}</button>`).join('')}</span>`);
    const pick = c.n.querySelector('[data-ms]'); if (pick && pick.value !== (o.s ?? '')) pick.value = o.s ?? '';
    put(c, 'px', c.n.children[1], `<b>${fp(code, x.price)}<small>원</small></b><span class="${cls(d)}">${signed(d)} (${pct(x.prev ? (x.price / x.prev - 1) * 100 : 0)})</span><span class="sub">${esc(sym(code).name)}${venue === 'KRX' ? '' : ' · ' + venue}</span>`);
    const key = [code, tf, venue, S.look.type, S.look.ma, S.dark].join('|');
    if (c.key !== key) {
      const g = M.feed.bars(code, tf, venue); c.why = g.state === 'none' || g.state === 'fail' ? g.why : ''; if (g.state !== 'ok') { put(c, 'px', c.n.children[1], `<span class="sub">${c.why || '차트를 불러오는 중이에요'}</span>`); continue } // 아직 받는 중이면 다음에
      c.E ??= new ChartEngine(c.n.children[2]);
      c.E.price = v => v ? fp(code, v) : '0'; c.E.tick = v => tickOf(code, v);
      c.E.setData([...g.data], frameOf(tf, venue));
      c.E.setType(S.look.type); c.E.setMas(S.look.ma.slice(0, 3).map((n, k) => ({ n, color: ['#c99a2e', '#4a4f57', '#8b5cf6'][k] }))); c.E.setIndicators(['vol']); c.E.repaint();
      c.key = key;
    } else if (changed?.has(code)) { const last = M.feed.last(code, tf, venue); if (last) c.E.update(last) }
  }
}

/* 블록 이름 옆 상자에서 종목을 고름 */
cv.addEventListener('change', e => {
  const s = e.target.closest('[data-ms]'); if (!s) return;
  const id = s.dataset.ms; s.blur();
  if (s.value) M.feed.load?.(s.value)?.catch(() => {});
  go.setOpt(id, { s: s.value }); go.apply();
});
