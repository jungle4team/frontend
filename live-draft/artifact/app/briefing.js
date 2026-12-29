// 브리핑: 시장 지표, 투자자별 순매수, 장 마감 요약, 이슈, 뉴스·공시, 주요 일정. 자료는 src/market/brief.js의 예시이고
// 모양은 index.html의 '브리핑' 부분. 연결 전에도 볼 수 있고, 보유 비중처럼 계좌에서 나오는 것은 연결한 뒤에만 보임
import { sym, isUS } from '../src/market/index.js';
import { isOpenDay, phaseOf } from '../src/market/calendar.js';
import * as B from '../src/market/brief.js';
import { S, A, M, $, cv, esc, pct, cls, uk, md, josa, DAY, dayOf, p, q, worth, fx, go, SPANS, pageNow } from './core.js';
import { morph, calm, stack, showSym } from './layout.js';

const PARTS = [['signal', '종합 시그널'], ['news', '뉴스·공시'], ['events', '주요 일정']];
const PERIODS = { 전체: null, 오늘: 0, '1주': 7, '1개월': 31, '3개월': 92, 직접: null };
const SECTORS = ['반도체', '인터넷', '2차전지', '자동차', '금융', '통신', '유틸리티', '필수소비재', '바이오', '방산', '조선', '원전', '정유·화학', 'IT 부품', '소비자 전자기기'];
const SHORT = { '필라델피아 반도체': '필라 반도체' };
const GLASS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.500-4.500"/></svg>';
const FIRST = { q: '', kind: '전체', scope: '전체', sector: '', period: '전체', from: '', to: '', sort: '최신순', limit: 15 };
const V = { span: '하루', card: null, more: false, item: null, ev: '전체', ...FIRST };
const cell = {};
let el = null, drawn = null, pin = null;

const today = () => dayOf(Date.now() + 9 * 36e5);
const days = () => M.feed.days('005930').map(d => d.time);
/* 마지막으로 장을 마친 날. 장이 열려 있으면 그 앞 거래일 */
const closed = D => D.at(-1) === today() && phaseOf('KR') !== '장 마감' ? D.at(-2) : D.at(-1);
const upto = (D, d) => D.slice(0, D.indexOf(d) + 1);
const week = d => '일월화수목금토'[new Date(d).getUTCDay()];
const iso = d => new Date(d).toISOString().slice(0, 10);
const amount = v => uk(Math.abs(v)).replace(/^\+/, '');

const head = (title, meta = '', ai) => `<h2>${ai ? '<i class="mark"></i>' : ''}<b>${title}</b><span class="meta">${meta}</span></h2>`;
const tx = (x, list, now, label) => `<span class="tx" role="group" aria-label="${label}">${list.map(z => { const [v, t = v] = [z].flat(); return `<button data-x="${x}" data-v="${v}" aria-pressed="${v === now}">${t}</button>` }).join('')}</span>`;
const chip = c => `<button class="br-chip" data-x="go" data-v="${c}">${esc(sym(c).name)}${q(c).price ? ` <b class="${cls(p(c))}">${pct(p(c))}</b>` : ''}</button>`;
const tag = c => `<button class="br-tag" data-x="go" data-v="${c}">${esc(sym(c).name)}</button>`;

