// 홈: 지수 ETF, 내 종목, 주요 종목의 순위와 조건검색, 뜨는 섹터, 많이 움직인 종목. 종목을 누르면 상세 창(주식현황의 블록)이 그 위에 뜨거나, 골라 둔 내 탭이 열림.
// 값은 모두 백엔드가 준 실제 시세와 일봉. 시장 전체의 순위와 지수는 백엔드에 아직 없어서, 정해 둔 주요 종목과 지수를 따라가는 ETF의 시세로 채움.
// 모양은 index.html의 '홈' 부분
import { sym, search, known } from '../src/market/index.js';
import { rsi } from '../src/chart/indicators.js';
import { S, A, M, cv, esc, pct, cls, won, shares, fp, q, daysOf, load, save, key, go, badges, moneyS, pageNow, BANK } from './core.js';
import { morph, showSym, myTabs, homeTab, setHomeTab } from './layout.js';
import { sectorOpened } from './activity.js';
import { watch } from './slide.js';

/* 순위를 매길 주요 종목. 코드만 적어 두고 이름, 섹터, 시세는 백엔드에서 받음. 백엔드 목록에 없는 코드는 저절로 빠짐 */
const BOARD = '005930 000660 373220 207940 005380 000270 068270 105560 035420 055550 329180 012450 042660 010140 009540 034020 028260 012330 032830 005490 006400 035720 015760 017670 009150 064350 272210 247540 196170'.split(' ');
/* 지수와 환율, 원자재 자리: 그 값을 따라가는 ETF. 숫자는 지수가 아니라 ETF의 가격이라 이름에 ETF라고 적음 */
const FUNDS = [['069500', '코스피200'], ['229200', '코스닥150'], ['360750', 'S&P500'], ['133690', '나스닥100'], ['381180', '필라 반도체'], ['261240', '원/달러'], ['261220', 'WTI 유가'], ['132030', '국제 금']];
const board = () => BOARD.filter(known), funds = () => FUNDS.filter(f => known(f[0]));

const KEY = key('draft4-home'), P = load(KEY, {});
const V = { mode: P.mode === '조건검색' ? P.mode : '순위', hide: !!P.hide, sort: 'value', dir: -1, mine: P.mine === '보유' ? '보유' : '관심', q: '', sector: null, conds: [], any: false, onlyMine: false, saved: Array.isArray(P.saved) ? P.saved : [] };
const keepPrefs = () => save(KEY, { mode: V.mode, hide: V.hide, saved: V.saved, mine: V.mine });

/* 새로고침해도 바로 보이게 홈에서만 쓰는 것: 지난 거래일까지의 종가는 하루 동안, 현재가는 3분 안의 것만 이 브라우저에서 다시 씀.
   상세 창과 주문은 이 값을 쓰지 않고 늘 새로 받음 */
const day0 = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), CK = key('draft4-closes'), QK = key('draft4-quotes');
let CLOSE = load(CK, {}); if (CLOSE.day !== day0) CLOSE = { day: day0, c: {} };
const SEEN = (() => { try { const z = JSON.parse(sessionStorage.getItem(QK)); return Object.fromEntries(Object.entries(z ?? {}).filter(([, x]) => Date.now() - Date.parse(x.at) < 180_000)) } catch { return {} } })();
const quote = c => q(c).price ? q(c) : SEEN[c] ?? q(c);
const closes = c => { const D = daysOf(c); if (D.length) return D.map(d => d.close); const L = CLOSE.c[c], x = quote(c).price; return L ? x ? [...L, x] : L : [] };
addEventListener('pagehide', () => { try { sessionStorage.setItem(QK, JSON.stringify(Object.fromEntries([...funds().map(f => f[0]), ...board(), ...S.list, ...S.recent].filter(c => quote(c).at).map(c => [c, quote(c)])))) } catch { /* 저장을 막아 둔 브라우저 */ } });

