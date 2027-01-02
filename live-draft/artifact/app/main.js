// 위 줄, 아래 줄, 알림함, 전체 정지, 그리고 모든 누르기를 한곳에서 받음
import { account, known, sym, useMaster } from '../src/market/index.js';
import { Feed, master } from '../src/market/feed.js';
import { S, A, M, BANK, $, $$, won, times, josa, root, cv, load, save, go, keepLook, setAccount, STOCK, esc, fp, money, pct, q, p, market, dayOf, firstRange, movesOf, daysOf, key, ACCT, sysDark, darkIn, oldAt, pageNow, venueOf } from './core.js';
import { apply, refresh, redraw, repaintAll, toggle, enlarge, isOn, endEdit, editKey, stack, measure, watchSize, tone, calm, dock, appear, showSym, myTabs, BK } from './layout.js';
import { E, act as chart, look, tick, marks, shutMenus } from './chart.js';
import { orderClick, orderInput, orderChange, orderTick, pickPrice, resetForm, cancelOrders, orderMemoDone, orderVenue } from './order.js';
import { aiKey, run, say, touch, takeBack, choose, talkSoon, hush } from './ai.js';
import { syncAccount, drawAccount, accountClick, accountInput, accountChange, memoDone } from './account.js';
import { syncPages, LOCKED } from './mypage.js';
import { syncHome } from './home.js';
import { syncBriefing } from './briefing.js';
import { startActivity, screenOpened } from './activity.js';
import { readNotices, setWatch, watchlist } from './team.js';
import { first, noticeText, feedText } from './bank.js';
import './extra.js';
import { syncStrip, restoreTab } from './mytab.js';
import './myedit.js';
import './tip.js';
import './dropdown.js';
import { pinOf, syncCharts } from './multi.js';
import { syncPair, pairTick } from './pair.js';