/* ═════════ 종합 시그널 ═════════ */
function idxPanel(c) {
  const L = [...M.feed.indexes(), ...B.EXTRA_INDEXES];
  return head('시장 지표', `${md(c)} 마감 기준`) + `<div class="kpis">${L.map(x => `<div><span class="sub">${SHORT[x.name] ?? x.name}</span><b>${x.value}</b><small class="${cls(x.pct ?? 0)}">${x.pct == null ? '&nbsp;' : pct(x.pct)}</small></div>`).join('')}</div>`;
}
/* 0을 가운데에 두고 산 것은 오른쪽, 판 것은 왼쪽. 계좌 분석의 손익 막대와 같은 모양 */
function flowPanel(D) {
  const n = SPANS.find(s => s[0] === V.span)[1];
  const col = m => {
    const f = B.flows(m, D, n), max = Math.max(1, ...Object.values(f).map(Math.abs));
    return `<div><h3>${m}</h3><ul class="an-dv">${Object.entries(f).map(([k, v]) => `<li><span>${k}</span><em class="l">${v < 0 ? `<i class="dn" style="width:${(-v / max * 100).toFixed(1)}%"></i>` : ''}</em><em>${v > 0 ? `<i style="width:${(v / max * 100).toFixed(1)}%"></i>` : ''}</em><b class="${cls(v)}">${uk(v)}</b></li>`).join('')}</ul></div>`;
  };
  return head('투자자별 순매수', `${n === 1 ? md(D.at(-1)) : `${md(D.at(-n))}부터`} ${tx('span', SPANS.map(s => s[0]), V.span, '기간')}`) + `<div class="br-flow">${col('코스피')}${col('코스닥')}</div>`;
}
/* 지표와 순매수로 지은 요약 줄. tint는 오르내림 색을 입힘(노치에서는 글자만) */
function summary(D, tint) {
  const I = Object.fromEntries(M.feed.indexes().map(x => [x.name, x])), f = B.flows('코스피', D, 1);
  const moved = x => `${tint(x.pct, `${Math.abs(x.pct).toFixed(2)}%`)} ${x.pct >= 0 ? '올랐' : '내렸'}`;
  const side = up => Object.entries(f).filter(([, v]) => up ? v > 0 : v < 0).map(([k, v]) => `${josa(k, '이')} ${amount(v)}`).join(', ');
  const trade = [side(true) && `${side(true)} 순매수`, side(false) && `${side(false)} 순매도`].filter(Boolean).join('했고, ');
  return [
    `코스피는 ${josa(I.코스피.value, '으로')} ${moved(I.코스피)}고, 코스닥은 ${josa(I.코스닥.value, '으로')} ${moved(I.코스닥)}어요.`,
    `코스피에서 ${trade}했어요.`,
    B.SECTOR_NOTE,
    `원/달러 환율은 ${I['원/달러'].value}원으로 ${moved(I['원/달러'])}고, 나스닥은 ${moved(I.나스닥)}어요.`,
  ];
}
function sumPanel(D, c) {
  const wait = isOpenDay(today()) && phaseOf('KR') !== '장 마감';
  return head('장 마감 요약', `${md(c)}, AI`, true) + `<ul class="an-say">${summary(D, (v, s) => `<span class="${cls(v)}">${s}</span>`).map(t => `<li>${t}</li>`).join('')}</ul>${wait ? '<p class="sub br-note">오늘 요약은 장 마감 뒤에 나와요.</p>' : ''}`;
}
/* 내 보유 비중이 큰 것부터. 연결 전이거나 가진 종목이 없는 이슈는 기사와 공시가 많은 것, 새것 순 */
function ranked(all) {
  const byId = new Map(all.map(n => [n.id, n])), H = S.linked ? A.now.holdings : {}, total = S.linked ? worth() : 0;
  const weight = codes => total ? codes.reduce((s, c) => s + (H[c] ? H[c].qty * q(c).price * (isUS(c) ? fx() : 1) : 0), 0) / total * 100 : 0;
  return B.ISSUES.map(x => { const L = x.items.map(i => byId.get(i)).filter(Boolean).sort((a, b) => b.at - a.at); return { ...x, L, w: weight(x.codes), at: L[0]?.at ?? 0 } })
    .sort((a, b) => b.w - a.w || b.L.length - a.L.length || b.at - a.at);
}
function card(x) {
  const open = V.card === x.id, count = ['기사', '공시'].map(k => { const n = x.L.filter(z => z.kind === k).length; return n && `${k} ${n}건` }).filter(Boolean).join(', ');
  const src = open ? `<ul class="br-src">${x.L.map(n => `<li><p><em>${n.kind}</em>${esc(n.title)}</p><p class="sub">${md(n.day)} ${n.time}, ${n.source}. ${esc(n.text)}</p></li>`).join('')}</ul>` : '';
  return `<li class="br-card"><p class="br-chips">${x.codes.map(chip).join('')}${x.w >= .5 ? `<span class="br-w">내 비중 ${Math.round(x.w) || 1}%</span>` : ''}</p><h3>${x.title}</h3><p class="sub">${x.line}</p><button class="br-link" data-x="card" data-v="${x.id}" aria-expanded="${open}">${count} ${open ? '접기' : '보기'}</button>${src}</li>`;
}
function issuePanel(all) {
  const R = ranked(all), show = V.more ? R : R.slice(0, 6);
  return head('이슈', R.some(x => x.w > 0) ? '내 보유 비중이 큰 것부터' : '기사와 공시가 많은 것부터', true)
    + `<ul class="br-issues">${show.map(card).join('')}</ul>${R.length > 6 ? `<button class="br-all" data-x="more" aria-expanded="${V.more}">${V.more ? '접기' : `이슈 ${R.length - 6}개 더 보기`}</button>` : ''}`;
}