/* ───────── 종목마다 재는 값. 못 받은 값은 null로 두고 –로 보임 ───────── */
const MEMO = new Map();
function metrics(code) {
  const now = performance.now(), old = MEMO.get(code); if (old && now - old.t < 900) return old.m;
  const x = quote(code), C = closes(code), last20 = C.slice(-20), ma = last20.length === 20 ? last20.reduce((a, v) => a + v, 0) / 20 : 0;
  const m = {
    price: x.price || null, chg: x.price && x.prev ? (x.price / x.prev - 1) * 100 : null, vol: x.price ? x.volume : null, cap: x.cap ? x.cap / 1e8 : null, // 금액은 억 원
    tv: x.price && x.volume ? (x.price + (x.high || x.price) + (x.low || x.price)) / 3 * x.volume / 1e8 : null, // 백엔드에 거래대금이 없어서 거래량에 오늘의 평균쯤 되는 가격을 곱해 어림함
    hi52: x.price && x.high52 ? x.price / Math.max(x.high52, x.high) * 100 : null, lo52: x.price && x.low52 ? x.price / Math.min(x.low52, x.low || x.low52) * 100 : null,
    rsi: C.length > 15 ? rsi(C).value.at(-1) : null, ma20: x.price && ma ? x.price / ma * 100 : null,
  };
  MEMO.set(code, { t: now, m }); return m;
}
const eok = v => v == null ? '–' : Math.abs(v) >= 1e6 ? `${won(v / 1e4)}조` : Math.abs(v) >= 1e4 ? `${(v / 1e4).toFixed(1)}조` : `${won(v)}억`;
const color = (v, t) => `<span class="${cls(v)}">${t}</span>`, off = v => v == null ? '–' : pct(v - 100, 1);

/* 표의 칸: [이름, 정렬에 쓰는 값, 보여 주는 글, 도움말] */
const COL = {
  price: ['현재가', m => m.price, (m, c) => fp(c, m.price)],
  pct: ['등락률', m => m.chg, m => m.chg == null ? '–' : color(m.chg, pct(m.chg))],
  value: ['거래대금(약)', m => m.tv, m => eok(m.tv), '거래량에 오늘의 평균 가격을 곱해 어림한 값이에요'],
  volume: ['거래량', m => m.vol, m => m.vol == null ? '–' : shares(m.vol) + '주'],
  cap: ['시가총액', m => m.cap, m => eok(m.cap)],
  hi52: ['52주 최고 대비', m => m.hi52, m => off(m.hi52)],
  lo52: ['52주 최저 대비', m => m.lo52, m => off(m.lo52)],
  rsi: ['RSI', m => m.rsi, m => m.rsi == null ? '–' : m.rsi.toFixed(0)],
  ma20: ['20일선 대비', m => m.ma20, m => off(m.ma20)],
};
const BASE = ['price', 'pct', 'value', 'volume', 'cap', 'hi52', 'lo52'], LOW_FIRST = new Set(['name', 'rsi']);
const SAY = {
  value: ['거래대금 많은 순', '거래대금 적은 순'], volume: ['거래량 많은 순', '거래량 적은 순'], pct: ['급상승', '급하락'], cap: ['시가총액 큰 순', '시가총액 작은 순'], price: ['비싼 순', '싼 순'],
  hi52: ['52주 최고에 가까운 순', '52주 최고에서 먼 순'], lo52: ['52주 최저에서 먼 순', '52주 최저에 가까운 순'], rsi: ['RSI 높은 순', 'RSI 낮은 순'], ma20: ['20일선보다 위인 순', '20일선보다 아래인 순'], name: ['이름 거꾸로', '이름순'],
};

