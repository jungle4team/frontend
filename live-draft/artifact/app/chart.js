// 차트 블록. 직접 만든 엔진(src/chart)에 도구줄, 지표 목록, 그리기, 구간 고르기를 붙임
import { ChartEngine, setTheme } from '../src/chart/ChartEngine.js';
import { FRAME_GROUPS, isIntraday, setShift } from '../src/chart/frames.js';
import { CHART_TYPES, DEFAULT_STYLE, DRAW_COLORS, DRAW_TOOLS } from '../src/chart/types.js';
import { TEXT_SIZES } from '../src/chart/shapes.js';
import { EXAMPLES, extrasOf, formula, srLevels, supports } from '../src/chart/extras.js';
import { sym, tickOf, snap } from '../src/market/index.js';
import { slotOf } from '../src/chart/frames.js';
import { VENUES, hasVenues, venueBar, venueVolume, frameOf } from '../src/market/venue.js';
import { S, A, M, $, $$, esc, won, pct, cls, signed, fp, q, p, movesOf, moveNow, stat, load, save, key as store, REAL, inWon, fx, go, keepLook, mark, isUSD, md, josa, badges, oldAt, money } from './core.js';

const FR = Object.fromEntries(FRAME_GROUPS.flatMap(g => g.items.map(i => [i.key, i.label]))), QUICK = ['1m', '5m', 'day', 'week', 'month'];
export const TYPES = Object.fromEntries(CHART_TYPES.map(t => [t.key, t.key === 'candle' ? '봉' : t.key === 'hollow' ? '속 빈 봉' : t.key === 'bar' ? '바' : t.key === 'line' ? '선' : t.label]));
/* 지표 목록: [열쇠, 이름, 기본값 설명]. 앞의 것은 엔진 안에, 뒤의 것은 extras.ts에 있음 */
export const GROUPS = [['추세', [['ma', '이동평균선'], ['ichimoku', '일목균형표', '9, 26, 52'], ['macd', 'MACD', '12, 26, 9'], ['env', '엔벨로프', '20, 5%'], ['sar', '파라볼릭 SAR', '0.02, 0.2'], ['adx', 'ADX', '14'], ['sr', '지지선과 저항선', '일봉 6개월']]], ['세기', [['rsi', 'RSI', '14'], ['stoch', '스토캐스틱', '14, 3, 3'], ['cci', 'CCI', '20']]], ['흔들림', [['bb', '볼린저밴드', '20, 2'], ['atr', 'ATR', '14']]], ['거래량', [['vol', '거래량'], ['vp', '매물대', '보이는 구간'], ['obv', 'OBV']]]];
export const INAME = Object.fromEntries(GROUPS.flatMap(g => g[1].map(i => [i[0], i[1]])));
const INNER = ['ma', 'bb', 'ichimoku', 'vp', 'vol', 'macd', 'rsi', 'stoch', 'obv'], OUTER = ['env', 'sar', 'adx', 'cci', 'atr'];
const PAL = {
  dark: { bg: '#101515', grid: '#1a2222', axis: '#26302f', text: '#d5dbdb', muted: '#93a0a0', tag: '#e9eded', tagText: '#0b0f0f', up: '#f4555e', down: '#5b95f9', upA: 'rgba(244,85,94,.5)', downA: 'rgba(91,149,249,.5)', plate: 'rgba(16,21,21,.82)', ink: '#e9eded', sel: '#e9eded', selA: 'rgba(233,237,237,.13)', band: 'rgba(233,237,237,.075)', strip: 'rgba(233,237,237,.045)', line: '#e9eded', bb: '#c98ad6', tenkan: '#7fb7c9', kijun: '#e58fb1', spanA: '#8fbf7f', spanB: '#d98aa8', chikou: '#8f9bf2', fast: '#dfb34c', slow: '#b57ae0', obv: '#9fc6b0', mas: ['#dfb34c', '#e9eded', '#b57ae0', '#e58fb1', '#9aa7d8'], soft: '#c9a06a' },
  light: { bg: '#f7f7f8', grid: '#e9e9ed', axis: '#d5d5da', text: '#2b2d30', muted: '#5f6267', tag: '#0e0f10', tagText: '#ffffff', up: '#d02d38', down: '#2360d3', upA: 'rgba(208,45,56,.45)', downA: 'rgba(35,96,211,.45)', plate: 'rgba(247,247,248,.86)', ink: '#0e0f10', sel: '#0e0f10', selA: 'rgba(14,15,16,.1)', band: 'rgba(14,15,16,.06)', strip: 'rgba(14,15,16,.045)', line: '#0e0f10', bb: '#9c4fae', tenkan: '#2f7d94', kijun: '#b83a6b', spanA: '#4c8a3c', spanB: '#b3476f', chikou: '#5a66c9', fast: '#a9760f', slow: '#8e55bd', obv: '#3f7d5c', mas: ['#a9760f', '#0e0f10', '#8e55bd', '#b83a6b', '#5a66c9'], soft: '#9a6a1f' },
};
const pal = () => PAL[S.dark ? 'dark' : 'light'];
const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`, dot = (x, y) => `M${x - 2} ${y}a2 2 0 1 0 4 0a2 2 0 1 0-4 0`;
/* 도구줄 아이콘: 봉 모양, 지표, 그리기 */
const CI = { type: 'M7 3v4M7 17v3M4.500 7h5v10h-5zM17 4v4M17 15v5M14.500 8h5v7h-5z', ind: 'M4 4v16h16M7 15l4-5 3 3 5-7', draw: 'M4 20l1.200-4.500L16 4.700a2.100 2.100 0 0 1 3 3L8.500 18.800zM14 6.800l3 3' };
const TI = { trend: `M6.500 17.500l11-11${dot(5, 19)}${dot(19, 5)}`, ray: `M6.500 17.500L21 3${dot(5, 19)}${dot(13, 11)}`, ext: `M3 21L21 3${dot(9, 15)}${dot(15, 9)}`, arrow: 'M5 19L19 5M10 5h9v9', hline: `M2 12h8M14 12h8${dot(12, 12)}`, vline: `M12 2v8M12 14v8${dot(12, 12)}`, cross: 'M12 3v18M3 12h18', curve: `M5 17C5 9 9 5 17 5${dot(5, 19)}${dot(19, 5)}`,
  channel: 'M3 15L15 3M9 21L21 9', pitchfork: 'M3 21l6-6M6 12l6 6M6 12l9-9M9 15l10-10M12 18l9-9', reg: `M3 19L21 7${dot(7, 11)}${dot(12, 18)}${dot(17, 6)}`, fib: 'M3 5h18M3 10h18M3 14h18M3 19h18', fibext: 'M3 20l5-10 4 6M14 15h7M14 10h7M14 5h7', fibch: 'M2 13L13 2M4 19L19 4M9 22L22 9', fibfan: 'M4 20V4M4 20L20 4M4 20l16-9M4 20h16',
  rect: 'M4 6h16v12H4z', ellipse: 'M3 12a9 6 0 1 0 18 0a9 6 0 1 0-18 0', brush: 'M3 17c2-6 6-8 7-5s1 7 4 6 3-8 7-12', text: 'M5 7V5h14v2M12 5v14M9 19h6', measure: 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2', position: 'M4 4h16v16H4zM4 13h16M12 10.500V6.500M9.500 8.500L12 6l2.500 2.500', avwap: `M4 4v16M4 14c4 0 5-6 9-6s4 3 7 1${dot(4, 14)}` };
const DASH = [['solid', '실선', ''], ['dash', '긴 점선', '6 4'], ['dot', '점선', '2 3']];
const line = (w, d) => `<svg class="ln2" viewBox="0 0 30 12" aria-hidden="true"><path d="M2 6H28" stroke="currentColor" stroke-width="${w}" stroke-dasharray="${DASH.find(x => x[0] === d)[2]}"/></svg>`;

const node = document.createElement('div'); node.className = 'bd'; node.dataset.chart = '';
node.innerHTML = '<div class="hd"><div class="id"></div><div class="px"></div><div class="ctl"></div></div><div class="plot"><div class="cbox"></div><p class="tip" role="status"></p><p class="few"></p><textarea class="dtext" rows="1" hidden spellcheck="false" aria-label="차트에 넣을 글" placeholder="글을 적고 Enter"></textarea><div class="sbar" hidden></div><form class="fx" hidden></form><div class="over" hidden></div></div>';
export const chartNode = () => node;
const H = { id: $('.id', node), px: $('.px', node), ctl: $('.ctl', node), plot: $('.plot', node), tip: $('.tip', node), few: $('.few', node), bar: $('.sbar', node), text: $('.dtext', node), fx: $('.fx', node), over: $('.over', node) };
setTheme({ ...pal(), font: '12px "Wanted Sans Variable","Wanted Sans","Malgun Gothic",sans-serif' });
export const E = new ChartEngine($('.cbox', node)); if (REAL) E.fitBars = 150;
const draws = load(store('draft4-drawings'), {}), pref = load('draft4-pen', { style: DEFAULT_STYLE, magnet: false }), hist = []; E.style = pref.style; E.textWidth = pref.textWidth ?? 2; E.magnet = pref.magnet; E.keep = !!pref.keep; E.hidden = !!pref.hidden;
let tool = null, rows = [], shown = '', wide = true, exT = 0, busy = false;

/* ───────── 되돌리기: 종목마다 바꾸기 전 모습을 쌓아 둠 ───────── */
const snapNow = () => ({ sym: S.sym, look: JSON.stringify(S.look), draw: draws[S.sym] ?? [], formulas: S.formulas });
export const chartNow = () => ({ ...Object.fromEntries(Object.entries(S.look).map(([k, v]) => ['look.' + k, JSON.stringify(v)])), formulas: JSON.stringify(S.formulas), ['draw.' + S.sym]: JSON.stringify(draws[S.sym] ?? []) });
export const histLen = () => hist.length, forgetHist = () => { hist.length = 0; ctl() };
export function chartBack(P, from, to) {
  const f = S.look.frame; if (to != null && hist.length === to) hist.length = from; else mark0(); for (const [k, v] of Object.entries(P)) { const x = JSON.parse(v); if (k === 'formulas') S.formulas = x; else if (k.startsWith('draw.')) { draws[k.slice(5)] = x; save(store('draft4-drawings'), draws) } else S.look[k.slice(5)] = x } keepLook(); look(f !== S.look.frame);
}
export const mark0 = () => { hist.push(snapNow()); if (hist.length > 60) hist.shift(); ctl() };
export function undo() { const h = hist.pop(); if (!h) return false; if (h.sym !== S.sym) go.sym(h.sym); const f = S.look.frame; S.look = JSON.parse(h.look); S.formulas = h.formulas; draws[h.sym] = h.draw; save(store('draft4-drawings'), draws); keepLook(); look(f !== S.look.frame); return true }

/* ───────── 엔진에 지금 설정을 넣음 ───────── */
// 고른 시장의 봉. 해외 종목과 ETF는 KRX뿐
const venueNow = () => hasVenues(S.sym) ? S.venue : 'KRX', venued = b => venueBar(b, venueNow(), tickOf(S.sym, b?.close)), frameNow = () => frameOf(S.look.frame, venueNow());
function theme() { const c = pal(); setTheme(c); setShift(M.feed.shift?.(S.sym) ?? 0); E.axisScale = inWon(S.sym) ? fx() : 1; E.price = v => v ? fp(S.sym, v) : '0'; E.tick = v => tickOf(S.sym, v) }
function extras() { const L = S.look, mine = S.formulas.filter(f => L.mine.includes(f.id)), c = pal(), x = rows.length ? extrasOf(rows, L.more, mine, { a: c.fast, b: c.slow, up: c.up, down: c.down, soft: c.soft }) : { lines: [], panes: [] }; E.setExtras(x.lines, x.panes) }
export function levels() {
  const c = pal(), L = [], h = S.linked ? A.now.holdings[S.sym] : null; if (h) L.push({ price: h.avg, color: c.soft, label: `내 평균 ${fp(S.sym, h.avg)}, ${h.qty}주, ${pct((q().price / h.avg - 1) * 100)}`, dash: [6, 4], faint: true, edge: true });
  for (const o of S.linked ? A.now.orders : []) if (o.code === S.sym && (o.state === '대기' || o.state === '예약')) L.push({ price: o.state === '예약' ? o.when.price : o.price, faint: !!o.hold, color: o.side === 'buy' ? c.up : c.down, label: `${o.state === '예약' ? (o.hold ? '멈춘 예약' : '예약') : '대기'} ${o.side === 'buy' ? '매수' : '매도'} ${o.left}주`, dash: [2, 3], at: .5, edge: true });
  for (const a of S.linked ? go.alerts?.() ?? [] : []) if (a.sym === S.sym && a.on) L.push({ price: a.price, color: c.muted, label: `알림 ${fp(S.sym, a.price)} ${a.op}`, dash: [1, 4], at: .25 });
  if (S.look.sr) { const D = M.feed.days(S.sym), s = supports(D, S.look.sr, v => snap(S.sym, v)); L.push(...srLevels(s, c.up, c.down)) } E.setLevels(L);
}
export function fills() {
  const L = new Map(), f = frameNow(); for (const o of S.linked ? A.now.orders : []) if (o.code === S.sym) for (const x of o.fills) {
    const day = Date.parse((x.day ?? o.day) + 'T00:00:00Z'), t = isIntraday(f) ? day + (+x.time.slice(0, 2) * 60 + +x.time.slice(3, 5) - (M.feed.shift?.(S.sym) ?? 0)) * 6e4 : day, late = isIntraday(f) && !f.endsWith('+') && x.time > '15:30:59' && !M.feed.shift?.(S.sym), k = slotOf(f, t) + o.side, z = L.get(k) ?? { time: t, side: o.side, qty: 0, sum: 0, day }; if (late) continue; /* 정규장 뒤의 체결은 KRX 분봉에 자리가 없음 */ z.qty += x.qty; z.sum += x.qty * x.price; L.set(k, z);
  }
  E.setFills([...L.values()].map(z => ({ time: z.time, side: z.side, text: `${md(z.day)} ${z.side === 'buy' ? '매수' : '매도'} ${won(z.qty)}주, ${fp(S.sym, z.sum / z.qty)}` })));
}
/* 봉이 모자라서 못 그리는 지표와 그 이유. 옛날 봉을 다 받은 뒤에만 말함 */
const NEED = { ichimoku: 52, bb: 20, macd: 34, rsi: 15, stoch: 18, env: 20, adx: 28, cci: 20, atr: 14 }, UNIT = { day: '일', week: '주', month: '개월', year: '년' };
export const maName = n => `${n}${UNIT[S.look.frame] ?? '봉 평균'}선`;
export function fewText() {
  const n = rows.length, L = S.look; if (!n || !M.feed.whole(S.sym, L.frame, venueNow())) return ''; const no = [...(L.on.includes('ma') ? L.ma.filter(m => m > n).map(maName) : []), ...[...L.on, ...L.more].filter(k => NEED[k] > n).map(k => INAME[k])]; if (!no.length) return '';
  const a = n < 260 && L.frame === 'day' ? M.feed.about(S.sym) : null, d = a?.state === 'ok' ? a.data.listed : null; return `${d && Date.now() - d < 400 * 864e5 ? `${md(d)}에 상장해서 ` : ''}봉이 ${n}개예요. ${josa(no.join(', '), '은')} 봉이 더 쌓이면 그려져요.`;
}
const few = () => { const t = fewText(); if (H.few.textContent !== t) H.few.textContent = t };
export function marks() {
  const m = moveNow(), [a, b] = S.rg ?? []; E.setMarkers(S.look.moves && !isIntraday(S.look.frame) ? movesOf().map(x => ({ id: x.id, time: x.from, to: x.to, kind: '뉴스', label: pct(x.pct, 1), up: x.pct >= 0 })) : []);
  const whole = m && m.from === a && m.to === b; E.setSelected(whole && !S.rgOff ? m.id : null); const z = S.rg && stat(a, b); E.setRange(S.rg && !S.rgOff ? { from: a, to: b, label: m && m.title !== '맞는 소식 없음' ? m.title : S.drag ? '여기까지' : '확인된 이유 없음', pct: pct(z.pct, 1), up: z.pct >= 0 } : null);
}
export function look(fresh = false) {
  if (typing && typing.sym !== S.sym) endText(true);
  const L = S.look; theme(); const key = S.sym + '|' + L.frame + '|' + venueNow(), g = M.feed.bars(S.sym, L.frame, venueNow());
  if (g.state !== 'ok') { H.over.hidden = false; H.over.innerHTML = g.state === 'load' ? '<div class="wait"><i></i><i></i><i></i><span>차트를 불러오는 중이에요</span></div>' : `<div class="none">${g.why}${g.state === 'fail' ? '<button data-act="retry">다시 불러오기</button>' : ''}</div>`; if (key !== shown) { rows = []; E.setData([], L.frame); shown = '' } H.few.textContent = ''; ctl(); return }
  H.over.hidden = true; if (fresh || key !== shown) { rows = g.data.map(venued); shown = key; E.setData(rows, frameNow()); E.unpick(); fillUp() }
  E.base = rows.length === 1 && L.frame === 'day' ? q().prev || null : null; E.setType(L.type); const c = pal(); E.setMas(L.ma.map((n, i) => ({ n, color: c.mas[i % c.mas.length] }))); E.setIndicators(L.on.filter(k => INNER.includes(k))); extras(); levels(); fills(); marks(); E.setDrawings(draws[S.sym] ?? []); E.repaint(); head(); ctl(); few();
}
/* 시세가 움직일 때마다 끝 봉만 바꿈 */
export function tick() {
  if (!shown || shown !== S.sym + '|' + S.look.frame + '|' + venueNow()) return look(); const b = venued(M.feed.last(S.sym, S.look.frame, venueNow())); if (!b) return; const n = rows.length - 1; if (n >= 0 && rows[n].time === b.time) rows[n] = b; else if (n < 0 || b.time > rows[n].time) rows.push(b); else return;
  E.update(b); head(); const t = performance.now(); if (t - exT > 1000) { exT = t; few(); if (S.look.more.length || S.look.mine.length) extras(); if (A.now.holdings[S.sym]) levels() }
}
/* 실제 분봉은 한 번에 두 시간씩만 와서, 처음에는 화면이 찰 만큼 이어서 받음 */
const fillUp = () => { if (REAL && isIntraday(S.look.frame) && rows.length && rows.length < 130) setTimeout(() => E.onEdge(), 60) };
E.onEdge = async () => { if (busy || !rows.length) return; busy = true; const key = shown, L = await M.feed.older(S.sym, S.look.frame, venueNow()); if (L && key === shown) { const n = rows.length; rows = L.map(venued); E.extend(rows); extras(); marks(); if (rows.length > n) setTimeout(fillUp, 60) } few(); setTimeout(() => busy = false, L ? 0 : 3000) };

/* ───────── 머리글과 도구줄 ───────── */
/* 머리줄이 넘치면 고가, 저가, 거래량을 먼저 접고, 그래도 넘치면 단추를 아랫줄로 내림. 끝의 단추가 잘리지 않게 */
function fitHead() {
  const hd = H.ctl.parentNode; node.classList.remove('hd-lean', 'hd-two'); if (hd.scrollWidth <= hd.clientWidth) return;
  node.classList.add('hd-lean'); if (hd.scrollWidth > hd.clientWidth) node.classList.add('hd-two');
}
function head() {
  const x = M.feed.quote(S.sym, venueNow()), y = sym(S.sym), d = x.price - x.prev, id = `<b>${y.name}</b><small>${S.sym}${wide ? ' ' + y.board : ''}</small>${badges(y).map(b => `<em title="${b[1]}">${b[0]}</em>`).join('')}`; if (H.id.innerHTML !== id) H.id.innerHTML = id;
  const us = isUSD(S.sym) && !inWon(S.sym); H.px.innerHTML = `<b>${fp(S.sym, x.price)}${us ? '' : '<small>원</small>'}</b><span class="${cls(d)}">${us ? mark(d) + Math.abs(d).toFixed(2) : signed(inWon(S.sym) ? d * fx() : d)} (${pct(x.prev ? (x.price / x.prev - 1) * 100 : 0)})</span>${oldAt() ? `<span class="oldv">${oldAt()} 가격</span>` : ''}${isUSD(S.sym) ? `<span class="seg cur" role="group" aria-label="돈 단위" style="--n:2;--i:${S.won ? 1 : 0}"><i></i><button data-act="cur" data-v="달러" aria-pressed="${!S.won}">달러</button><button data-act="cur" data-v="원" aria-pressed="${S.won}">원</button></span>` : ''}${wide ? `<span class="sub ex">고가 <b>${fp(S.sym, x.high)}</b> 저가 <b>${fp(S.sym, x.low)}</b> 거래량 <b>${won(venueVolume(x.volume, venueNow(), M.feed.days(S.sym).at(-1).time) / 1e4)}만</b></span>` : ''}`; fitHead();
}
const chk = (k, n, on, note = '', tail = '') => `<label><input type="checkbox" data-c="ind" data-v="${k}" ${on ? 'checked' : ''}>${n}${note ? `<small>${note}</small>` : ''}${tail}</label>`;
let open = '';
function ctl() {
  const L = S.look, n = L.on.length + L.more.length + L.mine.length + (L.sr ? 1 : 0), D = draws[S.sym] ?? []; open = $('details[open]', H.ctl)?.dataset.d ?? '';
  const dd = (k, t, body, cls2 = '', name = '') => `<details class="dd ${cls2}" data-d="${k}" ${open === k ? 'open' : ''}><summary${name ? ` aria-label="${name}" title="${name}"` : ''}>${t}</summary><div class="pop ${k}">${body}</div></details>`, b = (c, v, t, on) => `<button data-c="${c}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  const market = hasVenues(S.sym) ? `<span class="seg" role="group" aria-label="시장" style="--n:3;--i:${VENUES.indexOf(S.venue)}"><i></i>${VENUES.map(v => b('venue', v, v, v === S.venue)).join('')}</span>` : '';
  H.ctl.innerHTML = market + `<span class="tfg"><span class="seg" role="group" aria-label="봉 주기" style="--n:${QUICK.length};--i:${QUICK.indexOf(L.frame)}"><i ${QUICK.includes(L.frame) ? '' : 'hidden'}></i>${QUICK.map(f => b('frame', f, FR[f], f === L.frame)).join('')}</span>`
    + dd('frame', QUICK.includes(L.frame) ? '' : FR[L.frame], FRAME_GROUPS.map(g => `<h3>${g.title}</h3><div class="grid4">${g.items.map(i => b('frame', i.key, i.label, i.key === L.frame)).join('')}</div>`).join(''), QUICK.includes(L.frame) ? '' : 'has', '다른 봉 주기') + '</span><span class="tools">'
    + dd('type', ic(CI.type), CHART_TYPES.map(t => b('type', t.key, TYPES[t.key], t.key === L.type)).join(''), '', `봉 모양: ${TYPES[L.type]}`)
    + dd('ind', ic(CI.ind) + (n ? `<b>${n}</b>` : ''), GROUPS.map(([g, I]) => `<h3>${g}</h3>${I.map(([k, t, note]) => chk(k, t, k === 'sr' ? !!L.sr : L.on.includes(k) || L.more.includes(k), k === 'ma' ? '' : note, k === 'ma' ? `<input class="per" data-c="ma" value="${L.ma.join(', ')}" aria-label="이동평균선 기간. 쉼표로 나눠 다섯 개까지">` : '')).join('')}`).join('')
      + `<h3>내 수식</h3>${S.formulas.map(f => `<label><input type="checkbox" data-c="mine" data-v="${f.id}" ${L.mine.includes(f.id) ? 'checked' : ''}><i class="dotc" style="background:${f.color}"></i>${esc(f.name)}<button type="button" data-c="fxEdit" data-v="${f.id}">고치기</button></label>`).join('')}<button data-c="fxNew">수식 만들기</button><h3>표시</h3>${`<label><input type="checkbox" data-c="moves" ${L.moves ? 'checked' : ''}>크게 움직인 날 이름표</label>`}${n ? '<button data-c="indOff">지표 모두 끄기</button>' : ''}`, '', n ? `지표 ${n}개 켬` : '지표')
    + dd('draw', ic(tool ? TI[tool] : CI.draw), [...new Set(DRAW_TOOLS.map(t => t.g))].map(g => `<h3>${g}</h3><div class="grid2">${DRAW_TOOLS.filter(t => t.g === g).map(t => b('tool', t.key, ic(TI[t.key]) + (t.short ?? t.label), t.key === tool)).join('')}</div>`).join('')
      + `<label class="ln"><input type="checkbox" data-c="magnet" ${E.magnet ? 'checked' : ''}>자석<small>시가, 고가, 저가, 종가에 붙이기</small></label><label><input type="checkbox" data-c="keep" ${E.keep ? 'checked' : ''}>이어서 그리기<small>Esc를 누를 때까지</small></label><label><input type="checkbox" data-c="hidden" ${E.hidden ? 'checked' : ''}>그림 숨기기</label><button data-c="wipe" ${D.length ? '' : 'disabled'}>그림 모두 지우기 ${D.length || ''}</button>`, tool ? 'has' : '', tool ? `그리는 중: ${DRAW_TOOLS.find(t => t.key === tool).label}` : '그리기')
    + `<button class="ic" data-c="undo" ${hist.length ? '' : 'disabled'} aria-label="되돌리기" title="되돌리기 (Ctrl+Z)">${ic('M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12h-1').replace('0 0 24 24', '0 1 24 24')}</button>`
    + (hasVenues(S.sym) ? `<button class="ic pairbtn" data-act="pair" aria-label="두 종목 나란히 보기" title="두 종목 나란히 보기">${ic('M4 5h6.500v14H4zM13.500 5H20v14h-6.500z')}</button>` : '') + '</span>'; /* 홈에서 열 때는 상세 창이 되기 전에 그려져서, 늘 넣고 보이는 것은 모양에서 정함 */ fitHead();
}
export function chartSized(s) { const w = s.w >= 84; node.classList.toggle('two', s.w < 66); if (w !== wide) { wide = w; head() } else fitHead() }

