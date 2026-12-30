// 행동 기록. 어떤 화면을 얼마나 봤고, 어떤 블록에서 무엇을 했는지만 남김.
// 이벤트 이름과 본 시간을 재는 방법은 팀의 '행동 로그 기획서'를 따름. 블록을 쓴 기록(block_action)은 기획서에 없어서 더한 것.
// 적은 글, 가격, 수량, 계좌번호는 남기지 않음. 주문, 취소, 체결은 주문을 저장하는 서버가 남기기로 해서 여기서는 주문 블록을 썼다는 것만 적음.
// 받아 줄 백엔드가 아직 없어서 이 브라우저에만 쌓음. 설정에서 끄고 지울 수 있음
import { S, NAME, HANDS, load, save, key, go } from './core.js';
import { act, E, INAME, TYPES } from './chart.js';
import { FRAME_GROUPS } from '../src/chart/frames.js';
import { myTabs } from './layout.js';

const KEY = key('draft4-log'), KEEP = { days: 90, rows: 3000 }; // 유형 판정에 최근 3개월이 필요함
const FRAME = Object.fromEntries(FRAME_GROUPS.flatMap(g => g.items.map(i => [i.key, i.label + '봉'])));
let on = load(key('draft4-log-on'), true), fresh = new Map(), view = null;
const old = () => { const L = load(KEY, []); return Array.isArray(L) ? L : [] };
/* 창을 두 개 띄워도 서로 지우지 않게, 저장할 때마다 저장해 둔 것에 새것만 더함. 같은 id는 새것으로 바꿈 */
function rows() { const m = new Map(old().map(e => [e.id, e])); fresh.forEach((e, k) => m.set(k, e)); const from = Date.now() - KEEP.days * 864e5; return [...m.values()].filter(e => Date.parse(e.at) > from).slice(-KEEP.rows) }
function flush() { if (!fresh.size) return; save(KEY, rows()); fresh = new Map() }
const put = e => { if (on) fresh.set(e.id, e) };
const event = (type, more) => ({ id: crypto.randomUUID(), type, at: new Date().toISOString(), ...more });

/* 화면을 본 시간. 창이 가려지면 멈추고, 돌아오면 같은 화면을 이어서 본 것으로 침. 한 화면을 본 것이 한 줄 */
const spot = () => { const s = S.big ?? S.tab, sym = S.big || S.tab === 'stock' || S.tab === 'my' && myTabs().some(t => t.on && t.follows) ? S.sym : null; return { screen: s, symbol: sym } };
function look() {
  const t = performance.now(); if (view && !view.off) { view.e.ms += Math.min(t - view.t, 5000); view.t = t; put({ ...view.e, ms: Math.round(view.e.ms) }) } // 컴퓨터가 잠들었던 시간은 치지 않음
  if (document.hidden || document.querySelector('.boot')) { if (view) view.off = true; return } // .boot: 처음 받는 중
  const n = spot(); if (view && view.e.screen === n.screen && view.e.symbol === n.symbol) { if (view.off) { view.off = false; view.t = t } return }
  view = { t, off: false, e: event('screen_view', { ...n, ms: 0 }) };
}

/* 블록에서 한 일. by는 손으로 했는지(hand) 말로 시켰는지(ai) */
export const saw = (block, action, by = 'hand', symbol = S.sym) => put(event('block_action', { block, action, by, symbol }));
const drew = action => put(event('chart_action', { action, by: go.byAI ? 'ai' : 'hand', symbol: S.sym }));
/* 차트를 바꾸는 함수는 손과 AI가 같은 것을 씀. 정말로 바뀌었을 때만 남김 */
const same = () => JSON.stringify([S.look, S.formulas]);
for (const [k, name] of Object.entries({ frame: v => 'frame:' + v, type: v => 'type:' + v, ind: (v, y) => `${y ? 'on' : 'off'}:${v}`, ma: () => 'on:ma', sr: () => 'on:sr', add: () => 'on:formula', off: () => 'off:all' })) {
  const f = act[k]; act[k] = (...a) => { const was = same(), r = f(...a); if (same() !== was) drew(name(...a)); return r };
}
const drawn = E.onDrawings; E.onDrawings = L => { drew('draw'); return drawn(L) };
/* 누른 것. 주문과 계좌 칸에서는 무엇을 눌렀는지도 적지 않음. 차트 안은 위에서 남김. 블록이 아닌 홈과 내 계좌의 칸도 같은 방법으로 */
const PANEL = { sum: 'acSum', hold: 'acHold', ord: 'acOrd' };
document.addEventListener('click', e => {
  const b = e.isTrusted && e.target.closest?.('button,summary'); if (!b || b.disabled || S.edit) return; const d = b.dataset, n = b.closest('.block'), z = n ? null : b.closest('.pn');
  const k = n ? n.dataset.b : z?.dataset.p ? PANEL[z.dataset.p] : z && S.tab === 'home' ? 'home.' + (b.closest('[data-hm]')?.dataset.hm ?? 'rank') : null; if (!k || k === 'chart') return;
  saw(k, HANDS.has(k) || PANEL[z?.dataset.p] ? 'use' : d.act ?? d.h ?? 'use', 'hand', d.act === 'sym' || d.act === 'star' ? d.v : k.startsWith('home') || z ? null : S.sym);
}, true);

setInterval(look, 1000); setInterval(flush, 10000);
document.addEventListener('visibilitychange', () => { look(); if (document.hidden) flush() }); addEventListener('pagehide', () => { look(); flush() });
put(event('session_start'));

/* ───────── 기록 쓰기 ───────── */
/* 최근 30일에 많이 쓴 블록과 차트 설정. 같은 블록을 1분 안에 여러 번 누른 것은 한 번으로 침 */
export function usage(days = 30) {
  const from = Date.now() - days * 864e5, B = new Map(), C = new Map(), last = new Map(); let n = 0;
  const hit = (M, k, t, tag) => { if (Math.abs(t - (last.get(tag + k) ?? 0)) < 6e4) return; /* 창을 두 개 띄우면 차례가 섞임 */ last.set(tag + k, t); M.set(k, (M.get(k) ?? 0) + 1); if (M === B) n++ };
  for (const e of rows()) {
    const t = Date.parse(e.at); if (t < from) continue;
    if (e.type === 'block_action') { if (NAME[e.block]) hit(B, e.block, t, 'b') }
    else if (e.type === 'chart_action') { hit(B, 'chart', t, 'b'); const [w, v] = e.action.split(':'); if (v && w !== 'off') hit(C, w === 'on' ? INAME[v] ?? '직접 만든 지표' : w === 'frame' ? FRAME[v] ?? v : TYPES[v] ?? v, t, 'c') }
    else if (e.type === 'screen_view' && NAME[e.screen] && e.ms >= 1000) hit(B, e.screen, t, 'b'); // 블록을 크게 본 것
  }
  const top = M => [...M].sort((a, b) => b[1] - a[1]); return { n, blocks: top(B), chart: top(C) };
}
export const logOn = () => on, logCount = () => rows().length;
export function setLog(v) { on = v; save(key('draft4-log-on'), v); if (!v) { fresh = new Map(); view = null } }
export function clearLog() { fresh = new Map(); view = null; save(KEY, []) }
export const events = () => { flush(); return old() };