/* ───────── 조건검색: [이름, 단위, 처음 방향, 처음 값, 표의 칸] ───────── */
const COND = {
  cap: ['시가총액', '조', '이상', 10, 'cap'], chg: ['등락률', '%', '이상', 3, 'pct'], tv: ['거래대금', '억', '이상', 300, 'value'],
  hi52: ['52주 최고 대비', '%', '이상', 95, 'hi52'], lo52: ['52주 최저 대비', '%', '이하', 110, 'lo52'], rsi: ['RSI', '', '이하', 35, 'rsi'], ma20: ['20일선 대비', '%', '이상', 100, 'ma20'],
};
const PRESETS = [
  ['오르는 대형주', [['cap', '이상', 10], ['chg', '이상', 0]]],
  ['52주 최고 근처', [['hi52', '이상', 95]]],
  ['52주 최저 근처', [['lo52', '이하', 110]]],
  ['거래 터진 급등주', [['chg', '이상', 3], ['tv', '이상', 300]]],
  ['20일선 위', [['ma20', '이상', 102], ['chg', '이상', 0]]],
  ['RSI 35 이하', [['rsi', '이하', 35]]],
];
V.saved = V.saved.filter(x => x.conds?.every(c => COND[c.k])); // 이제 못 받는 값(PER, 배당)으로 저장해 둔 조건은 뺌
const same = L => V.conds.length === L.length && L.every(([k, d, v], i) => V.conds[i].k === k && V.conds[i].dir === d && V.conds[i].v === v);
const set = L => V.conds = L.map(([k, dir, v]) => ({ k, dir, v }));
function test(c, m) {
  const v = c.k === 'cap' ? m.cap == null ? null : m.cap / 1e4 : m[c.k];
  return v != null && Number.isFinite(c.v) && (c.dir === '이상' ? v >= c.v : v <= c.v);
}

/* ───────── 내 종목과 섹터 ───────── */
const held = () => S.linked ? Object.keys(A.now.holdings) : [];
const myCodes = () => new Set([...S.list, ...held()]);
function sectors() {
  const G = new Map(); for (const c of board()) { const m = metrics(c); if (m.chg == null) continue; const n = sym(c).sector; G.set(n, [...(G.get(n) ?? []), m]) }
  return [...G].map(([name, L]) => ({ name, n: L.length, up: L.filter(m => m.chg > 0).length, avg: L.reduce((a, m) => a + m.chg, 0) / L.length, value: L.reduce((a, m) => a + (m.tv ?? 0), 0) })).sort((a, b) => b.avg - a.avg);
}

/* 표에 보일 종목과 차례 */
function picked() {
  if (V.q.trim()) return search(V.q).map(s => s.code);
  let L = board(); if (V.hide) L = L.filter(c => !sym(c).warn && !sym(c).blocked);
  if (V.sector) L = L.filter(c => sym(c).sector === V.sector);
  if (V.mode === '조건검색') {
    if (V.onlyMine) L = [...myCodes()];
    if (V.conds.length) L = L.filter(c => { const m = metrics(c); return V.any ? V.conds.some(x => test(x, m)) : V.conds.every(x => test(x, m)) });
  }
  return L;
}
function ordered() {
  const k = V.sort, val = c => k === 'name' ? sym(c).name : COL[k][1](metrics(c));
  return picked().sort((a, b) => {
    const x = val(a), y = val(b);
    if (x == null || y == null) return (x == null) - (y == null); // 값이 없는 종목은 언제나 맨 뒤
    return (k === 'name' ? x.localeCompare(y, 'ko') : x - y) * V.dir;
  });
}
const cols = () => V.mode === '조건검색' ? [...BASE, ...[...new Set(V.conds.map(c => COND[c.k][4]))].filter(k => !BASE.includes(k))] : BASE;

/* ───────── 받기: 홈을 보는 동안 둘씩만 물음. 백엔드는 시세와 주문이 한투에 묻는 횟수를 같이 써서,
   상세 창이나 다른 탭을 보는 동안은 쉬고 차트와 주문이 먼저 나가게 함 ───────── */
