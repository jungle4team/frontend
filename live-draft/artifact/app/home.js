// 홈: 내 종목(관심, 보유) 표와 최근 본 종목. 값은 모두 백엔드의 현재가 API에서 옴.
// 종목을 누르면 상세 창(주식현황의 블록)이 그 위에 뜨거나, 골라 둔 내 탭이 열림. 모양은 index.html의 '홈' 부분.
// 시장 전체의 순위, 조건검색, 지수, 업종, 뉴스는 백엔드에 아직 없어서 두지 않음
import { sym, search } from '../src/market/index.js';
import { S, A, M, cv, esc, pct, cls, won, big, shares, fp, q, p, moneyS, load, save, key, go, badges, pageNow, BANK } from './core.js';
import { morph, showSym, myTabs, homeTab, setHomeTab } from './layout.js';

const KEY = key('draft4-home'), P = load(KEY, {});
const V = { list: P.list === '보유' ? '보유' : '관심', sort: null, dir: -1, q: '' }; // sort가 없으면 넣은 차례
const held = c => S.linked ? A.now.holdings[c] : null;
const gain = c => { const h = held(c), x = q(c); return h && x.price ? (x.price - h.avg) * h.qty : null };
const gap = (c, k) => { const x = q(c); return x.price && x[k] ? (x.price / x[k] - 1) * 100 : null };
const color = (v, t) => v == null ? '–' : `<span class="${cls(v)}">${t(v)}</span>`;

/* 표의 칸: [이름, 정렬에 쓰는 값, 보여 주는 글] */
const COL = {
  price: ['현재가', c => q(c).price || null, (v, c) => fp(c, v)],
  pct: ['등락률', c => q(c).price ? p(c) : null, v => color(v, pct)],
  qty: ['수량', c => held(c)?.qty ?? null, v => won(v) + '주'],
  gain: ['평가 손익', gain, (v, c) => color(v, x => moneyS(c, x))],
  volume: ['거래량', c => q(c).volume || null, v => shares(v) + '주'],
  cap: ['시가총액', c => q(c).cap ?? null, v => big(v)],
  hi52: ['52주 최고 대비', c => gap(c, 'high52'), v => pct(v, 1)],
  lo52: ['52주 최저 대비', c => gap(c, 'low52'), v => pct(v, 1)],
};
const cols = () => V.list === '보유' && !V.q ? ['price', 'pct', 'qty', 'gain', 'volume', 'cap', 'hi52'] : ['price', 'pct', 'volume', 'cap', 'hi52', 'lo52'];
const SAY = { price: ['비싼', '싼'], pct: ['많이 오른', '많이 내린'], qty: ['수량이 많은', '수량이 적은'], gain: ['이익이 큰', '손실이 큰'], volume: ['거래량이 많은', '거래량이 적은'], cap: ['시가총액이 큰', '시가총액이 작은'], hi52: ['52주 최고에 가까운', '52주 최고에서 먼'], lo52: ['52주 최저에서 먼', '52주 최저에 가까운'], name: ['이름 거꾸로', '이름'] };

/* 표에 보일 종목과 차례 */
/* 관심종목이 하나도 없으면 빈 표 대신 최근 본 종목을 보여 줌. 여기서 바로 ☆을 눌러 넣을 수 있게. 그동안 옆의 최근 본 칸은 접음 */
const instead = () => !V.q.trim() && V.list === '관심' && !!BANK.userId && !S.listWhy && !S.list.length && S.recent.length > 0;
const picked = () => V.q.trim() ? search(V.q).map(s => s.code) : V.list === '보유' ? S.linked ? Object.keys(A.now.holdings) : [] : instead() ? [...S.recent] : [...S.list];
function ordered() {
  const L = picked(), k = V.sort; if (!k) return L; const val = c => k === 'name' ? sym(c).name : COL[k][1](c);
  return L.sort((a, b) => {
    const x = val(a), y = val(b); if (x == null || y == null) return (x == null) - (y == null); // 값이 없는 종목은 언제나 맨 뒤
    return (k === 'name' ? x.localeCompare(y, 'ko') : x - y) * V.dir;
  });
}

