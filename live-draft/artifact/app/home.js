// 홈: 시장 지표, 내 종목, 순위와 조건검색, 뜨는 섹터, 내 종목 소식. 종목을 누르면 상세 창(주식현황의 블록)이 그 위에 뜨거나, 골라 둔 내 탭이 열림.
// 시세와 지표는 모두 예시. 모양은 index.html의 '홈' 부분
import { SYMS, sym, search, isUS, sampleCompany } from '../src/market/index.js';
import { rng } from '../src/market/sample.js';
import { rsi } from '../src/chart/indicators.js';
import * as B from '../src/market/brief.js';
import { S, A, M, cv, esc, pct, cls, won, shares, fp, q, fx, md, daysOf, load, save, go, badges, moneyS, pageNow, REAL, TEAM, BARE, FILL } from './core.js';
import { morph, showSym, myTabs, homeTab, setHomeTab } from './layout.js';
import { spark, pools } from './blocks.js';
import { watch } from './slide.js';

const KEY = 'draft4-home', P = load(KEY, {});
const V = { mode: P.mode === '조건검색' ? P.mode : '순위', region: P.region ?? '전체', hide: !!P.hide, sort: 'value', dir: -1, mine: '관심', q: '', sector: null, conds: [], any: false, onlyMine: false, saved: Array.isArray(P.saved) ? P.saved : [], open: null };
const keepPrefs = () => save(KEY, { mode: V.mode, region: V.region, hide: V.hide, saved: V.saved });

/* ───────── 종목마다 재는 값 ───────── */
const MEMO = new Map();
function metrics(code) {
  const now = performance.now(), old = MEMO.get(code); if (old && now - old.t < 900) return old.m;
  const s = sym(code), x = q(code), rate = isUS(code) ? fx() : 1, D = daysOf(code), C = D.map(d => d.close), last20 = C.slice(-20), ma = last20.reduce((a, v) => a + v, 0) / (last20.length || 1);
  const m = {
    price: x.price, won: x.price * rate, chg: x.prev ? (x.price / x.prev - 1) * 100 : 0, tv: x.value || !x.volume ? x.value * rate / 1e8 : null, vol: x.volume, cap: x.price * s.shares * rate, // 금액은 억 원
    per: x.per, pbr: x.pbr, div: FILL ? M.feed.yieldOf(code) : REAL ? null : sampleCompany(code)?.dividend ?? null, fo: isUS(code) || s.sector === 'ETF' ? null : FILL ? M.feed.foreignOf(code) : D.at(-1)?.f ?? null,
    rsi: C.length > 15 ? rsi(C).value.at(-1) : null, ma20: ma ? x.price / ma * 100 : null, hi52: x.high52 ? x.price / Math.max(x.high52, x.high) * 100 : null,
  };
  MEMO.set(code, { t: now, m }); return m;
}
const eok = v => v == null ? '–' : Math.abs(v) >= 1e6 ? `${won(v / 1e4)}조` : Math.abs(v) >= 1e4 ? `${(v / 1e4).toFixed(1)}조` : `${won(v)}억`;
const num = v => v == null ? '–' : v.toFixed(1);
const color = (v, t) => `<span class="${cls(v)}">${t}</span>`;