/* ═════════ 뉴스·공시 ═════════ */
const hay = new Map();
const words = n => { let h = hay.get(n.id); if (!h) hay.set(n.id, h = [n.title, n.text, n.source, ...n.codes.flatMap(c => [c, sym(c).name, sym(c).sector, ...sym(c).alias])].join('|').toLowerCase().replace(/ /g, '')); return h };
function range(ref) {
  if (V.period === '직접') return [V.from ? Date.parse(V.from) : -Infinity, V.to ? Date.parse(V.to) : Infinity];
  const n = PERIODS[V.period]; return [n == null ? -Infinity : ref - n * DAY, Infinity];
}
function found(all, ref) {
  const asked = V.q.toLowerCase().split(/\s+/).filter(Boolean), mine = V.scope === '보유' ? Object.keys(A.now.holdings) : V.scope === '관심' ? [...S.list.KR, ...S.list.US] : null, [from, to] = range(ref);
  return all.filter(n => (V.kind === '전체' || n.kind === V.kind) && (!mine || n.codes.some(c => mine.includes(c))) && (!V.sector || n.codes.some(c => sym(c).sector === V.sector)) && n.day >= from && n.day <= to && asked.every(w => words(n).includes(w)))
    .sort((a, b) => V.sort === '최신순' ? b.at - a.at : a.at - b.at);
}
function controls(all, ref) {
  const sectors = SECTORS.filter(s => all.some(n => n.codes.some(c => sym(c).sector === s)));
  const select = (k, L, label) => `<select data-k="${k}" aria-label="${label}">${L.map(([v, t]) => `<option value="${v}"${v === V[k] ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  const named = k => k === '전체' ? '기간 전체' : k === '직접' ? '직접 고르기' : k !== '오늘' ? `최근 ${k}` : ref === today() ? '오늘' : md(ref);
  const dates = V.period !== '직접' ? '' : `<span class="br-dates"><input type="date" data-k="from" value="${V.from}" max="${iso(ref)}" aria-label="시작일">~<input type="date" data-k="to" value="${V.to}" max="${iso(ref)}" aria-label="마지막 날"></span>`;
  return tx('kind', ['전체', '기사', '공시'], V.kind, '종류') + tx('scope', S.linked ? ['전체', '보유', '관심'] : ['전체', '관심'], V.scope, '종목')
    + select('sector', [['', '업종 전체'], ...sectors.map(s => [s, s])], '업종') + select('period', Object.keys(PERIODS).map(k => [k, named(k)]), '기간') + dates
    + `<button class="br-sort" data-x="sort" title="누르면 순서를 바꿔요">${V.sort}</button>`;
}
function row(n) {
  const open = V.item === n.id, tags = n.codes.slice(0, 2).map(tag).join('') + (n.codes.length > 2 ? `<small class="sub">+${n.codes.length - 2}</small>` : '');
  return `<li class="br-item"><button data-x="item" data-v="${n.id}" aria-expanded="${open}"><time>${n.time}</time><em${n.kind === '공시' ? ' class="g"' : ''}>${n.kind}</em><span class="t">${esc(n.title)}</span></button><span class="br-chips">${tags}</span><small class="sub">${n.source}</small>${open ? `<p class="sub br-text">${esc(n.text)}</p>` : ''}</li>`;
}
function list(L) {
  if (!L.length) return '<div class="void">조건에 맞는 기사나 공시가 없어요.<button class="br-link" data-x="reset">거르기 지우기</button></div>';
  let day = null;
  const rows = L.slice(0, V.limit).map(n => { const h = n.day === day ? '' : `<li class="br-day">${md(n.day)} (${week(n.day)})</li>`; day = n.day; return h + row(n) }).join('');
  return `<ul class="br-feed">${rows}</ul>${L.length > V.limit ? `<button class="br-all" data-x="limit">더 보기, ${L.length - V.limit}건 남음</button>` : ''}`;
}

/* ═════════ 주요 일정 ═════════ */
function eventsPanel() {
  const t = today(), H = S.linked ? A.now.holdings : {}, mine = [...Object.keys(H), ...S.list.KR, ...S.list.US];
  const L = B.events(t).filter(e => V.ev === '전체' || e.code && mine.includes(e.code));
  let day = null;
  const rows = L.map(e => {
    const h = e.day === day ? '' : `<li class="br-day">${md(e.day)} (${week(e.day)})${e.day === t + DAY ? ' <small class="sub">내일</small>' : ''}</li>`; day = e.day;
    return `${h}<li class="br-ev"><em>${e.kind}</em>${e.code ? `<button class="nm" data-x="go" data-v="${e.code}">${e.title}</button>` : `<span>${e.title}</span>`}${H[e.code] ? '<span class="br-w">보유</span>' : ''}</li>`;
  }).join('');
  return head('주요 일정', `${tx('ev', ['전체', ['내', S.linked ? '보유·관심' : '관심']], V.ev, '종목')} 예시`) + (rows ? `<ul class="br-cal">${rows}</ul>` : '<div class="void">다가오는 일정이 없어요.</div>');
}

/* ═════════ 화면 ═════════ */
/* 글자(날짜)를 적는 칸이 있는 곳은 적는 동안 다시 그리지 않음. 고르는 상자의 값은 한 번 더 맞춤 */
function paint(k, html) {
  const n = cell[k], a = document.activeElement; if (a && n.contains(a) && a.matches('input')) return;
  morph(n, html);
  for (const s of n.querySelectorAll('select')) { const o = s.querySelector('option[selected]'); if (o && s.value !== o.value) s.value = o.value }
}
function drawNews(all = B.news(days()), ref = days().at(-1)) {
  const L = found(all, ref);
  cell.count.textContent = `${L.length}건`;
  paint('ctl', controls(all, ref)); paint('list', list(L));
}
/* 내 탭의 블록. 브리핑 화면과 같은 내용이고, 거른 조건처럼 고른 값도 함께 씀 */
const box = (html, attr) => `<section class="pn${attr ? ' ' + attr : ''}">${html}</section>`;
export const BLOCK = {
  brIdx: () => box(idxPanel(closed(days())), 'br-idx'),
  brFlow: () => { const D = days(); return box(flowPanel(upto(D, closed(D)))) },
  brSum: () => { const D = days(), c = closed(D); return box(sumPanel(upto(D, c), c)) },
  brIssue: () => box(issuePanel(B.news(days()))),
  brNews: () => { const D = days(), all = B.news(D), ref = D.at(-1), L = found(all, ref); return box(`<h2><b>뉴스·공시</b><span class="meta">${L.length}건</span></h2><label class="find">${GLASS}<input type="search" data-k="q" value="${esc(V.q)}" placeholder="종목명, 코드, 키워드" aria-label="기사와 공시 찾기" autocomplete="off"></label><div class="br-ctl">${controls(all, ref)}</div><div data-br="list">${list(L)}</div>`) },
  brCal: () => box(eventsPanel()),
};
/* 누른 것이 있으면 브리핑 화면이나 내 탭의 블록을 다시 그림 */
function draw() {
  if (!S.linked && V.scope === '보유') V.scope = '전체';
  if (S.tab === 'my') return go.refresh(Object.keys(BLOCK));
  if (!el) return;
  const D = days(), c = closed(D), U = upto(D, c), all = B.news(D);
  el.style.setProperty('--br-top', stack() ? `${$('.top').offsetHeight - 1}px` : '0px'); // 좁은 화면에서는 위 줄 바로 아래에 붙음. 틈이 비치지 않게 1px 겹침
  paint('idx', idxPanel(c)); paint('flow', flowPanel(U)); paint('sum', sumPanel(U, c)); paint('issue', issuePanel(all)); paint('events', eventsPanel());
  drawNews(all, D.at(-1)); drawn = S.linked;
}
const clear = () => { Object.assign(V, FIRST); for (const i of document.querySelectorAll('input[data-k=q]')) i.value = '' };
function build() {
  el = document.createElement('div'); el.className = 'brief-page'; el.hidden = true;
  el.innerHTML = `<div class="br-bar"><span class="seg" style="--n:3;--i:0"><i></i>${PARTS.map(([k, t], i) => `<button data-x="jump" data-v="${k}" aria-current="${!i}">${t}</button>`).join('')}</span></div>
<section class="br-sec" id="br-signal" aria-label="종합 시그널"><section class="pn br-idx" data-br="idx"></section><div class="br-two"><section class="pn" data-br="flow"></section><section class="pn" data-br="sum"></section></div><section class="pn" data-br="issue"></section></section>
<section class="br-sec" id="br-news" aria-label="뉴스·공시"><section class="pn"><h2><b>뉴스·공시</b><span class="meta" data-br="count"></span></h2><label class="find">${GLASS}<input type="search" data-k="q" placeholder="종목명, 코드, 키워드" aria-label="기사와 공시 찾기" autocomplete="off"></label><div class="br-ctl" data-br="ctl"></div><div data-br="list"></div></section></section>
<section class="br-sec" id="br-events" aria-label="주요 일정"><section class="pn" data-br="events"></section></section>`;
  cv.append(el);
  for (const n of el.querySelectorAll('[data-br]')) cell[n.dataset.br] = n;
  el.addEventListener('click', click); el.addEventListener('change', change); el.addEventListener('input', type);
}
function click(e) {
  const b = e.target.closest('[data-x]'); if (!b || b.disabled) return; const { x, v } = b.dataset;
  if (x === 'go') return showSym(v);
  if (x === 'jump') return jump(v);
  if (x === 'span') V.span = v;
  else if (x === 'card') V.card = V.card === v ? null : v;
  else if (x === 'more') V.more = !V.more;
  else if (x === 'item') V.item = V.item === v ? null : v;
  else if (x === 'ev') V.ev = v;
  else if (x === 'sort') V.sort = V.sort === '최신순' ? '오래된순' : '최신순';
  else if (x === 'limit') V.limit += FIRST.limit;
  else if (x === 'reset') clear();
  else if (x === 'kind' || x === 'scope') { V[x] = v; V.limit = FIRST.limit }
  draw();
}
function change(e) {
  const k = e.target.dataset.k; if (!k || k === 'q') return;
  V[k] = e.target.value; V.limit = FIRST.limit;
  if (k === 'period' && V.period === '직접' && !V.from) { const ref = days().at(-1); V.from = iso(ref - 7 * DAY); V.to = iso(ref) }
  draw();
}
function type(e) { if (e.target.dataset.k !== 'q') return; V.q = e.target.value; V.limit = FIRST.limit; S.tab === 'my' ? go.refresh(['brNews']) : drawNews() }
export const blockEvents = { click, change, input: type };

/* ───────── 위의 세 칸: 누르면 그 자리로 내려가고, 굴리면 지금 자리를 표시 ───────── */
const mark = k => { const s = $('.br-bar .seg', el), i = PARTS.findIndex(a => a[0] === k); s.style.setProperty('--i', i); s.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-current', j === i)) };
export function jump(k) {
  pin = k; mark(k);
  const behavior = calm.matches ? 'auto' : 'smooth';
  if (k === 'signal') (stack() ? window : el).scrollTo({ top: 0, behavior }); else $(`#br-${k}`, el).scrollIntoView({ behavior, block: 'start' });
}
function spy() {
  if (!el || el.hidden || pin) return;
  const box = stack() ? document.documentElement : el, line = $('.br-bar', el).getBoundingClientRect().bottom + box.clientHeight * .3; // 위 줄에서 화면의 3할 아래까지 올라온 칸
  let now = 'signal';
  for (const [k] of PARTS) if ($(`#br-${k}`, el).getBoundingClientRect().top <= line) now = k;
  if (box.scrollTop > 0 && box.scrollTop + box.clientHeight >= box.scrollHeight - 4) now = 'events'; // 맨 아래에서는 마지막 칸
  mark(now);
}
document.addEventListener('scroll', spy, { capture: true, passive: true });
/* 손으로 다시 움직이기 전까지는 누른 칸을 표시한 채로 둠. 짧은 마지막 칸은 맨 위까지 올라오지 않아서 */
for (const n of ['wheel', 'touchstart', 'pointerdown', 'keydown']) document.addEventListener(n, e => { if (!e.target.closest?.('.br-bar')) pin = null }, { capture: true, passive: true });

/* 탭이 바뀔 때마다 부름 */
export function syncBriefing() {
  const on = pageNow() === 'briefing'; if (!el) { if (!on) return; build() }
  const turned = el.hidden === on; el.hidden = !on;
  if (on && (turned || drawn !== S.linked)) draw();
}
setInterval(() => { if (el && !el.hidden && !document.hidden) draw() }, 5000);

/* ───────── 노치의 AI ───────── */
export function openBriefing(part = 'signal') {
  go.tab('briefing');
  if (part === 'reset') { clear(); draw(); part = 'news' }
  requestAnimationFrame(() => jump(part));
}
/* 시장, 순매수, 일정, 전체 소식을 물었을 때. 바로 답하고 그 칸으로 가는 단추를 붙임. 브리핑에서 물으면 그 칸으로 내려감.
   L은 말에 나온 종목 */
export function briefAsk(t, L) {
  const on = S.tab === 'briefing', news = /뉴스|기사|공시|소식/.test(t);
  const kind = /공시/.test(t) && !/기사|뉴스|소식/.test(t) ? '공시' : /기사|뉴스만/.test(t) && !/공시/.test(t) ? '기사' : '';
  if (L.length) { // 종목을 말한 것은 주식현황 쪽 답. 브리핑에서 그 종목의 소식을 찾는 말만 여기서 받음
    if (!on || !news || /요약|근황/.test(t)) return null;
    clear(); V.q = sym(L[0]).name; V.kind = kind || '전체'; $('input[data-k=q]', el).value = V.q; draw(); openBriefing('news');
    return { t: `${V.q} ${kind ? josa(kind, '을') : '기사와 공시를'} 찾았어요.`, acts: [['brief', 'reset', '거르기 지우기']] };
  }
  const see = part => { if (!on) return { acts: [['brief', part, '브리핑에서 보기']] }; openBriefing(part); return {} };
  const D = days(), c = closed(D), U = upto(D, c);
  if (/(시장|코스피|코스닥).{0,8}(수급|순매수|순매도|누가)/.test(t) || on && /수급|순매수|순매도|외국인|기관|개인/.test(t)) {
    const rows = m => Object.entries(B.flows(m, U, 1)).map(([who, v]) => [`${m} ${who}`, uk(v), cls(v)]);
    return { t: `${md(c)} 투자자별 순매수예요.`, kv: [...rows('코스피'), ...rows('코스닥')], ...see('signal') };
  }
  /* 이슈를 묻는 말과 브리핑에서 소식을 요약해 달라는 말 */
  if (/이슈 ?(카드|모아|보여|정리|뭐|알려|있)|(오늘|요즘|시장) ?(의 )?이슈|^이슈/.test(t) || on && /(뉴스|기사|공시|소식).{0,6}(요약|정리)/.test(t)) {
    const R = ranked(B.news(D)).slice(0, 3);
    return { t: R[0].w > 0 ? '내 보유 비중이 큰 이슈부터예요.' : '기사와 공시가 많은 이슈부터예요.', kv: R.map(x => [x.title, `${x.L.length}건`]), note: '이슈 카드에서 묶은 기사와 공시를 볼 수 있어요.', ...see('signal') };
  }
  if (/시장 ?(요약|어때|상황|지표|분위기)|오늘 ?(시장|증시)|증시 ?(어때|요약|상황)|지수 ?(어때|알려|보여)/.test(t)) {
    const [a, b, sector, rest] = summary(U, (v, s) => s);
    return { t: `${md(c)} 장 마감 요약이에요.\n${a} ${b}`, note: `${sector} ${rest}`, ...see('signal') };
  }
  if (/(주요|이번 ?주|다음 ?주|경제|증시|앞으로) ?일정|일정 ?(보여|알려|뭐)|휴장|금통위|금융 ?통화 ?위원회|fomc/i.test(t)) {
    return { t: '다가오는 일정이에요.', kv: B.events(today()).slice(0, 5).map(e => [`${md(e.day)} (${week(e.day)})`, e.title]), note: '예시 일정이에요.', ...see('events') };
  }
  if (on && news) { // "공시만 보여줘", "반도체 뉴스"처럼 이 화면의 거르기를 말로. 업종이나 '전체'를 말하면 새로 묻는 것
    const sector = SECTORS.find(s => t.includes(s)) ?? (/배터리/.test(t) ? '2차전지' : /은행/.test(t) ? '금융' : '');
    if (sector || /전체|모든|모두/.test(t)) clear();
    if (kind) V.kind = kind; else if (/뉴스|소식/.test(t)) V.kind = '전체'; if (sector) V.sector = sector; V.limit = FIRST.limit; draw();
    openBriefing('news');
    return kind || sector ? { t: `${[sector, kind].filter(Boolean).join(' ')}만 보이게 했어요.`, acts: [['brief', 'reset', '거르기 지우기']] } : { t: '뉴스·공시 칸이에요.\n종목명이나 키워드로 찾을 수 있어요.' };
  }
  if (/브리핑|(전체|모든) ?(뉴스|기사|공시|소식)|원문 ?피드/.test(t)) {
    openBriefing(news || /원문/.test(t) ? 'news' : 'signal');
    return { t: on ? '브리핑에서 그 칸으로 내려갔어요.' : '브리핑으로 옮겼어요.' };
  }
  return null;
}