/* ───────── 그리기 ───────── */
const star = c => { const on = S.list.includes(c), n = sym(c).name, t = on ? '관심에서 빼기' : '관심에 넣기'; return `<button class="star" data-act="star" data-v="${c}" aria-pressed="${on}" aria-label="${n} ${t}" title="${t}">${on ? '★' : '☆'}</button>` };
const badge = c => badges(sym(c)).slice(0, 1).map(b => `<em>${b[0].replace('투자', '')}</em>`).join('');
let ORDER = [], sortedAt = 0;
const head = () => `<h2>${`<span class="tx" role="group" aria-label="내 종목 고르기">${['관심', '보유'].map(x => `<button data-h="list" data-v="${x}" aria-pressed="${!V.q && x === V.list}">${x}</button>`).join('')}</span>`}<span class="meta">${V.q ? `검색 결과 ${ORDER.length}종목` : instead() ? '최근 본 종목이에요. ☆을 누르면 관심종목에 들어가요' : ORDER.length ? `${ORDER.length}종목` : ''}</span></h2>`;
const th = (k, name) => `<th class="c-${k}"${V.sort === k ? ` aria-sort="${V.dir < 0 ? 'descending' : 'ascending'}"` : ''}><button data-h="sort" data-v="${k}">${name}</button></th>`;
const thead = () => ORDER.length ? `<tr>${th('name', '종목')}${cols().map(k => th(k, COL[k][0])).join('')}</tr>` : '';
const empty = () => V.q ? '찾는 종목이 없어요' : V.list === '보유' ? S.linked ? BANK.fail ? esc(BANK.fail) : '가진 종목이 없어요' : '계좌를 연결하면 보유 종목이 보여요.<br><button class="tlink" data-act="tab" data-v="mypage">연결하기</button>' : !BANK.userId ? '로그인하면 관심종목을 쓸 수 있어요.' : S.listWhy ? esc(S.listWhy) : '관심종목이 없어요.<br>위에서 종목을 찾아 ☆을 눌러 넣어 주세요.';
function rows() {
  const L = cols(); if (!ORDER.length) return `<tr class="none"><td colspan="${L.length + 1}">${empty()}</td></tr>`;
  return ORDER.map(c => { const s = sym(c); return `<tr data-code="${c}"><td class="c-name"><span class="hm-nm">${star(c)}<button data-act="sym" data-v="${c}"><b>${esc(s.name)}</b>${badge(c)}<small>${esc(q(c).industry || s.sector)}</small></button></span></td>${L.map(k => { const v = COL[k][1](c); return `<td class="c-${k}">${v == null ? '–' : COL[k][2](v, c)}</td>` }).join('')}</tr>` }).join('');
}
const recent = () => `<h2><b>최근 본</b></h2><ul class="wl list">${S.recent.map(c => { const x = q(c), s = sym(c); return `<li><button data-act="sym" data-v="${c}"><span class="nm">${esc(s.name)}${badge(c)}<small class="sub">${esc(s.sector)}</small></span><i></i><span class="pr">${x.price ? `${fp(c, x.price)}<small class="${cls(p(c))}">${pct(p(c))}</small>` : '–'}</span></button>${star(c)}</li>` }).join('') || '<li class="none">종목을 열어 보면 여기에 쌓여요</li>'}</ul>`;