/* 표의 칸: [이름, 정렬에 쓰는 값, 보여 주는 글] */
const COL = {
  price: ['현재가', m => m.won, (m, c) => fp(c, m.price)],
  pct: ['등락률', m => m.chg, m => color(m.chg, pct(m.chg))],
  value: ['거래대금', m => m.tv, m => eok(m.tv)],
  volume: ['거래량', m => m.vol, m => shares(m.vol) + '주'],
  cap: ['시가총액', m => m.cap, m => eok(m.cap)],
  per: ['PER', m => m.per, m => num(m.per)],
  pbr: ['PBR', m => m.pbr, m => num(m.pbr)],
  hi52: ['52주 최고 대비', m => m.hi52, m => m.hi52 == null ? '–' : pct(m.hi52 - 100, 1)],
  div: ['배당수익률', m => m.div, m => m.div == null ? '–' : m.div.toFixed(1) + '%'],
  fo: ['외국인 순매수', m => m.fo, m => m.fo == null ? '–' : color(m.fo, (m.fo > 0 ? '+' : m.fo < 0 ? '−' : '') + eok(Math.abs(m.fo)))],
  rsi: ['RSI', m => m.rsi, m => m.rsi == null ? '–' : m.rsi.toFixed(0)],
  ma20: ['20일선 대비', m => m.ma20, m => m.ma20 == null ? '–' : pct(m.ma20 - 100, 1)],
};
const BASE = ['price', 'pct', 'value', 'volume', 'cap', 'per', 'pbr', 'hi52'], LOW_FIRST = new Set(['name', 'per', 'pbr', 'rsi']);
const SAY = {
  value: ['거래대금 많은 순', '거래대금 적은 순'], volume: ['거래량 많은 순', '거래량 적은 순'], pct: ['급상승', '급하락'], cap: ['시가총액 큰 순', '시가총액 작은 순'], price: ['비싼 순', '싼 순'],
  per: ['PER 높은 순', 'PER 낮은 순'], pbr: ['PBR 높은 순', 'PBR 낮은 순'], hi52: ['52주 최고에 가까운 순', '52주 최고에서 먼 순'], div: ['배당 높은 순', '배당 낮은 순'], fo: ['외국인이 많이 산 순', '외국인이 많이 판 순'], rsi: ['RSI 높은 순', 'RSI 낮은 순'], ma20: ['20일선보다 위인 순', '20일선보다 아래인 순'], name: ['이름 거꾸로', '이름순'],
};

/* ───────── 조건검색: [이름, 단위, 처음 방향, 처음 값, 표의 칸] ───────── */
const COND = {
  cap: ['시가총액', '조', '이상', 10, 'cap'], chg: ['등락률', '%', '이상', 3, 'pct'], tv: ['거래대금', '억', '이상', 300, 'value'], per: ['PER', '배', '이하', 12, 'per'], pbr: ['PBR', '배', '이하', 1.2, 'pbr'],
  div: ['배당수익률', '%', '이상', 3, 'div'], fo: ['외국인 순매수', '억', '이상', 0, 'fo'], rsi: ['RSI', '', '이하', 35, 'rsi'], ma20: ['20일선 대비', '%', '이상', 100, 'ma20'], hi52: ['52주 최고 대비', '%', '이상', 95, 'hi52'],
};
const PRESETS = [
  ['PER·PBR 낮음', [['per', '이하', 12], ['pbr', '이하', 1.2]]],
  ['배당 3.5% 이상', [['div', '이상', 3.5]]],
  ['외국인이 사는 대형주', [['cap', '이상', 10], ['fo', '이상', 0]]],
  ['RSI 35 이하', [['rsi', '이하', 35]]],
  ['52주 최고 근처', [['hi52', '이상', 95]]],
  ['거래 터진 급등주', [['chg', '이상', 3], ['tv', '이상', 300]]],
  ['20일선 위', [['ma20', '이상', 102], ['chg', '이상', 0]]],
];
if (REAL && !FILL) { delete COND.div; PRESETS.splice(PRESETS.findIndex(p => p[1][0][0] === 'div'), 1); V.saved = V.saved.filter(x => x.conds?.every(c => COND[c.k])) } // 배당수익률은 채우기를 켰을 때만 받음
const same = L => V.conds.length === L.length && L.every(([k, d, v], i) => V.conds[i].k === k && V.conds[i].dir === d && V.conds[i].v === v);
const set = L => V.conds = L.map(([k, dir, v]) => ({ k, dir, v }));
function test(c, m) {
  const v = c.k === 'cap' ? m.cap / 1e4 : c.k === 'chg' ? m.chg : c.k === 'tv' ? m.tv : m[c.k];
  return v != null && Number.isFinite(c.v) && (c.dir === '이상' ? v >= c.v : v <= c.v);
}

/* ───────── 내 종목, 섹터, 소식 ───────── */
const watched = () => [...S.list.KR, ...S.list.US];
const myCodes = () => new Set([...watched(), ...pools()]);
const real = s => !REAL || !s.demo && q(s.code).price > 0; // 실제 시세에서는 지어낸 종목과 아직 값을 못 받은 종목을 뺌
const SECTORS = [...new Set(SYMS.filter(s => s.sector !== 'ETF' && !(REAL && s.demo)).map(s => s.sector))];
const sectors = () => SECTORS.map(name => {
  const L = SYMS.filter(s => s.sector === name && real(s)).map(s => metrics(s.code));
  return { name, n: L.length, up: L.filter(m => m.chg > 0).length, avg: L.reduce((a, m) => a + m.chg, 0) / (L.length || 1), value: L.reduce((a, m) => a + m.tv, 0) };
}).sort((a, b) => b.avg - a.avg);