const TRIED = new Map(); let pumping = false;
const looking = () => !!el && !el.hidden && !document.hidden && S.tab === 'home' && !!BANK.userId && Date.now() >= M.feed.quiet;
function next() {
  const now = Date.now(), ok = id => now - (TRIED.get(id) ?? -1e12) > 60_000, mineL = [...S.list, ...held(), ...S.recent], all = [...new Set([...funds().map(f => f[0]), ...mineL, ...board()])].filter(c => !sym(c).lost);
  const none = all.filter(c => !q(c).price && ok('q' + c)); if (none.length) return none.slice(0, 2).map(c => ['q', c]);
  const line = [...new Set([...funds().map(f => f[0]), ...mineL, ...ORDER, ...board()])].filter(c => !sym(c).lost && q(c).price && !closes(c).length && ok('d' + c)); if (line.length) return line.slice(0, 2).map(c => ['d', c]);
  if (!M.feed.trading()) return [];
  return all.filter(c => ok('q' + c) && now - (Date.parse(q(c).at) || 0) > 90_000).slice(0, 2).map(c => ['q', c]);
}
async function pump() {
  if (pumping) return; pumping = true;
  try {
    for (let L; looking() && (L = next()).length;) {
      for (const [k, c] of L) TRIED.set(k + c, Date.now());
      await Promise.all(L.map(([k, c]) => k === 'q' ? M.feed.detail(c, 2.5) : M.feed.moreDays(c, 2.6)));
      for (const [k, c] of L) { const D = k === 'd' ? daysOf(c).filter(d => new Date(d.time).toISOString().slice(0, 10) < day0) : []; if (D.length) { CLOSE.c[c] = D.slice(-40).map(d => d.close); save(CK, CLOSE) } }
      if (Date.now() < M.feed.quiet) for (const [k, c] of L) TRIED.delete(k + c); // 백엔드가 쉬라고 한 것은 받아 본 것으로 치지 않음
    }
  } finally { pumping = false }
}

/* ───────── 그리기 ───────── */
const seg = (h, L, cur, label) => `<span class="seg" role="group" aria-label="${label}" style="--n:${L.length};--i:${Math.max(0, L.indexOf(cur))}"><i></i>${L.map(x => `<button data-h="${h}" data-v="${x}" aria-pressed="${x === cur}">${x}</button>`).join('')}</span>`;
const tx = (h, L, cur, label) => `<span class="tx" role="group" aria-label="${label}">${L.map(x => `<button data-h="${h}" data-v="${x}" aria-pressed="${x === cur}">${x}</button>`).join('')}</span>`;
const star = c => { const on = S.list.includes(c), n = sym(c).name, t = on ? '관심에서 빼기' : '관심에 넣기'; return `<button class="star" data-act="star" data-v="${c}" aria-pressed="${on}" aria-label="${n} ${t}" title="${t}">${on ? '★' : '☆'}</button>` };
const badge = c => badges(sym(c)).slice(0, 1).map(b => `<em>${b[0].replace('투자', '')}</em>`).join('');
/* 최근 30거래일의 종가를 이은 선 */
function line(c, w, h, base) {
  const D = closes(c).slice(-30); if (D.length < 5) return base ? '' : '<i class="sp no"></i>';
  const a = Math.min(...D), b = Math.max(...D), Y = v => (h - 2 - (v - a) / (b - a || 1) * (h - 4)).toFixed(1), up = (metrics(c).chg ?? 0) >= 0;
  return `<svg${base ? '' : ' class="sp"'} viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" fill="none" stroke="var(--${up ? 'up' : 'dn'})" stroke-width="1.3" aria-hidden="true"><polyline vector-effect="non-scaling-stroke" points="${D.map((v, i) => `${(i / (D.length - 1) * w).toFixed(1)},${Y(v)}`).join(' ')}"/></svg>`;
}