/* ───────── 화면 ───────── */
let el = null, drawn = null; const cell = {};
function build() {
  el = document.createElement('div'); el.className = 'home-page'; el.hidden = true;
  el.innerHTML = `<section class="pn hm-rank" aria-label="내 종목"><div class="hm-top"><div data-hm="head"></div><label class="hm-open" data-hm="open"></label><label class="find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/></svg><input type="search" data-h="q" placeholder="종목 이름이나 코드" aria-label="종목 찾기" autocomplete="off"></label></div><div class="hm-scroll"><table class="hm-tb"><thead data-hm="th"></thead><tbody data-hm="rows"></tbody></table></div></section>
<section class="pn hm-recent" data-hm="recent" aria-label="최근 본 종목"></section>`;
  cv.append(el);
  for (const n of el.querySelectorAll('[data-hm]')) cell[n.dataset.hm] = n;
  el.addEventListener('click', click); el.addEventListener('input', type); el.addEventListener('change', change); el.addEventListener('keydown', enter);
}
/* 종목을 눌렀을 때 열 화면. 내 탭이 없거나 잠겨 있으면 상자를 두지 않음 */
function openSel() {
  const L = S.linked ? myTabs() : []; if (!L.length) return '';
  const cur = homeTab()?.id;
  return `<span>종목을 누르면</span><select data-h="open" aria-label="홈에서 종목을 누르면 열 화면"><option value="">상세 창</option>${L.map(t => `<option value="${t.id}"${t.id === cur ? ' selected' : t.follows ? '' : ' disabled'}>${esc(t.name)} 탭${t.follows ? '' : ' (종목 블록 없음)'}</option>`).join('')}</select>`;
}
let opened = '', ask = 0;
/* live는 시세만 따라감. 차례는 5초마다 새로 매김 */
export function draw(live) {
  if (!el || el.hidden) return;
  const now = performance.now(); if (!live || now - sortedAt > 5000 && !el.querySelector('.hm-scroll:hover')) { ORDER = ordered(); sortedAt = now }
  if (!live) { const h = openSel(); if (h !== opened) cell.open.innerHTML = opened = h; clearTimeout(ask); ask = setTimeout(() => M.feed.peek(V.q ? ORDER.slice(0, 12) : [...new Set([...ORDER, ...S.recent])]), V.q ? 400 : 0) } // 검색은 다 적은 뒤에, 앞의 몇 종목만 현재가를 물음
  el.classList.toggle('solo', instead());
  morph(cell.head, head()); morph(cell.th, thead()); morph(cell.rows, rows()); morph(cell.recent, recent());
}
function click(e) {
  const b = e.target.closest('[data-h]');
  if (!b) { const tr = e.target.closest('tr[data-code]'); if (tr && !e.target.closest('button')) showSym(tr.dataset.code); return }
  if (b.tagName !== 'BUTTON') return; const { h, v } = b.dataset;
  if (h === 'sort') { const first = v === 'name' ? 1 : -1; if (V.sort !== v) { V.sort = v; V.dir = first } else if (V.dir === first) V.dir = -first; else V.sort = null } // 세 번째 누르면 넣은 차례로
  else if (h === 'list') { V.list = v; V.q = ''; el.querySelector('[data-h=q]').value = ''; if (!cols().includes(V.sort) && V.sort !== 'name') V.sort = null; save(KEY, { list: v }) }
  draw();
}
const type = e => { if (e.target.dataset.h === 'q') { V.q = e.target.value; draw() } };
const change = e => { if (e.target.dataset.h === 'open') setHomeTab(+e.target.value || 0) };
const enter = e => { if (e.key === 'Enter' && !e.isComposing && e.target.dataset?.h === 'q' && ORDER[0]) { e.preventDefault(); e.target.blur(); showSym(ORDER[0]) } }; // 커서를 빼야 Esc 한 번에 창이 닫힘

/* 탭이 바뀔 때마다 부름. 상세 창이 홈 위에 떠 있을 때도 홈은 뒤에 남음 */
export function syncHome() {
  const on = pageNow() === 'home'; if (!el) { if (!on) return; build() }
  const turned = el.hidden === on; el.hidden = !on;
  if (on && (turned || drawn !== S.linked)) { drawn = S.linked; draw() }
}
setInterval(() => { if (el && !el.hidden && !document.hidden) draw(true) }, 1000);

/* 관심 별을 눌렀을 때와 AI가 표의 차례를 바꿀 때 */
Object.assign(go, {
  home: () => draw(),
  homeSort: (k, down) => { V.sort = k; V.dir = down ? -1 : 1; V.q = ''; if (!cols().includes(k)) V.list = '관심'; const i = el?.querySelector('[data-h=q]'); if (i) i.value = ''; draw() },
  homeFirst: n => ORDER.slice(0, n),
  homeKeys: () => ({ list: V.list, sort: V.sort, dir: V.dir, say: V.sort ? SAY[V.sort][V.dir < 0 ? 0 : 1] : '' }),
  homeBack: z => { Object.assign(V, { list: z.list, sort: z.sort, dir: z.dir }); draw() },
});