/* 채우기를 켰을 때 표에 올릴 종목: 거래대금, 거래량, 오른, 내린 순위에 든 것과 내 종목. 그 안에서 줄 세우고 조건으로 거름 */
const board = () => [...new Set([...['대금', '거래량', '오름', '내림'].flatMap(k => { const g = M.feed.ranking(k, 'KR'); return g.state === 'ok' ? g.data : [] }), ...myCodes()])].filter(c => !sym(c).lost && q(c).price > 0);
/* 표에 보일 종목과 차례 */
function picked() {
  if (V.q.trim()) return search(V.q).map(s => s.code);
  if (BARE) return []; // 순위와 조건검색은 백엔드에 아직 없음
  let L = FILL ? board().map(sym) : SYMS.filter(real);
  if (!FILL && V.region !== '전체') L = L.filter(s => (s.region === 'US') === (V.region === '해외'));
  if (V.hide) L = L.filter(s => !s.warn);
  if (V.sector) L = L.filter(s => s.sector === V.sector);
  let codes = L.map(s => s.code);
  if (V.mode === '조건검색') {
    if (V.onlyMine) { const mine = myCodes(); codes = codes.filter(c => mine.has(c)) }
    if (V.conds.length) codes = codes.filter(c => { const m = metrics(c); return V.any ? V.conds.some(x => test(x, m)) : V.conds.every(x => test(x, m)) });
  }
  return codes;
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

/* ───────── 그리기 ───────── */
const seg = (h, L, cur, label) => `<span class="seg" role="group" aria-label="${label}" style="--n:${L.length};--i:${Math.max(0, L.indexOf(cur))}"><i></i>${L.map(x => `<button data-h="${h}" data-v="${x}" aria-pressed="${x === cur}">${x}</button>`).join('')}</span>`;
const tx = (h, L, cur, label) => `<span class="tx" role="group" aria-label="${label}">${L.map(x => `<button data-h="${h}" data-v="${x}" aria-pressed="${x === cur}">${x}</button>`).join('')}</span>`;
const star = c => { const on = S.list[isUS(c) ? 'US' : 'KR'].includes(c), n = sym(c).name, t = on ? '관심에서 빼기' : '관심에 넣기'; return `<button class="star" data-act="star" data-v="${c}" aria-pressed="${on}" aria-label="${n} ${t}" title="${t}">${on ? '★' : '☆'}</button>` };
const badge = c => badges(sym(c)).slice(0, 1).map(b => `<em>${b[0].replace('투자', '')}</em>`).join('');

let ORDER = [], SECT = [], sortedAt = 0, POOL = 0, LEFT = 0; // POOL: 거를 종목 수, LEFT: 그 가운데 값을 아직 못 받은 수
const NEED = { tv: 'more', per: 'more', pbr: 'more', hi52: 'more', fo: 'flow', rsi: 'days', ma20: 'days', div: 'payout' };
const head = () => `<h2>${seg('mode', ['순위', '조건검색'], V.mode, '보기 고르기')}<span class="hm-say">${V.q ? '검색 결과' : SAY[V.sort][V.dir < 0 ? 0 : 1]}</span>${V.sector && !V.q ? `<button class="hm-tag" data-h="sector" data-v="${V.sector}" aria-label="${V.sector} 거르기 지우기">${V.sector} ×</button>` : ''}<span class="meta"${FILL && !V.q ? ' title="오늘 거래대금, 거래량, 오른, 내린 순위에 든 종목과 내 종목 안에서 찾아요"' : ''}>${FILL && condShown() && V.conds.length && !V.q ? `순위 ${POOL}종목 중 ${ORDER.length}종목${LEFT ? `, ${LEFT}종목 확인 중` : ''}` : `${ORDER.length}종목`}</span></h2>`;
const thead = () => `<tr><th class="c-n"></th><th class="c-name"${V.sort === 'name' ? ` aria-sort="${V.dir < 0 ? 'descending' : 'ascending'}"` : ''}><button data-h="sort" data-v="name">종목</button>${tx('region', ['전체', '국내', '해외'], V.region, '시장')}<button class="hm-hide" data-h="hide" aria-pressed="${V.hide}">투자위험 숨기기</button></th>${cols().map(k => `<th class="c-${k}"${V.sort === k ? ` aria-sort="${V.dir < 0 ? 'descending' : 'ascending'}"` : ''}><button data-h="sort" data-v="${k}">${COL[k][0]}</button></th>`).join('')}<th class="c-sp">30일</th></tr>`;
function rows() {
  const L = cols();
  if (!ORDER.length) return `<tr class="none"><td colspan="${L.length + 3}">${V.q ? '찾는 종목이 없어요' : FILL ? !POOL ? '순위를 받는 중이에요' : LEFT ? '조건에 맞는지 확인하는 중이에요' : '맞는 종목이 없어요' : TEAM ? '순위와 조건검색은 아직 준비 중이에요.<br>위의 검색 칸에서 종목을 찾아 주세요.' : '맞는 종목이 없어요'}</td></tr>`;
  return ORDER.map((c, i) => { const s = sym(c), m = metrics(c); return `<tr data-code="${c}"><td class="c-n">${i + 1}</td><td class="c-name"><span class="hm-nm">${star(c)}<button data-act="sym" data-v="${c}"><b>${s.name}</b>${badge(c)}<small>${s.sector}${isUS(c) ? ', 미국' : ''}</small></button></span></td>${L.map(k => `<td class="c-${k}">${m.price ? COL[k][2](m, c) : '–'}</td>`).join('')}<td class="c-sp">${spark(c)}</td></tr>` }).join('');
}
function condBar() {
  const presets = `<div class="hm-presets">${tx('preset', PRESETS.map(x => x[0]), PRESETS.find(x => same(x[1]))?.[0] ?? '', '조건 묶음')}${V.saved.length ? `<span class="hm-saved">${V.saved.map((x, i) => `<span><button data-h="saved" data-v="${i}" aria-pressed="${same(x.conds.map(c => [c.k, c.dir, c.v])) && V.any === x.any}">${esc(x.name)}</button><button data-h="saved-x" data-v="${i}" aria-label="${esc(x.name)} 지우기">×</button></span>`).join('')}</span>` : ''}</div>`;
  const list = V.conds.map((c, i) => { const [name, unit] = COND[c.k]; return `<span class="hm-cond"><span>${name}</span><input data-h="val" data-i="${i}" value="${c.v}" inputmode="decimal" aria-label="${name} 기준">${unit ? `<span>${unit}</span>` : ''}<button data-h="dir" data-v="${i}" title="이상과 이하 바꾸기">${c.dir}</button><button data-h="del" data-v="${i}" aria-label="${name} 조건 빼기">×</button></span>` }).join('');
  return `${presets}<div class="hm-conds">${list}<select data-h="add" aria-label="조건 추가"><option value="">+ 조건 추가</option>${Object.entries(COND).filter(([k]) => !V.conds.some(c => c.k === k)).map(([k, x]) => `<option value="${k}">${x[0]}</option>`).join('')}</select>${V.conds.length > 1 ? seg('any', ['모두 맞는', '하나라도 맞는'], V.any ? '하나라도 맞는' : '모두 맞는', '조건 묶는 법') : ''}<span class="hm-gap"></span><button class="hm-opt" data-h="only" aria-pressed="${V.onlyMine}">내 종목에서만</button>${V.conds.length ? '<button class="hm-opt" data-h="save">이 조건 저장</button><button class="hm-opt" data-h="reset">지우기</button>' : ''}</div>`;
}
const stockRow = c => {
  const x = q(c), s = sym(c), h = S.linked ? A.now.holdings[c] : null, g = h && (x.price - h.avg) * h.qty, chg = metrics(c).chg;
  return `<li><button data-act="sym" data-v="${c}"><span class="nm">${s.name}${badge(c)}<small class="sub">${h ? `${h.qty}주 <span class="${cls(g)}">${moneyS(c, g).replace('원', '')}</span>` : s.sector}</small></span>${spark(c)}<span class="pr">${x.price ? `${fp(c, x.price)}<small class="${cls(chg)}">${pct(chg)}</small>` : '–'}</span></button>${star(c)}</li>`;
};
const stockList = (L, none) => `<ul class="wl list">${L.map(stockRow).join('') || `<li class="none">${none}</li>`}</ul>`;
const mine = () => TEAM && V.mine !== '보유' && !watched().length ? `<h2>${tx('mine', ['관심', '보유'], V.mine, '내 종목 고르기')}</h2><p class="none">관심종목이 없어요. 종목을 검색해서 ☆을 눌러 넣어 주세요. 지금은 이 기기에만 저장돼요.</p>` : `<h2>${tx('mine', ['관심', '보유'], V.mine, '내 종목 고르기')}</h2>${V.mine === '보유' ? stockList(pools(), S.linked ? '비어 있어요' : 'KIS API를 연결하면 보유 종목이 보여요') : stockList(watched(), '표의 ☆을 누르면 여기에 담겨요')}`;
const recent = () => `<h2><b>최근 본</b></h2>${stockList(S.recent, '종목을 열어 보면 여기에 쌓여요')}`;
/* 채우기를 켰을 때는 거래소 업종의 오늘 등락률 (코스피). 지수를 묶은 줄은 뺌 */
const kisSectors = () => { const g = M.feed.sectorBoard(), L = g.state === 'ok' ? g.data.filter(x => /^00(0[5-9]|1\d|2[0-9]|30)$/.test(x.id) && !/제조/.test(x.name)).sort((a, b) => b.pct - a.pct) : []; return `<h2><b>업종</b><span class="meta">코스피, 오늘 등락률</span></h2>${L.length ? `<ul class="list hm-sec">${L.map(x => `<li><button tabindex="-1"><span>${esc(x.name)}</span><small></small><small></small><b class="${cls(x.pct)}">${pct(x.pct)}</b></button></li>`).join('')}</ul>` : `<p class="none">${g.state === 'load' ? '받는 중이에요' : g.why ?? '업종 자료를 받지 못했어요'}</p>`}` };
/* 내 종목의 실제 공시와 기사. 내 종목이 없으면 거래대금이 많은 종목의 것 */
const kisNews = () => {
  const own = [...myCodes()].slice(0, 5), C = own.length ? own : board().slice(0, 3), G = C.map(c => [c, M.feed.news(c)]), L = G.flatMap(([c, g]) => g.state === 'ok' ? g.data.slice(0, 6).map(x => ({ ...x, c })) : []).sort((a, b) => (b.time ?? 0) - (a.time ?? 0)).slice(0, 12);
  return `<h2><b>${own.length ? '내 종목 소식' : '거래 많은 종목 소식'}</b><span class="meta"></span></h2>${L.length ? `<ul class="list hm-news">${L.map(x => `<li>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">` : `<button data-act="sym" data-v="${x.c}">`}<em>${esc(x.kind ?? '기사')}</em>${esc(x.title)}<small>${esc(sym(x.c).name)}${x.when ? `, ${esc(x.when)}` : ''}${x.source ? `, ${esc(x.source)}` : ''}</small>${x.url ? '</a>' : '</button>'}</li>`).join('')}</ul>` : `<p class="none">${!C.length || G.some(x => x[1].state === 'load') ? '받는 중이에요' : '최근 소식이 없어요'}</p>`}`;
};
const sectorList = now => FILL ? kisSectors() : `<h2><b>뜨는 섹터</b><span class="meta">평균 등락률</span></h2><ul class="list hm-sec">${SECT.map(name => { const x = now.find(z => z.name === name); return `<li><button data-h="sector" data-v="${name}" aria-pressed="${V.sector === name}"><span>${name}</span><small>${x.up}/${x.n} 상승</small><small>${eok(x.value)}</small><b class="${cls(x.avg)}">${pct(x.avg)}</b></button></li>` }).join('')}</ul>`;
function news() {
  if (FILL) return kisNews();
  const mineSet = myCodes(), days = daysOf('005930').map(d => d.time), all = B.news(days).sort((a, b) => b.at - a.at), own = all.filter(n => n.codes.some(c => mineSet.has(c))), L = (own.length ? own : all).slice(0, 10);
  return `<h2><b>${own.length ? '내 종목 소식' : '새 소식'}</b><span class="meta">${REAL ? '예시 자료 ' : ''}<button class="tlink" data-act="brief" data-v="news">전체 보기</button></span></h2><ul class="list hm-news">${L.map(n => { const op = V.open === n.id; return `<li><button data-h="news" data-v="${n.id}" aria-expanded="${op}"><em>${n.kind}</em>${esc(n.title)}<small>${md(n.day)} ${n.time}, ${n.source}</small></button>${op ? `<p class="sub">${esc(n.text)}</p><p class="br-chips">${n.codes.map(c => `<button class="br-tag" data-act="sym" data-v="${c}">${esc(sym(c).name)}</button>`).join('')}</p>` : ''}</li>` }).join('')}</ul>`;
}
/* 지수마다 늘 같은 모양의 하루 선. 끝은 오늘 등락률, 점선은 전날 값 */
const PATH = new Map();
function dayLine(x) {
  if (x.pct == null || REAL) return ''; // 이 선은 지어낸 흐름이라 실제 시세에서는 그리지 않음
  let d = PATH.get(x.name);
  if (!d) {
    const r = rng(`ix#${x.name}`), n = 40, w = [0]; for (let i = 1; i < n; i++) w.push(w[i - 1] + r() - .5);
    const off = w.map((v, i) => v - w[n - 1] * i / (n - 1)), k = Math.max(.25, Math.abs(x.pct) * .45) / (Math.max(...off.map(Math.abs)) || 1);
    d = off.map((v, i) => x.pct * i / (n - 1) + v * k); PATH.set(x.name, d);
  }
  const lo = Math.min(0, ...d), hi = Math.max(0, ...d), Y = v => (1.5 + (hi - v) / (hi - lo || 1) * 21).toFixed(1);
  return `<svg viewBox="0 0 60 24" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M0 ${Y(0)}H60" stroke="var(--sel)" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/><polyline stroke="var(--${x.pct >= 0 ? 'up' : 'dn'})" stroke-width="1.4" vector-effect="non-scaling-stroke" points="${d.map((v, i) => `${(i / (d.length - 1) * 60).toFixed(1)},${Y(v)}`).join(' ')}"/></svg>`;
}
const SHORT = { '필라델피아 반도체': '필라 반도체' };
const indexes = () => [...M.feed.indexes(), ...(REAL ? [] : B.EXTRA_INDEXES)].map(x => `<button class="hm-ix" data-act="brief" data-v="signal" aria-label="${x.name} ${x.value}, 브리핑에서 보기"><span class="sub">${SHORT[x.name] ?? x.name}</span><span class="v"><b>${x.value}</b>${x.pct == null ? '' : `<small class="${cls(x.pct)}">${pct(x.pct)}</small>`}</span>${dayLine(x)}</button>`).join('');