let ORDER = [], SECT = [], sortedAt = 0;
const got = () => board().filter(c => quote(c).price).length;
function head() {
  const n = board().length, g = got(), meta = V.q ? `${ORDER.length}종목` : g < n ? `시세를 받는 중이에요 ${g}/${n}` : V.mode === '조건검색' && V.onlyMine ? `내 종목 ${ORDER.length}` : ORDER.length < n ? `주요 ${n}종목 중 ${ORDER.length}` : `주요 ${n}종목`;
  return `<h2>${seg('mode', ['순위', '조건검색'], V.mode, '보기 고르기')}<span class="hm-say">${V.q ? '검색 결과' : SAY[V.sort][V.dir < 0 ? 0 : 1]}</span>${V.sector && !V.q ? `<button class="hm-tag" data-h="sector" data-v="${esc(V.sector)}" aria-label="${esc(V.sector)} 거르기 지우기">${esc(V.sector)} ×</button>` : ''}<span class="meta" title="시장 전체의 순위는 백엔드에 아직 없어서, 주요 종목 안에서 실제 시세로 줄을 세워요">${meta}</span></h2>`;
}
const aria = k => V.sort === k ? ` aria-sort="${V.dir < 0 ? 'descending' : 'ascending'}"` : '';
const thead = () => `<tr><th class="c-n"></th><th class="c-name"${aria('name')}><button data-h="sort" data-v="name">종목</button><button class="hm-hide" data-h="hide" aria-pressed="${V.hide}">투자위험 숨기기</button></th>${cols().map(k => `<th class="c-${k}"${aria(k)}><button data-h="sort" data-v="${k}"${COL[k][3] ? ` title="${COL[k][3]}"` : ''}>${COL[k][0]}</button></th>`).join('')}<th class="c-sp">30일</th></tr>`;
function rows() {
  const L = cols();
  if (!ORDER.length) return `<tr class="none"><td colspan="${L.length + 3}">${V.q ? '찾는 종목이 없어요' : !BANK.userId ? '로그인하면 시세를 볼 수 있어요' : V.mode === '조건검색' && V.onlyMine && !myCodes().size ? '관심종목이나 보유 종목이 없어요' : '맞는 종목이 없어요'}</td></tr>`;
  return ORDER.map((c, i) => { const s = sym(c), m = metrics(c); return `<tr data-code="${c}"><td class="c-n">${i + 1}</td><td class="c-name"><span class="hm-nm">${star(c)}<button data-act="sym" data-v="${c}"><b>${esc(s.name)}</b>${badge(c)}<small>${esc(s.sector)}</small></button></span></td>${L.map(k => `<td class="c-${k}">${COL[k][2](m, c)}</td>`).join('')}<td class="c-sp">${line(c, 60, 20)}</td></tr>` }).join('');
}
function condBar() {
  const presets = `<div class="hm-presets">${tx('preset', PRESETS.map(x => x[0]), PRESETS.find(x => same(x[1]))?.[0] ?? '', '조건 묶음')}${V.saved.length ? `<span class="hm-saved">${V.saved.map((x, i) => `<span><button data-h="saved" data-v="${i}" aria-pressed="${same(x.conds.map(c => [c.k, c.dir, c.v])) && V.any === x.any}">${esc(x.name)}</button><button data-h="saved-x" data-v="${i}" aria-label="${esc(x.name)} 지우기">×</button></span>`).join('')}</span>` : ''}</div>`;
  const list = V.conds.map((c, i) => { const [name, unit] = COND[c.k]; return `<span class="hm-cond"><span>${name}</span><input data-h="val" data-i="${i}" value="${c.v}" inputmode="decimal" aria-label="${name} 기준">${unit ? `<span>${unit}</span>` : ''}<button data-h="dir" data-v="${i}" title="이상과 이하 바꾸기">${c.dir}</button><button data-h="del" data-v="${i}" aria-label="${name} 조건 빼기">×</button></span>` }).join('');
  return `${presets}<div class="hm-conds">${list}<select data-h="add" aria-label="조건 추가"><option value="">+ 조건 추가</option>${Object.entries(COND).filter(([k]) => !V.conds.some(c => c.k === k)).map(([k, x]) => `<option value="${k}">${x[0]}</option>`).join('')}</select>${V.conds.length > 1 ? seg('any', ['모두 맞는', '하나라도 맞는'], V.any ? '하나라도 맞는' : '모두 맞는', '조건 묶는 법') : ''}<span class="hm-gap"></span><button class="hm-opt" data-h="only" aria-pressed="${V.onlyMine}">내 종목에서만</button>${V.conds.length ? '<button class="hm-opt" data-h="save">이 조건 저장</button><button class="hm-opt" data-h="reset">지우기</button>' : ''}</div>`;
}
const stockRow = c => {
  const x = quote(c), s = sym(c), h = S.linked ? A.now.holdings[c] : null, g = h && x.price ? (x.price - h.avg) * h.qty : null, chg = metrics(c).chg;
  return `<li><button data-act="sym" data-v="${c}"><span class="nm">${esc(s.name)}${badge(c)}<small class="sub">${h ? `${won(h.qty)}주${g == null ? '' : ` <span class="${cls(g)}">${moneyS(c, g).replace('원', '')}</span>`}` : esc(s.sector)}</small></span>${line(c, 60, 20)}<span class="pr">${x.price ? `${fp(c, x.price)}<small class="${cls(chg)}">${chg == null ? '' : pct(chg)}</small>` : '–'}</span></button>${star(c)}</li>`;
};
const stockList = (L, none) => `<ul class="wl list">${L.map(stockRow).join('') || `<li class="none">${none}</li>`}</ul>`;
function mine() {
  const none = V.mine === '보유' ? S.linked ? BANK.fail ? esc(BANK.fail) : '가진 종목이 없어요' : '계좌를 연결하면 보유 종목이 보여요.<br><button class="tlink" data-act="tab" data-v="mypage">연결하기</button>' : !BANK.userId ? '로그인하면 관심종목을 쓸 수 있어요' : S.listWhy ? esc(S.listWhy) : '표의 ☆을 누르면 여기에 담겨요';
  return `<h2>${tx('mine', ['관심', '보유'], V.mine, '내 종목 고르기')}</h2>${stockList(V.mine === '보유' ? held() : S.list, none)}`;
}
const recent = () => `<h2><b>최근 본</b></h2>${stockList(S.recent, '종목을 열어 보면 여기에 쌓여요')}`;
const sectorList = now => `<h2><b>뜨는 섹터</b><span class="meta" title="주요 종목을 섹터로 묶어 낸 평균이에요">평균 등락률</span></h2>${SECT.length ? `<ul class="list hm-sec">${SECT.map(name => { const x = now.find(z => z.name === name); return x ? `<li><button data-h="sector" data-v="${esc(name)}" aria-pressed="${V.sector === name}"><span>${esc(name)}</span><small>${x.up}/${x.n} 상승</small><small>${eok(x.value)}</small><b class="${cls(x.avg)}">${pct(x.avg)}</b></button></li>` : '' }).join('')}</ul>` : `<p class="none">${BANK.userId ? '시세를 받는 중이에요' : '로그인하면 보여요'}</p>`}`;
/* 주요 종목과 내 종목 가운데 오늘 가장 크게 오르내린 것 */
function movers() {
  const L = [...new Set([...board(), ...myCodes()])].map(c => [c, metrics(c)]).filter(x => x[1].chg != null && sym(x[0]).sector !== 'ETF').sort((a, b) => Math.abs(b[1].chg) - Math.abs(a[1].chg)).slice(0, 10);
  return `<h2><b>많이 움직인 종목</b><span class="meta">오늘</span></h2>${L.length ? `<ul class="list hm-mv">${L.map(([c, m]) => `<li><button data-act="sym" data-v="${c}"><span>${esc(sym(c).name)}</span><span class="n">${fp(c, m.price)}</span><b class="${cls(m.chg)}">${pct(m.chg)}</b></button></li>`).join('')}</ul>` : `<p class="none">${BANK.userId ? '시세를 받는 중이에요' : '로그인하면 보여요'}</p>`}`;
}
const strip = () => funds().map(([c, name]) => { const m = metrics(c), s = sym(c); return `<button class="hm-ix" data-act="sym" data-v="${c}" title="${esc(s.name)}의 가격이에요" aria-label="${esc(name)}를 따라가는 ${esc(s.name)} ${fp(c, m.price)}원"><span class="sub">${esc(name)} ETF</span><span class="v"><b>${fp(c, m.price)}</b>${m.chg == null ? '' : `<small class="${cls(m.chg)}">${pct(m.chg)}</small>`}</span>${line(c, 60, 24, true)}</button>` }).join('');