/* ───────── 바꾸는 일. 단추와 AI가 똑같이 이 함수들을 부름 ───────── */
let tipT = 0;
export const act = {
  tip(t) { H.tip.textContent = t; clearTimeout(tipT); tipT = setTimeout(() => { if (H.tip.textContent === t) H.tip.textContent = '' }, 5000) },
  frame(f) { if (!FR[f] || f === S.look.frame) return; mark0(); S.look.frame = f; keepLook(); look(true) },
  type(t) { if (!TYPES[t] || t === S.look.type) return; mark0(); S.look.type = t; keepLook(); look() },
  ind(k, on) {
    const L = S.look; if (k === 'sr') { mark0(); L.sr = on ? L.sr ?? { span: 3, by: 'tail' } : null; if (on && L.frame !== 'day') { L.frame = 'day'; keepLook(); return look(true) } } else { const a = INNER.includes(k) ? L.on : OUTER.includes(k) ? L.more : null; if (!a || a.includes(k) === on) return; mark0(); on ? a.push(k) : a.splice(a.indexOf(k), 1) } keepLook(); look();
  },
  ma(L) { const n = [...new Set(L)].filter(v => v >= 2 && v <= 400).slice(0, 5).sort((a, b) => a - b); if (!n.length) return []; mark0(); S.look.ma = n; if (!S.look.on.includes('ma')) S.look.on.push('ma'); keepLook(); look(); return n },
  sr(set) { mark0(); S.look.sr = set; S.look.frame = 'day'; keepLook(); look(true); return supports(M.feed.days(S.sym), set, v => snap(S.sym, v)) },
  off() { mark0(); Object.assign(S.look, { on: [], more: [], mine: [], sr: null }); keepLook(); look() },
  add(f) { mark0(); const i = S.formulas.findIndex(x => x.id === f.id); S.formulas = i < 0 ? [...S.formulas, f] : S.formulas.map(x => x.id === f.id ? f : x); if (!S.look.mine.includes(f.id)) S.look.mine.push(f.id); keepLook(); look() },
  tool(t) { if (t && E.hidden) { E.hidden = pref.hidden = false; save('draft4-pen', pref) } tool = t; E.setTool(t); H.tip.textContent = t ? `${DRAW_TOOLS.find(d => d.key === t).hint}. 그만두려면 Esc` : ''; ctl() },
  wipe() { if (!(draws[S.sym] ?? []).length) return; mark0(); draws[S.sym] = []; save(store('draft4-drawings'), draws); E.setDrawings([]); ctl() },
  last(n) { E.showLast(n) },
};
export const drawingCount = () => (draws[S.sym] ?? []).length;