/* ───────── 화면 ───────── */
let el = null, drawn = null;
const cell = {};
function build() {
  el = document.createElement('div'); el.className = `home-page${BARE ? ' team' : FILL ? ' fill' : ''}`; el.hidden = true;
  el.innerHTML = `<section class="pn hm-idx" data-hm="idx" aria-label="시장 지표"></section>
<div class="hm-left"><section class="pn hm-mine" data-hm="mine" aria-label="내 종목"></section><section class="pn hm-recent" data-hm="recent" aria-label="최근 본 종목"></section></div>
<section class="pn hm-rank" aria-label="종목 순위와 조건검색"><div class="hm-top"><div data-hm="head"></div><label class="hm-open" data-hm="open"></label><label class="find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/></svg><input type="search" data-h="q" placeholder="종목 이름이나 코드" aria-label="종목 찾기" autocomplete="off"></label></div><div class="hm-bar" data-hm="cond" hidden></div><div class="hm-scroll"><table class="hm-tb"><thead data-hm="th"></thead><tbody data-hm="rows"></tbody></table></div></section>
<div class="hm-side"><section class="pn" data-hm="sector" aria-label="뜨는 섹터"></section><section class="pn" data-hm="news" aria-label="내 종목 소식"></section></div>`;
  cv.append(el);
  for (const n of el.querySelectorAll('[data-hm]')) cell[n.dataset.hm] = n;
  watch(cell.idx);
  el.addEventListener('click', click); el.addEventListener('input', type); el.addEventListener('change', change); el.addEventListener('keydown', key);
}
const condShown = () => V.mode === '조건검색';
/* 종목을 눌렀을 때 열 화면. 내 탭이 없거나 잠겨 있으면 상자를 두지 않음 */
function openSel() {
  const L = S.linked ? myTabs() : []; if (!L.length) return '';
  const cur = homeTab()?.id;
  return `<span>종목을 누르면</span><select data-h="open" aria-label="홈에서 종목을 누르면 열 화면"><option value="">상세 창</option>${L.map(t => `<option value="${t.id}"${t.id === cur ? ' selected' : t.follows ? '' : ' disabled'}>${esc(t.name)} 탭${t.follows ? '' : ' (종목 블록 없음)'}</option>`).join('')}</select>`;
}
let opened = '', seenAt = 0;
/* why: 'live'는 시세만 따라감(차례는 5초마다), 'type'은 적는 중이라 조건 칸은 그대로 둠 */
export function draw(why) {
  if (!el || el.hidden) return;
  const now = performance.now();
  if (why !== 'live' || now - sortedAt > 5000 && !el.querySelector('.hm-scroll:hover')) { ORDER = ordered(); sortedAt = now; }
  if (FILL) { const B = board(), sc = el.querySelector('.hm-scroll'), rh = sc?.querySelector('tr[data-code]')?.offsetHeight || 22, at = Math.floor((sc?.scrollTop ?? 0) / rh), seen = ORDER.slice(at, at + Math.ceil((sc?.clientHeight ?? 600) / rh)), /* 지금 보이는 줄 */ on = condShown() && V.conds.length > 0; POOL = B.length; seen.forEach(c => M.feed.more(c)); LEFT = on ? M.feed.screen(B, new Set(V.conds.map(c => NEED[c.k]).filter(Boolean))) : 0; if (why !== 'live' || sortedAt === now || at !== seenAt) M.feed.peek(seen); seenAt = at }
  const sec = sectors(); if (why !== 'live' || !el.querySelector('[data-hm=sector]:hover')) SECT = sec.map(x => x.name);
  morph(cell.idx, indexes()); if (why !== 'live') cell.cond.hidden = !condShown();
  if (why !== 'live') { const h = openSel(); if (h !== opened) cell.open.innerHTML = opened = h } // 펼친 목록이 닫히지 않게 바뀐 때만 다시 그림
  if (why !== 'live' && why !== 'type') cell.cond.innerHTML = condShown() ? condBar() : '';
  morph(cell.head, head()); morph(cell.th, thead()); morph(cell.rows, rows()); morph(cell.mine, mine()); morph(cell.recent, recent()); morph(cell.sector, sectorList(sec)); morph(cell.news, news());
}
function click(e) {
  const b = e.target.closest('[data-h]');
  if (!b) { const tr = e.target.closest('tr[data-code]'); if (tr && !e.target.closest('button')) showSym(tr.dataset.code); return }
  if (b.tagName !== 'BUTTON') return; const { h, v } = b.dataset;
  if (h === 'sort') { if (V.sort === v) V.dir = -V.dir; else { V.sort = v; V.dir = LOW_FIRST.has(v) ? 1 : -1 } }
  else if (h === 'region') V.region = v;
  else if (h === 'hide') V.hide = !V.hide;
  else if (h === 'mode') { V.mode = v; if (V.sort !== 'name' && !cols().includes(V.sort)) { V.sort = 'value'; V.dir = -1 } }
  else if (h === 'sector') V.sector = V.sector === v ? null : v;
  else if (h === 'mine') V.mine = v;
  else if (h === 'news') V.open = V.open === v ? null : v;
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
function key(e) {
  if (e.key !== 'Enter' || e.isComposing) return; const h = e.target.dataset?.h;
  if (h === 'q' && ORDER[0]) { e.preventDefault(); e.target.blur(); showSym(ORDER[0]) } /* 커서를 빼야 Esc 한 번에 창이 닫힘 */
  if (h === 'val') e.target.blur();
}

/* 탭이 바뀔 때마다 부름. 상세 창이 홈 위에 떠 있을 때도 홈은 뒤에 남음 */
export function syncHome() {
  const on = pageNow() === 'home'; if (!el) { if (!on) return; build() }
  const turned = el.hidden === on; el.hidden = !on;
  if (on && (turned || drawn !== S.linked)) { drawn = S.linked; draw() }
}
setInterval(() => { if (el && !el.hidden && !document.hidden) draw('live') }, 1000);

/* 관심 별을 눌렀을 때와 AI가 순위를 바꿀 때 */
Object.assign(go, {
  home: () => draw(),
  homeSort: (k, down, region) => { V.mode = '순위'; V.sort = k; V.dir = down ? -1 : 1; V.q = ''; V.sector = null; if (region) V.region = region; const i = el?.querySelector('[data-h=q]'); if (i) i.value = ''; keepPrefs(); draw() },
  homeFirst: n => ORDER.slice(0, n),
  homeKeys: () => ({ sort: V.sort, dir: V.dir, say: SAY[V.sort][V.dir < 0 ? 0 : 1] }),
});