/* ───────── 화면 ───────── */
let el = null, drawn = null;
const cell = {};
function build() {
  el = document.createElement('div'); el.className = 'home-page'; el.hidden = true;
  el.innerHTML = `<section class="pn hm-idx" data-hm="idx" aria-label="지수를 따라가는 ETF"></section>
<div class="hm-left"><section class="pn hm-mine" data-hm="mine" aria-label="내 종목"></section><section class="pn hm-recent" data-hm="recent" aria-label="최근 본 종목"></section></div>
<section class="pn hm-rank" aria-label="주요 종목 순위와 조건검색"><div class="hm-top"><div data-hm="head"></div><label class="hm-open" data-hm="open"></label><label class="find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/></svg><input type="search" data-h="q" placeholder="종목 이름이나 코드" aria-label="종목 찾기" autocomplete="off"></label></div><div class="hm-bar" data-hm="cond" hidden></div><div class="hm-scroll"><table class="hm-tb"><thead data-hm="th"></thead><tbody data-hm="rows"></tbody></table></div></section>
<div class="hm-side"><section class="pn" data-hm="sector" aria-label="뜨는 섹터"></section><section class="pn" data-hm="movers" aria-label="많이 움직인 종목"></section></div>`;
  cv.append(el);
  for (const n of el.querySelectorAll('[data-hm]')) cell[n.dataset.hm] = n;
  watch(cell.idx);
  el.addEventListener('click', click); el.addEventListener('input', type); el.addEventListener('change', change); el.addEventListener('keydown', enter);
}
const condShown = () => V.mode === '조건검색';
/* 종목을 눌렀을 때 열 화면. 내 탭이 없거나 잠겨 있으면 상자를 두지 않음 */
function openSel() {
  const L = S.linked ? myTabs() : []; if (!L.length) return '';
  const cur = homeTab()?.id;
  return `<span>종목을 누르면</span><select data-h="open" aria-label="홈에서 종목을 누르면 열 화면"><option value="">상세 창</option>${L.map(t => `<option value="${t.id}"${t.id === cur ? ' selected' : t.follows ? '' : ' disabled'}>${esc(t.name)} 탭${t.follows ? '' : ' (종목 블록 없음)'}</option>`).join('')}</select>`;
}
let opened = '', ask = 0;
/* why: 'live'는 시세만 따라감(차례는 5초마다), 'type'은 적는 중이라 조건 칸은 그대로 둠 */
export function draw(why) {
  if (!el || el.hidden) return;
  const now = performance.now();
  if (why !== 'live' || now - sortedAt > 5000 && !el.querySelector('.hm-scroll:hover')) { ORDER = ordered(); sortedAt = now }
  const sec = sectors(); if (why !== 'live' || SECT.length !== sec.length || !el.querySelector('[data-hm=sector]:hover')) SECT = sec.map(x => x.name);
  if (why !== 'live') {
    cell.cond.hidden = !condShown(); const h = openSel(); if (h !== opened) cell.open.innerHTML = opened = h; // 펼친 목록이 닫히지 않게 바뀐 때만 다시 그림
    if (why !== 'type') cell.cond.innerHTML = condShown() ? condBar() : '';
    clearTimeout(ask); if (V.q) ask = setTimeout(() => M.feed.peek(ORDER.slice(0, 12)), 400); // 검색은 다 적은 뒤에, 앞의 몇 종목만 현재가를 물음
  }
  morph(cell.idx, strip()); morph(cell.head, head()); morph(cell.th, thead()); morph(cell.rows, rows()); morph(cell.mine, mine()); morph(cell.recent, recent()); morph(cell.sector, sectorList(sec)); morph(cell.movers, movers());
  void pump();
}
function click(e) {
  const b = e.target.closest('[data-h]');
  if (!b) { const tr = e.target.closest('tr[data-code]'); if (tr && !e.target.closest('button')) showSym(tr.dataset.code, e.isTrusted); return }
  if (b.tagName !== 'BUTTON') return; const { h, v } = b.dataset;
  if (h === 'sort') { if (V.sort === v) V.dir = -V.dir; else { V.sort = v; V.dir = LOW_FIRST.has(v) ? 1 : -1 } }
  else if (h === 'hide') V.hide = !V.hide;
  else if (h === 'mode') V.mode = v;
  else if (h === 'sector') { V.sector = V.sector === v ? null : v; if (V.sector && e.isTrusted) sectorOpened(V.sector) }
  else if (h === 'mine') V.mine = v;
  else if (h === 'preset') { const x = PRESETS.find(a => a[0] === v); if (same(x[1])) V.conds = []; else { set(x[1]); V.any = false } }
  else if (h === 'saved') { const x = V.saved[+v]; V.conds = structuredClone(x.conds); V.any = x.any }
  else if (h === 'saved-x') V.saved.splice(+v, 1);
  else if (h === 'dir') V.conds[+v].dir = V.conds[+v].dir === '이상' ? '이하' : '이상';
  else if (h === 'del') V.conds.splice(+v, 1);
  else if (h === 'any') V.any = v === '하나라도 맞는';
  else if (h === 'only') V.onlyMine = !V.onlyMine;
  else if (h === 'reset') V.conds = [];
  else if (h === 'save') { const n = V.saved.length ? Math.max(...V.saved.map(x => +x.name.replace(/\D/g, '') || 0)) + 1 : 1; V.saved = [...V.saved, { name: `내 조건 ${n}`, conds: structuredClone(V.conds), any: V.any }].slice(-5) }
  else return;
  if (!cols().includes(V.sort) && V.sort !== 'name') { V.sort = 'value'; V.dir = -1 }
  keepPrefs(); draw();
}
function type(e) {
  const d = e.target.dataset;
  if (d.h === 'q') { V.q = e.target.value; return draw('type') }
  if (d.h === 'val') { const t = e.target.value.replace(/[^\d.\-−]/g, '').replace('−', '-'); V.conds[+d.i].v = t === '' || t === '-' ? NaN : +t; draw('type') }
}
function change(e) {
  if (e.target.dataset.h === 'open') { setHomeTab(+e.target.value || 0); return }
  if (e.target.dataset.h !== 'add' || !e.target.value) return;
  const [, , dir, v] = COND[e.target.value]; V.conds.push({ k: e.target.value, dir, v }); draw();
  cell.cond.querySelector(`[data-i="${V.conds.length - 1}"]`)?.select();
}
function enter(e) {
  if (e.key !== 'Enter' || e.isComposing) return; const h = e.target.dataset?.h;
  if (h === 'q' && ORDER[0]) { e.preventDefault(); e.target.blur(); showSym(ORDER[0], e.isTrusted) } // 커서를 빼야 Esc 한 번에 창이 닫힘
  if (h === 'val') e.target.blur();
}

/* 탭이 바뀔 때마다 부름. 상세 창이 홈 위에 떠 있을 때도 홈은 뒤에 남음 */
export function syncHome() {
  const on = pageNow() === 'home'; if (!el) { if (!on) return; build() }
  const turned = el.hidden === on; el.hidden = !on;
  if (on && (turned || drawn !== S.linked)) { drawn = S.linked; draw() }
}
setInterval(() => { if (el && !el.hidden && !document.hidden) draw('live') }, 1000);

/* 관심 별을 눌렀을 때와 AI가 표의 차례를 바꿀 때 */
Object.assign(go, {
  home: () => draw(),
  homeSort: (k, down) => { V.mode = '순위'; V.sort = k; V.dir = down ? -1 : 1; V.q = ''; V.sector = null; const i = el?.querySelector('[data-h=q]'); if (i) i.value = ''; keepPrefs(); draw() },
  homeFirst: n => ORDER.slice(0, n),
  homeKeys: () => ({ mode: V.mode, sort: V.sort, dir: V.dir, say: SAY[V.sort][V.dir < 0 ? 0 : 1] }),
  homeBack: z => { Object.assign(V, { mode: z.mode, sort: z.sort, dir: z.dir }); draw() },
});