E.onDrawings = L => { hist.push(snapNow()); draws[S.sym] = L; save(store('draft4-drawings'), draws); ctl() };
E.onTool = () => { tool = null; H.tip.textContent = ''; ctl() }; E.onUndo = undo;
E.onMarker = id => go.pick(id); E.onClear = () => { S.rgOff = true; marks() }; E.onRange = (a, b, done) => { go.pick(null, a, b, !done); if (done && !load('draft4-tip', 0)) { save('draft4-tip', 1); act.tip('구간을 골랐어요. 차트를 옮길 때는 휠을 누른 채 끌어 주세요.') } };

/* 그린 것을 누르면 뜨는 막대: 옮기는 손잡이, 색, 굵기, 선 모양, 잠그기, 지우기 */
let picked = null, menu = '';
E.onPick = (id, x, y) => { picked = id; menu = ''; H.bar.hidden = !id; if (id) { H.bar.style.left = x + 'px'; H.bar.style.top = y + 'px'; bar() } };
const cur = () => (draws[S.sym] ?? []).find(d => d.id === picked), ink = c => c === DEFAULT_STYLE.color ? pal().ink : c;
function bar() {
  const d = cur(); if (!d) { H.bar.hidden = true; return } const up = H.bar.offsetTop > H.plot.clientHeight / 2 ? ' up' : '', b = (k, t, inner, on) => `<button data-s="${k}" title="${t}" aria-label="${t}" ${on == null ? '' : `aria-expanded="${on}"`}>${inner}</button>`;
  const words = d.tool === 'text', tinted = d.tool !== 'measure', sized = tinted && !words; /* 재기는 오르면 빨강, 내리면 파랑이라 색을 고르지 않음 */
  H.bar.innerHTML = `<span class="grip2" title="옮기기">${ic('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01')}</span>`
    + (words ? b('edit', '글 고치기', ic('M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4')) : '')
    + (d.tool === 'hline' && S.linked ? b('alert', '이 가격에 알림', ic('M6 9a6 6 0 0 1 12 0c0 6 2 7 2 8H4c0-1 2-2 2-8M10 20a2 2 0 0 0 4 0')) : '')
    + (tinted ? b('color', '색', `<i class="sw" style="background:${ink(d.color)}"></i>`, menu === 'color') : '')
    + (tinted ? b('width', words ? '글자 크기' : '굵기', `<b>${words ? TEXT_SIZES[d.width - 1] : d.width + 'px'}</b>`, menu === 'width') : '')
    + (sized ? b('dash', '선 모양', line(2, d.dash), menu === 'dash') : '')
    + b('copy', '복제', ic('M9 9h11v11H9zM5 15V4h11'))
    + b('lock', d.locked ? '잠금 풀기' : '잠그기', ic(d.locked ? 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3' : 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 6.800-1.200'))
    + b('del', '지우기', ic('M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5'))
    + (menu ? `<div class="spop ${menu}${up}">${menu === 'color' ? DRAW_COLORS.map(c => `<button data-s="set" data-k="color" data-v="${c.hex}" aria-label="${c.hex === DEFAULT_STYLE.color ? '기본색' : c.name}" aria-pressed="${c.hex === d.color}"><i class="sw" style="background:${ink(c.hex)}"></i></button>`).join('') : menu === 'width' ? [1, 2, 3, 4].map(w => `<button data-s="set" data-k="width" data-v="${w}" aria-pressed="${w === d.width}">${words ? TEXT_SIZES[w - 1] : line(w, 'solid') + w + 'px'}</button>`).join('') : DASH.map(x => `<button data-s="set" data-k="dash" data-v="${x[0]}" aria-pressed="${x[0] === d.dash}">${line(2, x[0])}${x[1]}</button>`).join('')}</div>` : '');
  H.bar.style.left = Math.max(4, Math.min(H.bar.offsetLeft, H.plot.clientWidth - H.bar.offsetWidth - 4)) + 'px';
}
const put = L => { hist.push(snapNow()); draws[S.sym] = L; save(store('draft4-drawings'), draws); E.setDrawings(L); ctl() };
H.bar.addEventListener('click', e => {
  const b = e.target.closest('button'), d = cur(); if (!b || !d) return; const k = b.dataset.s, L = draws[S.sym];
  if (k === 'del') { put(L.filter(x => x.id !== picked)); return }
  if (k === 'edit') { E.unpick(); E.onText(d, E.toXY(d.a), false); return }
  if (k === 'copy') { const c = E.copyOf(d); put([...L, c]); E.pick(c.id); return }
  if (k === 'alert') { const price = d.a.p, op = price >= q().price ? '이상' : '이하', made = go.addAlert?.({ sym: S.sym, price, op }); go.toast?.('알림', made ? `${josa(sym(S.sym).name, '이')} ${money(S.sym, price)} ${josa(op, '이')} 되면 알려 드려요` : '같은 알림이 이미 있어요', S.sym, [], 'inbox'); return }
  if (k === 'lock') put(L.map(x => x.id === picked ? { ...x, locked: !x.locked } : x));
  else if (k === 'set') { const v = b.dataset.k === 'width' ? +b.dataset.v : b.dataset.v; put(L.map(x => x.id === picked ? { ...x, [b.dataset.k]: v } : x)); if (d.tool === 'text' && b.dataset.k === 'width') pref.textWidth = E.textWidth = v; else pref.style = E.style = { ...E.style, [b.dataset.k]: v }; save('draft4-pen', pref); menu = '' } else menu = menu === k ? '' : k; bar();
});
H.bar.addEventListener('pointerdown', e => { if (!e.target.closest('.grip2')) return; e.preventDefault(); const x0 = e.clientX - H.bar.offsetLeft, y0 = e.clientY - H.bar.offsetTop, mv = v => { H.bar.style.left = Math.max(4, Math.min(H.plot.clientWidth - H.bar.offsetWidth - 4, v.clientX - x0)) + 'px'; H.bar.style.top = Math.max(4, Math.min(H.plot.clientHeight - H.bar.offsetHeight - 4, v.clientY - y0)) + 'px' }; e.target.setPointerCapture(e.pointerId); e.target.addEventListener('pointermove', mv); e.target.addEventListener('lostpointercapture', () => e.target.removeEventListener('pointermove', mv), { once: true }) });