/* ───────── 아래 줄: 블록 켜고 끄기와 시세 상태 ───────── */
const ICON = { acct: 'M4 7h16v11H4zM4 11h16M15 15h2', watch: 'M12 4l2.400 5 5.600.8-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.600-.8z', book: 'M4 6h9M4 10h13M4 14h6M4 18h11', why: 'M9.500 9a2.600 2.600 0 1 1 3.700 2.400c-.8.4-1.200 1-1.200 1.900M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', cmp: 'M5 19V9M12 19V5M19 19v-7', trades: 'M5 8h13l-3-3M19 16H6l3 3', flow: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3.500 19c0-3 2.500-5 5.500-5s5.500 2 5.500 5M16 5.500a3 3 0 0 1 0 5M17.500 14.500c2 .6 3 2.300 3 4.500', info: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7', order: 'M6 8h12l-1 11H7zM9 8a3 3 0 0 1 6 0' };
$('#dock').innerHTML = dock.map(([k, s, n]) => `<button data-act="on" data-v="${k}" title="${n} 켜고 끄기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg><span>${s}</span></button>`).join('');
let shownTab = '';
function bars() {
  $$('#dock [data-act=on]').forEach(b => b.setAttribute('aria-pressed', isOn(b.dataset.v))); const cur = S.tab === 'stock' ? S.opener : S.tab, i = { home: 0, briefing: 1, account: 2 }[cur] ?? -1, aside = i < 0 && cur !== 'my', menu = $('#menu'); if (i >= 0) menu.style.setProperty('--i', i); menu.classList.toggle('off', i < 0); menu.hidden = aside; $('#back').hidden = !aside; // 마이페이지와 설정에서는 탭 대신 돌아가기
  $$('#menu button').forEach((b, j) => { const shut = !S.linked && Object.values(LOCKED).includes(b.dataset.tab); b.setAttribute('aria-pressed', j === i); b.classList.toggle('locked', shut); b.title = shut ? 'KIS API를 연결하면 쓸 수 있어요' : '' });
  const blocks = S.tab === 'stock' || S.tab === 'my' && S.linked; // 블록을 켜고 끄는 아래 줄은 블록이 보이는 화면에서만
  $('#dock').style.visibility = blocks ? '' : 'hidden'; $('#dock').classList.toggle('idle', !blocks); syncPair(); cv.setAttribute('aria-label', S.tab === 'stock' ? '종목 상세' : aside ? (S.tab === 'mypage' ? '마이페이지' : '설정') : i < 0 ? '내 탭' : $$('#menu button')[i].dataset.tab); syncHome(); syncBriefing(); syncAccount(); syncPages(); syncStrip();
  /* 내 계좌는 블록이 아니라서, 탭에 들어온 순간에 칸마다 같은 움직임을 줌. 처음 열 때와 상세 창을 닫을 때는 그냥 보여 줌 */
  const at = pageNow(); if (shownTab && shownTab !== at) $$('.acct-page:not([hidden]) .pn:not([hidden])', cv).forEach(appear);
  shownTab = at;
  const e = $('#edit'); e.hidden = S.tab !== 'my' || !S.linked || stack() || !myTabs().length; e.setAttribute('aria-pressed', S.edit); e.textContent = S.edit ? '다 했어요' : '배치 바꾸기'; go.syncEdit?.(); state();
}
let oldOn = false;
function state() {
  const ph = market(), s = M.feed.status(), old = oldAt(), t = $('#openTag'), o = old ? `시세 ${s.word}` : ph, last = s.at && new Date(s.at + 9 * 36e5).toISOString().slice(11, 19);
  /* 위 줄의 장 상태. 끊기면 그 자리에서 바로 알리고, 평소에는 마우스를 올렸을 때 연결 상태와 마지막 수신 시각을 보여 줌 */
  const say2 = [{ 정상: '시세 연결 정상', 끊김: '시세가 끊겼어요', 지연: '시세가 늦게 오고 있어요', '복구 중': '실시간 시세를 다시 잇는 중이에요', '장 닫힘': '장이 닫혔어요' }[s.word], last ? `마지막 수신 ${last}` : ''];
  const h = `<span>${o}${old ? ` ${old}` : ''}</span><span class="tip2" id="feedTip" role="tooltip"><b>${say2[0]}</b>${say2[1]}${S.linked ? `<b>${feedText()}</b>${BANK.feed ? '' : '체결 알림이 늦을 수 있어요'}` : ''}</span>`; if (t.innerHTML !== h) t.innerHTML = h; t.dataset.on = !old && ph === '장중'; t.dataset.bad = old ? s.word : '';
  if (!!old !== oldOn) { oldOn = !!old; $('#app').classList.toggle('old', oldOn); look(); redraw('order') } link(s, ph === '장중'); // 마지막 값을 지금 가격처럼 보이지 않게
  const on = S.linked, n = on ? box.filter(b => !b.read).length : 0, B = $('#inboxBtn b'); B.hidden = !n; B.textContent = n; $('#stopbar').hidden = !on || !A.now.stopped; 
  const tagInfo = $('#noticeTag'), partial = ['INCOMPLETE', 'FAILED'].includes(BANK.executionFeed?.reconciliation);
  tagInfo.hidden = !on || !(BANK.stream === false || partial || BANK.feed === false);
  if (on) {
    tagInfo.textContent = BANK.stream === false ? '브라우저 알림 끊김' : partial ? '주문 대조 확인 필요' : '체결통보 미연결';
    tagInfo.title = feedText() + ' · 오늘 주문에서 확인해 주세요.';
  }
  const tag = $('#acctTag'), label = on ? ACCT : '연결 전'; if (tag.textContent !== label) { tag.textContent = label; tag.classList.toggle('paper', !on); tag.title = on ? '백엔드로 연결한 내 계좌예요. 주문을 넣으면 진짜로 나가요' : BANK.why }
}
/* 시세가 끊기거나 다시 이어지면 알려 줌 */
let cut = 0, lost = false;
function link(s, open) {
  const bad = open && !!oldAt(); if (!bad) cut = 0; else cut ||= Date.now();
  if (bad && !lost && Date.now() - cut > 4000) { lost = true; note('시세', '시세가 끊겼어요. 다시 잇는 중이에요') } else if (!bad && lost) { lost = false; note('시세', '시세가 다시 이어졌어요') }
}
setInterval(() => { state(); if (S.linked) orderTick() }, 1000);

/* ───────── 알림함 ───────── */
let box = load(key('draft4-inbox'), []).filter(b => b.kind !== '체결' && !b.nid), alerts = load(key('draft4-alerts'), []).filter(a => !a.news);
const keepBox = () => { save(key('draft4-inbox'), box.filter(b => !b.nid).slice(0, 60)); /* 체결 알림은 백엔드에 있어서 저장하지 않음 */ save(key('draft4-alerts'), alerts) }, IN = $('#inbox');
/* 알림 하나. 가격은 한 번 울리면 끝나고, 등락과 배수는 종목마다 하루에 한 번 울림.
   sym이 '*'면 내 종목 모두라서 새로 산 종목도 저절로 들어감. 이 화면이 열려 있는 동안에만 울림 (백엔드의 알림 API는 아직 재생 시연에서만 됨) */