/* 차트에 글 넣기: Enter 저장, Shift+Enter 줄바꿈, Esc 그만두기. 밖을 눌러도 저장 */
let typing = null;
const TA = H.text, grow = () => { TA.rows = TA.value.split('\n').length };
E.onText = (d, at, fresh) => {
  endText(true); typing = { d, fresh, sym: S.sym }; E.editing = d.id; E.repaint();
  TA.value = d.text ?? ''; TA.style.fontSize = `${TEXT_SIZES[d.width - 1] ?? 14}px`; TA.style.color = ink(d.color); TA.hidden = false; grow();
  TA.style.left = Math.max(4, Math.min(at.x - 1, H.plot.clientWidth - TA.offsetWidth - 4)) + 'px'; TA.style.top = Math.max(4, at.y - TA.offsetHeight / 2) + 'px';
  requestAnimationFrame(() => TA.focus({ preventScroll: true }));
};
function endText(store_) {
  if (!typing) return; const { d, fresh, sym: code } = typing; typing = null; TA.hidden = true; E.editing = null;
  const v = TA.value.trim(), L = draws[code] ?? [];
  const next = !store_ || v === (d.text ?? '') ? null : fresh ? (v ? [...L, { ...d, text: v }] : null) : v ? L.map(x => x.id === d.id ? { ...x, text: v } : x) : L.filter(x => x.id !== d.id);
  if (next) { if (code === S.sym) put(next); else { draws[code] = next; save(store('draft4-drawings'), draws) } }
  E.repaint();
}
TA.addEventListener('input', grow);
TA.addEventListener('blur', () => endText(true));
TA.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endText(false); E.focusCanvas(); return }
  if (e.key !== 'Enter' || e.shiftKey) return; e.preventDefault();
  const done = () => { if (!typing) return; const id = typing.d.id; endText(true); E.focusCanvas(); E.pick(id) };
  if (e.isComposing) TA.addEventListener('compositionend', () => setTimeout(done), { once: true }); else done(); /* 한글을 조합하는 중이면 마지막 글자가 들어간 뒤에 저장 */
});

/* 수식 만들기 창 */
let fxNow = null;
export function openFormula(f) {
  fxNow = f ?? { id: 'f' + Date.now().toString(36), name: '', src: '', where: 'pane', color: ['#e58fb1', '#dfb34c', '#8f9bf2', '#c9a06a', '#9fc6b0'][S.formulas.length % 5] }; const old = S.formulas.some(x => x.id === fxNow.id);
  H.fx.hidden = false; H.fx.innerHTML = `<h3>${old ? '수식 고치기' : '수식 만들기'}</h3><label>이름<input name="n" maxlength="20" value="${esc(fxNow.name)}" placeholder="이격도 20" autocomplete="off"></label><label>수식<textarea name="s" rows="2" spellcheck="false" placeholder="C / MA(C,20) * 100">${esc(fxNow.src)}</textarea></label><div class="wh"><span class="seg" style="--n:2;--i:${fxNow.where === 'price' ? 0 : 1}"><i></i><button type="button" data-w="price" aria-pressed="${fxNow.where === 'price'}">가격 위</button><button type="button" data-w="pane" aria-pressed="${fxNow.where !== 'price'}">아래 칸</button></span></div><div class="exs">${EXAMPLES.map((x, i) => `<button type="button" data-x="${i}">${x.name}</button>`).join('')}</div><p class="msg">O 시가, H 고가, L 저가, C 종가, V 거래량. 함수는 MA, EMA, REF, HIGHEST, LOWEST, STD(값, 기간)와 ABS, MAX, MIN이에요.</p><div class="go2">${old ? '<button type="button" data-w2="del">지우기</button>' : ''}<button type="button" data-w2="no">그만두기</button><button class="main">저장하고 켜기</button></div>`; $('details[open]', H.ctl)?.removeAttribute('open'); (fxNow.src ? $('[name=s]', H.fx) : $('[name=n]', H.fx)).focus(); if (fxNow.src) tryFx();
}
function tryFx() { const s = $('[name=s]', H.fx).value.trim(), m = $('.msg', H.fx); if (!s) return null; try { const v = formula(s, rows).filter(x => x != null).pop(); m.className = 'msg'; m.innerHTML = `지금 값은 <b>${v == null ? '없음' : v.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}</b>이에요.`; return s } catch (e) { m.className = 'msg w'; m.textContent = e.message; return null } }
H.fx.addEventListener('input', tryFx); H.fx.addEventListener('submit', e => { e.preventDefault(); const s = tryFx(); if (!s) return; act.add({ ...fxNow, name: $('[name=n]', H.fx).value.trim() || '내 수식', src: s }); H.fx.hidden = true });
H.fx.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x) { const x = EXAMPLES[+b.dataset.x]; $('[name=n]', H.fx).value = x.name; $('[name=s]', H.fx).value = x.src; setW(x.where); tryFx() } else if (b.dataset.w) setW(b.dataset.w); else if (b.dataset.w2) { if (b.dataset.w2 === 'del') { mark0(); S.formulas = S.formulas.filter(x => x.id !== fxNow.id); S.look.mine = S.look.mine.filter(x => x !== fxNow.id); keepLook(); look() } H.fx.hidden = true } });
const setW = w => { fxNow.where = w; const g = $('.seg', H.fx); g.style.setProperty('--i', w === 'price' ? 0 : 1); $$('[data-w]', H.fx).forEach(b => b.setAttribute('aria-pressed', b.dataset.w === w)) };