const target = a => a.sym === '*' ? '내 종목 모두' : sym(a.sym).name, cond = a => a.kind === '등락' ? `하루에 ${Math.abs(a.v)}% 넘게 ${a.v < 0 ? '내리면' : '오르면'}` : a.kind === '배수' ? `평소의 ${a.v}배 넘게 움직이면` : `${money(a.sym, a.price)} ${josa(a.op, '이')} 되면`;
const sameAs = a => alerts.find(b => b.on && b.sym === a.sym && b.kind === a.kind && b.v === a.v && b.price === a.price && b.op === a.op);
const nowOf = a => a.sym === '*' ? `지금 ${Object.keys(A.now.holdings).length}종목` : a.kind === '배수' ? `지금 ${times(a.sym)?.toFixed(1) ?? '–'}배` : a.kind === '등락' ? `지금 ${pct(p(a.sym))}` : `지금 ${fp(a.sym, q(a.sym).price)}`;
let mk = { open: false, sym: '', kind: '이하', v: '' };
const maker = () => `<details class="mk" ${mk.open ? 'open' : ''}><summary>직접 만들기</summary><form><select data-k="sym" aria-label="지켜볼 종목"><option value="">${sym(S.sym).name}</option><option value="*" ${mk.sym === '*' ? 'selected' : ''}>내 종목 모두</option></select><select data-k="kind" aria-label="조건">${(mk.sym === '*' ? [] : [['이하', '가격이 이하로'], ['이상', '가격이 이상으로']]).concat([['내림', '하루에 % 넘게 내리면'], ['오름', '하루에 % 넘게 오르면'], ['배수', '평소의 몇 배 움직이면']]).map(x => `<option value="${x[0]}" ${mk.kind === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select><input data-k="v" inputmode="decimal" autocomplete="off" value="${esc(mk.v)}" placeholder="${{ 이하: '가격', 이상: '가격', 배수: '배' }[mk.kind] ?? '%'}" aria-label="기준 값"><button class="main">저장</button></form></details>`;
function drawBox() {
  if (!S.linked) { IN.innerHTML = '<h2><b>알림함</b><span class="meta"></span><button data-act="inbox">닫기</button></h2><p class="none">KIS API를 연결하면 알림을 받을 수 있어요.<button data-act="tab" data-v="mypage">연결하기</button></p>'; return }
  const on = alerts.filter(a => a.on), T = t => { const d = new Date(t); return `${d.toDateString() === new Date().toDateString() ? '' : `${d.getMonth() + 1}.${d.getDate()} `}${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
  IN.innerHTML = `<h2><b>알림함</b><span class="meta">화면이 열려 있을 때 울려요</span><button data-act="inbox">닫기</button></h2><h3>지켜보는 중</h3><ul>${on.map(a => `<li><span class="t">${target(a)}, ${cond(a)}</span><small class="sub">${A.now.stopped ? '알림을 멈춰서 쉬고 있어요' : nowOf(a)}</small><button data-act="unalert" data-v="${a.id}" aria-label="이 알림 지우기">지우기</button></li>`).join('') || '<li class="none">노치에서 "3% 넘게 빠지면 알려줘"라고 말해 보세요</li>'}</ul>${maker()}<h3>받은 알림</h3><ul>${box.map(b => `<li class="${b.read ? '' : 'new'}"><button class="go" data-act="note" data-v="${b.id}"><em>${b.kind}</em><span class="t">${esc(b.t)}</span><small class="sub">${T(b.at)}</small></button></li>`).join('') || '<li class="none">받은 알림이 없어요</li>'}</ul>`;
}
function openBox(on = IN.hidden) { IN.hidden = !on; $('#inboxBtn').setAttribute('aria-expanded', on); if (on) { drawBox(); if (S.linked) { const seen = box.filter(b => b.nid && !b.read).map(b => b.nid); box.forEach(b => b.read = true); keepBox(); void readNotices(seen) } state() } }
/* 새 알림: 알림함에 쌓고, 체결이나 거절처럼 바로 알아야 하는 것은 화면 아래 가운데에도 잠깐 띄움 */
const QUIET = new Set(['주문 접수', '정지']), TO = $('#toasts');
function toast(kind, t, s, more = [], act = s ? 'sym' : 'inbox') { // act는 글을 눌렀을 때 할 일
  const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = `<button data-act="${act}" data-v="${s ?? ''}"><em>${kind}</em><span>${esc(t)}</span></button>${more.map(a => `<button class="chip2" data-act="${a[0]}" data-v="${a[1]}">${a[2]}</button>`).join('')}`; TO.append(d); while (TO.children.length > 3) TO.firstChild.remove();
  const close = () => { d.classList.add('bye'); setTimeout(() => d.remove(), 180) }, bye = () => d.matches(':hover') ? setTimeout(bye, 1500) : close(); setTimeout(bye, 6500);
  d.addEventListener('click', e => { if (e.target.closest('.chip2')) close() }); // 단추를 눌렀으면 할 일이 끝난 알림이라 닫음
}
const note = (kind, t, s, more) => { box.unshift({ id: Date.now() + Math.random(), at: Date.now(), kind, t, sym: s, read: !IN.hidden }); keepBox(); if (!IN.hidden) drawBox(); else if (!QUIET.has(kind)) toast(kind, t, s, more); state() };
go.toast = toast;
/* 백엔드가 준 체결·거부 알림. 번호(nid)로 한 번만 넣음. fresh면 방금 생긴 것이라 화면에도 띄움 */
go.notices = (L, fresh) => {
  const have = new Set(box.map(b => b.nid)), add = L.filter(n => !have.has(n.id)).map(n => ({ id: `n${n.id}`, nid: n.id, at: n.at, kind: n.kind === 'FILL' ? '체결' : '주문 거부', t: noticeText(n), sym: n.code, read: n.read || !IN.hidden })); if (!add.length) return;
  box = [...add, ...box].sort((a, b) => b.at - a.at); if (!IN.hidden) { drawBox(); void readNotices(add.filter(b => !L.find(n => n.id === b.nid).read).map(b => b.nid)) } else if (fresh) add.slice(-3).forEach(b => toast(b.kind, b.t, b.sym)); state();
};
go.alerts = () => alerts.filter(a => !a.kind);
go.addAlert = a => addAlert(a); /* 차트의 수평선에서 누르는 알림. 사람이 직접 눌렀으니 바로 켬 */
/* AI가 만든 알림은 저장을 눌러야 시작함. 여기서는 무엇을 지켜볼지만 적어 둠 */
const drafts = new Map(); go.draftAlert = a => { const id = String(Date.now() + Math.random()), hit = p(a.sym === '*' ? S.sym : a.sym), x = a.sym === '*' ? null : q(a.sym).price; drafts.set(id, a); return { id, same: !!sameAs(a), text: a.sym === '*' ? `내 종목이 ${cond(a)}` : a.kind ? `${sym(a.sym).name}, ${cond(a)}` : `${josa(sym(a.sym).name, '이')} ${cond(a)}`, rows: [['대상', a.sym === '*' ? `내 종목 모두 (지금 ${Object.keys(A.now.holdings).length}종목)` : target(a)], ['조건', cond(a)]], met: a.sym !== '*' && (a.kind === '등락' ? (a.v < 0 ? hit <= a.v : hit >= a.v) : a.kind === '배수' ? (times(a.sym) ?? 0) >= a.v : a.op === '이상' ? x >= a.price : x <= a.price) } };
function addAlert(a) { if (sameAs(a)) return false; alerts.unshift({ ...a, id: Date.now(), on: true }); keepBox(); levels(); follow(); if (!IN.hidden) drawBox(); return true }
IN.addEventListener('toggle', e => { if (e.target.matches('.mk')) mk.open = e.target.open }, true);
IN.addEventListener('input', e => { const k = e.target.dataset.k; if (k) mk[k] = e.target.value });
IN.addEventListener('change', e => { const k = e.target.dataset.k; if (k === 'sym' && mk.sym === '*' && /이하|이상/.test(mk.kind)) mk.kind = '내림'; if (k === 'sym' || k === 'kind') drawBox() });
IN.addEventListener('submit', e => {
  e.preventDefault(); const v = +mk.v.replace(/[^\d.]/g, ''), s = mk.sym || S.sym; if (!(v > 0)) return $('[data-k=v]', IN).focus();
  const a = mk.kind === '배수' ? { sym: s, kind: '배수', v } : mk.kind === '내림' || mk.kind === '오름' ? { sym: s, kind: '등락', v: mk.kind === '내림' ? -v : v } : { sym: s, price: v, op: mk.kind };
  if (addAlert(a)) { mk = { ...mk, v: '', open: false }; drawBox() } else { const m = $('.mk form', IN); m.dataset.msg = '같은 알림이 이미 있어요' }
});
/* 조건이 맞는 알림을 울림. 멈춰 두면 쉼 */
function ring(C) {
  if (A.now.stopped) return; const day = account.today(), mine = Object.keys(A.now.holdings); let hit = false;
  for (const a of alerts) for (const c of !a.on ? [] : a.sym === '*' ? mine : [a.sym]) {
    if (!a.on || !C.has(c) || !q(c).price || !M.feed.trading()) continue; const v = p(c), n = josa(sym(c).name, '이'), x = times(c), many = x == null ? '' : ` 평소 하루 움직임의 ${x.toFixed(1)}배예요`;
    if (!a.kind) { if (a.op === '이상' ? q(c).price < a.price : q(c).price > a.price) continue; a.on = false; hit = true; note('가격', `${n} ${money(c, a.price)} ${josa(a.op, '이')} 됐어요`, c); continue }
    if (a.fired?.[c] === day || (a.kind === '등락' ? (a.v < 0 ? v > a.v : v < a.v) : x == null || x < a.v)) continue; a.fired = { ...a.fired, [c]: day }; hit = true; note(a.kind, `${n} ${Math.abs(v).toFixed(1)}% ${v < 0 ? '내렸어요' : '올랐어요'}.${many}`, c);
  }
  if (hit) { keepBox(); levels() }
}

/* ───────── 멈춤: 알림을 멈추고, 고른 주문을 같이 취소함. 이미 접수된 주문은 고르지 않으면 남음. 멈출지는 사람이 확인하고 누름 ───────── */
const ST = $('#stopAsk');
const askStop = () => {
  const n = alerts.filter(a => a.on).length, D = A.now.orders.filter(o => BANK.order && o.state === '대기' && !o.pending && o.can), W = A.now.orders.filter(o => o.state === '확인 중' || o.pending).length, off = A.now.stopped; if (off && !D.length) return;
  ST.innerHTML = `<p class="lead">${off ? '접수된 주문을 취소할까요?' : '알림을 멈출까요?'}</p>${off ? '' : `<p class="det">알림 ${n}건이 바로 멈춰요. 직접 넣는 주문은 계속 할 수 있어요.</p>`}${D.length ? `<p class="det">이미 접수된 주문 ${D.length}건은 그대로 남아요. 취소할 주문은 한 건씩 확인해 주세요.</p><div class="picks">${D.length > 1 ? '<label class="all"><input type="checkbox" data-all> 모두 고르기</label>' : ''}${D.map(o => `<label><input type="checkbox" value="${o.id}"> ${sym(o.code).name} <b class="${o.side === 'buy' ? 'up' : 'dn'}">${o.side === 'buy' ? '매수' : '매도'}</b> ${won(o.left)}주<span>${fp(o.code, o.price)}</span></label>`).join('')}</div>` : ''}${W ? `<p class="det">답을 기다리는 주문 ${W}건은 확인이 끝난 뒤에 주문 칸에서 취소할 수 있어요.</p>` : ''}<div class="go2"><button data-act="stopno">돌아가기</button><button class="main" style="--c:var(--up)" data-act="stopyes"></button></div>`;
  ST.hidden = false; const say2 = () => { const k = $$('.picks input[value]:checked', ST).length, b = $('[data-act=stopyes]', ST); b.textContent = off ? `${k}건 취소 검토` : k ? `멈추고 ${k}건 취소 검토` : '멈추기'; b.disabled = off && !k }; say2();
  ST.onchange = e => { if (e.target.matches('[data-all]')) $$('.picks input[value]', ST).forEach(i => i.checked = e.target.checked); say2() }; $('[data-act=stopno]', ST).focus();
};

/* ───────── 화면을 바꾸는 일 ───────── */
const follow = () => { const L = [...S.list, ...Object.keys(A.now.holdings), ...alerts.filter(a => a.sym !== '*').map(a => a.sym), ...A.now.orders.filter(o => o.state === '대기' || o.state === '확인 중').map(o => o.code), ...S.recent, ...(S.pair ? [S.pair.sym] : [])]; M.feed.follow(S.sym, L); M.feed.look(S.sym, venueOf()) };
const RANGED = ['why', 'cmp', 'flow'];
let asked = null;
export async function setSym(c) {
  if (sym(c).code !== c || c === S.sym) return; asked = c;
  if (!M.feed.ready(c)) { S.wait = c; redraw('watch'); try { await M.feed.load(c) } catch (e) { say({ t: `${josa(sym(c).name, '을')} 불러오지 못했어요.`, note: e.message }); return } finally { S.wait = null; redraw('watch') } if (asked !== c) return }
  S.recent = [c, ...S.recent.filter(x => x !== c)].slice(0, 20); S.sym = c; resetForm(c); M.feed.load(c).catch(() => {}); firstRange(); keepLook(); follow(); look(true); syncPair();
  M.feed.deepen(c); const L = STOCK.filter(k => k !== 'chart' && k !== 'acct' && BK[k].vis); redraw(...L); if (!calm.matches) L.forEach(k => BK[k].bd.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' })); $('#nameTag') && ($('#nameTag').textContent = sym(c).name);
  syncCharts();
}
/* 구간 고르기. live는 끄는 중이라 바로바로 */
function pick(id, a, b, live) {
  S.drag = !!live; S.rgOff = false; M.feed.hold(S.drag);
  if (id != null) { const m = movesOf().find(x => x.id === id); if (!m) return; S.ev = id; S.rg = [m.from, m.to]; if (S.look.frame !== 'day' && S.look.frame !== 'week') chart.frame('day'); E.focus(m.from) }
  else { S.rg = [a, b]; const o = movesOf().map(m => [Math.min(b, m.to) - Math.max(dayOf(a), m.from), m]).filter(x => x[0] >= 0).sort((x, y) => y[0] - x[0])[0]; S.ev = o ? o[1].id : null }
  marks(); refresh(RANGED, !live);
}
function theme(mode = S.dark ? 'light' : 'dark') {
  if (typeof mode === 'boolean') mode = mode ? 'dark' : 'light'; S.mode = mode; keepLook(); syncPages(); // 설정의 색상 모드에도 바로 보이게
  const dark = darkIn(mode); if (dark === S.dark) return; const f = () => { S.dark = dark; root.className = tone(); root.classList.add('still'); Object.values(BK).forEach(({ bd: n }) => { if (n) { n.classList.remove('dark', 'light'); n.classList.add(tone()) } }); look(); syncCharts(); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('still'))) };
  document.startViewTransition && !calm.matches ? document.startViewTransition(f) : f();
}
sysDark.addEventListener('change', () => { if (S.mode === 'system') theme('system') });
const fromHash = () => { const h = location.hash.slice(1); return ['briefing', 'account', 'mypage', 'settings', 'my', 'stock'].find(t => h.startsWith(t)) ?? 'home' };
const hashOf = t => '#' + t;
const shutNote = t => say({ t: `${josa(LOCKED[t], '은')} KIS API를 연결하면 쓸 수 있어요.\n마이페이지에서 연결할 수 있어요.`, acts: [['tab', 'mypage', '연결하기']] });
let from = 'home'; // 마이페이지와 설정에서 돌아갈 탭
function goTab(t) {
  if (!S.linked && LOCKED[t]) { history.replaceState(null, '', hashOf(S.tab)); shutNote(t); return } // 연결 전에 잠긴 탭: 화면은 그대로 두고 노치로 알림
  if (t === S.tab) { if (location.hash !== hashOf(t)) { history.replaceState(null, '', hashOf(t)); apply() } return }
  const was = S.tab; if (was !== 'mypage' && was !== 'settings') from = was === 'stock' ? S.opener : was;
  if (t === 'stock') S.opener = was === 'mypage' || was === 'settings' ? 'home' : was; // 상세 창은 연 화면 위에 뜨고, 닫으면 그 화면으로 돌아감
  endEdit(); S.tab = t; S.big = null; history.replaceState(null, '', hashOf(t)); apply(); follow();
}
const levels = () => go.levels();
/* 위 메뉴. 연결 전에는 내 계좌와 내 탭이 잠겨 있음 */
const PAGE = { 홈: 'home', 브리핑: 'briefing', '내 계좌': 'account', '내 탭': 'my' };
const page = t => PAGE[t] && goTab(PAGE[t]);
Object.assign(go, { bars, note, look: () => look(), follow: () => follow(), sym: setSym, pick, theme, tab: goTab, state,
  venue: v => { if (S.venue === v) return; S.venue = v; orderVenue(); M.feed.look(S.sym, venueOf()); look(true); redraw('book', 'trades', 'order'); syncPair(); syncCharts() } });

/* 관심종목의 별: 백엔드에 저장하고, 백엔드가 돌려준 목록으로 바꿈. 못 바꿨으면 까닭을 돌려줌. quiet면 말하지 않음 */
go.star = async (v, quiet) => {
  const on = !S.list.includes(v), show = L => { S.list = L; follow(); redraw('watch'); go.home() }, was = S.list, bad = (t, why) => { if (!quiet) say({ t, note: why }); return why ? `${t}\n${why}` : t };
  if (!BANK.userId) return bad('로그인하면 관심종목을 쓸 수 있어요.'); if (sym(v).id == null) return bad('백엔드의 종목 목록에 없어서 관심종목에 넣을 수 없어요.');
  show(on ? [v, ...was] : was.filter(x => x !== v)); const r = await setWatch(sym(v).id, on); if (r.ok) return show(r.codes); show(was); return bad(`관심종목을 ${on ? '넣지' : '빼지'} 못했어요.`, r.why);
};

/* ───────── 누르기 ───────── */
const DO = {
  pair: () => { S.pair = { sym: S.sym === '000660' ? '005930' : '000660', venue: 'KRX' }; follow(); bars() }, unpair: () => { S.pair = null; follow(); bars(); tick() },
  sym: (v, direct) => { S.watch.q = ''; const same = v === S.sym; showSym(v, direct); if (same) touch('chart'); redraw('watch'); go.home() }, closeSheet: v => { if (v === 'out' && $('#scrim').dataset.hold) return; hush(); goTab(S.opener) }, on: v => { toggle(v) }, big: v => enlarge(v), ev: v => pick(v), ask: v => run(v, null), tab: v => { hush(); openBox(false); goTab(v) }, back: () => goTab(!S.linked && LOCKED[from] ? 'home' : from), inbox: () => openBox(), stop: askStop,
  stopno: () => { ST.hidden = true }, stopyes: () => {
    const L = $$('.picks input[value]:checked', ST).map(i => i.value), first = !A.now.stopped; ST.hidden = true; if (first) setAccount({ ...A.now, stopped: true }); cancelOrders(L);
    const done = L.length ? `주문 ${L.length}건을 하나씩 검토해 주세요` : ''; note('정지', first ? `알림을 멈췄어요${done && `. ${done}`}` : done); levels(); state(); redraw('order', 'book'); drawAccount(true);
  },
  unstop: () => { setAccount({ ...A.now, stopped: false }); note('정지', '알림을 다시 켰어요'); state(); drawAccount(true) },
  aiundo: () => takeBack(), undo: () => takeBack(), airedo: () => takeBack(true), pickSym: v => choose(v), pick: v => go.pick2(+v), page: v => page(v),
  mytabUndo: v => restoreTab(v), myUndo: () => go.myUndo?.(), alertSave: v => { const a = drafts.get(v); drafts.delete(v); talkSoon(!a ? { t: '이미 저장했거나 지난 알림이에요. 다시 말해 주세요.' } : addAlert(a) ? { t: `${josa(target(a), '을')} 지켜보기 시작했어요.\n${cond(a)} 알려 드려요.`, note: A.now.stopped ? '지금은 알림이 멈춰 있어서, 다시 켜면 움직여요.' : '이 화면이 열려 있는 동안 울려요. 알림함에서 지울 수 있어요.', acts: [['inbox', '', '알림함 보기']] } : { t: '같은 알림이 이미 있어요.', acts: [['inbox', '', '알림함 보기']] }) },
  alertOne: v => { const a = drafts.get(v); if (!a) return; drafts.delete(v); go.showDraft({ ...a, sym: S.sym }) }, alertNo: v => { drafts.delete(v); talkSoon({ t: '알림을 만들지 않았어요.' }) },
  unalert: v => { alerts = alerts.filter(a => a.id !== +v); keepBox(); drawBox(); levels() }, note: (v, direct) => { const b = box.find(x => String(x.id) === v); if (b?.sym) showSym(b.sym, direct) },
  watchTab: v => { S.watch.tab = v; S.watch.q = ''; redraw('watch') },
  star: v => go.star(v),
  flow: v => { S.flow = v; redraw('flow') }, retry: () => { M.feed.retry(); look(true); repaintAll() },
};
/* 주문과 관련된 곳은 사람이 직접 한 입력만 받음. 스크립트가 만든 누르기와 적기는 여기서 버림 */
const OFF = t => t.closest?.('[data-agent="off-limits"]'), guard = e => { if (!e.isTrusted && OFF(e.target)) { e.preventDefault(); e.stopImmediatePropagation() } };
for (const n of ['click', 'input', 'change', 'keydown', 'pointerdown', 'mousedown']) document.addEventListener(n, guard, true);
document.addEventListener('click', e => {
  shutMenus(e.target); if (!IN.hidden && !IN.contains(e.target) && !e.target.closest('#inboxBtn,[data-act=inbox]')) openBox(false); if (!ST.hidden && !ST.contains(e.target) && !e.target.closest('[data-act=stop]')) ST.hidden = true;
  const b = e.target.closest('button'); if (!b || b.disabled) return; if (S.edit && b.closest('.block')) return; const d = b.dataset;
  if (S.tab === 'my' && ownBlock(b, d)) return;
  if (d.a) return accountClick(b, e.isTrusted); if (d.o) return orderClick(b); if (d.act === 'px') return price(d.v);
  if (d.act) {
    const result = ['sym', 'note'].includes(d.act) ? DO[d.act](d.v, e.isTrusted) : DO[d.act]?.(d.v);
    // 기본 배치로 뜬 차트와 호가는 직접 열람에서 제외한다.
    if (e.isTrusted && ['book', 'chart'].includes(d.v) &&
      ((d.act === 'on' && isOn(d.v)) || (d.act === 'big' && S.big === d.v))) screenOpened(d.v, S.sym);
    return result;
  }
  if (b.id === 'edit') go.myEdit(); else if (d.tab) page(d.tab);
});
/* 내 탭의 블록을 눌렀을 때. 수급의 기간은 블록마다 따로 고르고, 종목을 따로 고른 블록에서 값이나 날을 누르면 그 종목으로 바꾼 뒤에 이어 감 */
function ownBlock(b, d) {
  const id = b.closest('.block')?.dataset.i; if (!id) return false;
  if (d.act === 'flow') { go.setOpt(id, { v: d.v }); redraw(id); return true }
  const code = pinOf(id); if (!code || code === S.sym || !['px', 'ev'].includes(d.act)) return false;
  const { act, v } = d; setSym(code).then(() => { if (S.sym === code) act === 'px' ? price(v) : DO[act]?.(v) });
  return true;
}
/* 호가의 값을 누르면 주문 칸에 넣음 */
function price(v) { if (!S.linked) return; if (!BK.order.vis) toggle('order', true); pickPrice(+v) }
/* 목록에 마우스를 올리면 그 종목을 미리 받아 둠. 누르면 바로 열리게 */
let over = 0; document.addEventListener('mouseover', e => { const b = e.target.closest?.('[data-act=sym]'); clearTimeout(over); if (b && b.dataset.v !== S.sym) over = setTimeout(() => M.feed.load(b.dataset.v, 1).catch(() => {}), 90) });
document.addEventListener('input', e => { if (e.target.dataset.f === 'find') { S.watch.q = e.target.value; redraw('watch') } if (e.target.dataset.o) orderInput(e); if (e.target.dataset.a) accountInput(e) });
document.addEventListener('change', e => { if (e.target.dataset.o) orderChange(e); if (e.target.dataset.a) accountChange(e) });
document.addEventListener('keydown', e => {
  if (e.isComposing) return; // 한글을 합치는 중에 누른 엔터는 글자를 끝내는 것
  /* Esc는 가장 위의 것부터 하나씩: 차트의 그리기와 메뉴, 노치, 알림함과 정지 창, 적는 칸, 그다음에 상세 창 */
  const busy = e.defaultPrevented || !IN.hidden || !ST.hidden || !!$('details[open]', cv);
  if (e.key === 'Escape') { shutMenus(); ST.hidden = true; if (!IN.hidden) openBox(false) } if (aiKey(e)) return; if (S.edit && editKey(e)) return;
  if (e.key === 'Escape' && S.tab === 'stock' && !busy) { if (e.target.matches?.('input,textarea,select')) e.target.blur(); else goTab(S.opener); return }
  if (e.target.dataset?.f === 'find' && e.key === 'Enter') { const f = $('.block[data-b=watch] .bd:not(.zz):not(.gh) .wl [data-act=sym]'); if (f) DO.sym(f.dataset.v) } if (e.target.dataset?.o && e.key === 'Enter' && e.target.matches('input')) e.target.blur();
});
/* 구매 이유 칸: Enter는 저장, Shift+Enter는 다음 줄. 한글을 합치는 중에 누른 Enter는 줄이 바뀌기 직전(beforeinput)에 와서 글자가 잘리지 않음 */
let shift = false; document.addEventListener('keydown', e => { shift = e.shiftKey; if (e.key === 'Escape' && e.target.dataset?.a === 'memoText') memoDone(e.target) }, true);
document.addEventListener('beforeinput', e => { const t = e.target, d = t.dataset; if (shift || e.inputType !== 'insertLineBreak' || d.a !== 'memoText' && d.o !== 'memoText') return; e.preventDefault(); d.a ? memoDone(t) : orderMemoDone(t) });