H.ctl.addEventListener('click', e => {
  const b = e.target.closest('button[data-c]'); if (!b) return; e.preventDefault(); const v = b.dataset.v, shut = () => $('details[open]', H.ctl)?.removeAttribute('open');
  ({ venue() { go.venue(v) }, frame() { shut(); act.frame(v) }, type() { shut(); act.type(v) }, tool() { shut(); act.tool(tool === v ? null : v) }, undo() { undo() }, wipe() { shut(); act.wipe() }, indOff() { act.off() }, fxNew() { openFormula() }, fxEdit() { openFormula(S.formulas.find(f => f.id === v)) } })[b.dataset.c]?.();
});
H.ctl.addEventListener('change', e => { const t = e.target, c = t.dataset.c, v = t.dataset.v; if (c === 'ind') act.ind(v, t.checked); else if (c === 'ma') act.ma((t.value.match(/\d+/g) ?? []).map(Number)); else if (c === 'magnet') { pref.magnet = E.magnet = t.checked; save('draft4-pen', pref) } else if (c === 'keep') { pref.keep = E.keep = t.checked; save('draft4-pen', pref) } else if (c === 'hidden') { pref.hidden = E.hidden = t.checked; save('draft4-pen', pref); if (t.checked) E.unpick(); E.repaint() } else if (c === 'moves') { S.look.moves = t.checked; keepLook(); marks() } else if (c === 'mine') { mark0(); S.look.mine = t.checked ? [...S.look.mine, v] : S.look.mine.filter(x => x !== v); keepLook(); look() } });
export const shutMenus = t => $$('details[open]', H.ctl).forEach(d => { if (!t || !d.contains(t)) d.open = false });
Object.assign(go, { levels: () => { levels(); fills() }, chartLook: look, undoChart: undo });