/* ───────── 실시간: 들어온 변화를 모아서 화면이 새로 그려질 때 한 번만 반영 ───────── */
let hit = new Set(), raf = 0, slow = 0, delayed = 0, why0 = '';
// 장 마감 후에는 다음 체결이 오지 않는다. 제한 시간 안에 받은 마지막 REST 응답도 반드시 그린다.
function refreshDetails() {
  clearTimeout(delayed);
  delayed = 0;
  if (S.edit) return;
  slow = performance.now();
  refresh(['why', 'flow', 'info', 'cmp']);
  const w = movesOf().map(m => m.pct.toFixed(1)).join('|');
  if (w !== why0) { why0 = w; marks() }
}
function flush() {
  raf = 0; const C = hit; hit = new Set();
  if (S.linked) { ring(C); drawAccount() }
  if (C.has(S.sym) && !S.rg[0] && daysOf().length) { firstRange(); marks(); if (!S.edit) redraw('why', 'flow', 'cmp') }
  if (C.has(S.sym)) tick();
  pairTick(C);
  syncCharts(C);
  const L = ['watch', 'acct'];
  if (C.has(S.sym)) L.push('book', 'trades', ...(S.linked ? ['order'] : []));
  if (!S.edit) refresh(L);
  const remaining = 1200 - (performance.now() - slow);
  if (remaining <= 0) refreshDetails();
  else delayed ||= setTimeout(refreshDetails, remaining);
}
const wake = L => { L.forEach(c => hit.add(c)); raf ||= requestAnimationFrame(flush) };

/* ───────── 시작 ───────── */
go.bank = a => { if (a === A.now) return; setAccount(a); levels(); refresh(['order', 'book']); drawAccount(); go.home() };
/* 종목 목록과 관심종목을 받은 다음에 그림. 시세는 오는 대로 채움 */
async function connect() {
  if (BANK.step === 'off') throw Error(BANK.why);
  const [rows, W] = await Promise.all([master(), BANK.userId ? watchlist() : { ok: true, codes: [] }]); useMaster(rows);
  startActivity(rows, () => myTabs().find(t => t.on)?.id);
  S.list = W.ok ? W.codes : []; S.listWhy = W.ok ? '' : W.why; S.recent = S.recent.filter(known); if (!known(S.sym)) S.sym = S.list[0] ?? '005930';
  M.feed = Feed.start(S.sym, venueOf()); void first();
}
{
  const wait = document.createElement('div'); wait.className = 'boot'; wait.setAttribute('role', 'status'); cv.append(wait); wait.innerHTML = '<div class="wait"><i></i><i></i><i></i><span>종목 목록과 계좌를 받는 중이에요</span></div>';
  try { await connect() } catch (e) {
    wait.innerHTML = `<div class="ask"><p class="lead">백엔드에 연결하지 못했어요</p><p class="det">${esc(e.message)}</p><div class="go2"><button class="main" style="--c:var(--ink)">다시 시도</button></div></div>`;
    await new Promise(r => { wait.onclick = e => e.target.closest('button') && r() }); location.reload(); await new Promise(() => {});
  }
  wait.remove();
}
M.feed.onChange(wake);
if (!S.recent.length) S.recent = [S.sym];
S.tab = fromHash(); const shut = !S.linked && LOCKED[S.tab] ? S.tab : null; if (shut) { S.tab = 'home'; history.replaceState(null, '', '#home') } if (S.tab === 'my' && stack()) S.edit = false; firstRange(); measure(); apply({ anim: false }); look(true); follow(); watchSize(); state(); M.feed.deepen(S.sym); if (shut && BANK.userId) shutNote(shut);
addEventListener('hashchange', () => goTab(fromHash()));
document.fonts?.ready.then(() => E.repaint());
Object.assign(window, { __app: { S, A, M, E, go, run, chart } }); // 확인할 때 쓰는 손잡이. 주문 함수는 넣지 않음
