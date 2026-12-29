// 위쪽 가운데 노치에서 펼쳐지는 AI 대화. 크게 펼치면 왼쪽에 새 대화, 지난 대화, 오늘 쓴 횟수가 있음. 크게 펼친 것은 밖을 눌러야 닫힘(접기, Esc 포함).
// 화면을 바꾸는 말은 정해 둔 규칙으로 알아들음. 화면은 단추와 똑같은 함수로만 바꾸고, 바꾼 것은 되돌리기 단추로 되돌림.
// 마이크와 주문하는 말은 localhost에서 AI 서버를 켰을 때만 진짜 AI가 들음 (voice.js). 주문은 칸을 채우고 확인 단계를 여는 데까지만 하고, 넣는 것은 사람이 누름
import { findSyms, missedSym, search, sym, isUS, ratios, checks, paper, limitsOf } from '../src/market/index.js';
import { EXAMPLES } from '../src/chart/extras.js';
import { ranked } from './blocks.js';
import { S, A, M, $, josa, similar, NAME, esc, won, pct, cls, signed, uk, big, fp, money, md, span, kst, q, p, load, save, key as store0, go, movesOf, REAL, stat, worth, todayGain, dayOf, fx, times, moveNow, lastDays, buyers, ACCT, dayWord, STOCK, HANDS } from './core.js';
import { act, INAME, TYPES, GROUPS, undo, drawingCount, chartNow, chartBack, histLen, fewText, maName } from './chart.js';
import { isOn, arrange, myTabs, myOpen, myAdd, mySnap, lay, PRESETS, presetBlocks, MYMAX } from './layout.js';
import { ready as acctReady, openOrders, whyMoved, worthTrend, realized, dividends } from './account.js';
import * as H from './history.js';
import { kept } from './analysis.js';
import { briefAsk } from './briefing.js';
import { watch } from './slide.js';
import { LOCAL, askServer, listen } from './voice.js';
import { TEAM } from './real.js';
import { BUSY, confirming, orderByAI, orderByReference } from './order.js';

const N = $('#notch'), KEY = TEAM ? store0('draft4-chats') : 'draft4-chats', wave = '<i class="wv" aria-hidden="true"><b></b><b></b><b></b><b></b></i>', ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
N.innerHTML = `<div class="nbar">${wave}<button class="ntx" data-n="open">AI에게 말하기</button><button class="nundo" data-act="aiundo" hidden>되돌리기</button><button class="nend" data-n="micEnd" hidden>끝내기</button><span class="nact"><button data-n="close" aria-label="AI 접기">접기</button></span></div><aside class="nside" aria-label="지난 대화"><button class="nnew" data-n="new">새 대화</button><label class="nfind"><input data-n="find" placeholder="지난 대화에서 찾기" aria-label="지난 대화에서 찾기" autocomplete="off"></label><div class="nlist"></div><small class="nuse" title="오늘 AI를 쓴 횟수예요. 한도는 예시예요"></small></aside><div class="nmsg" role="status"><button data-n="open"><b></b><small></small></button><span></span></div><div class="nbody"></div><div class="nfoot"><div class="nqs"></div><form><input id="q" autocomplete="off" aria-label="AI에게 말하기" placeholder="차트나 화면에 대해 물어보세요"><button type="button" class="mic" data-n="mic" aria-label="음성으로 말하기">${ic('M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3')}</button><button class="send">보내기</button></form></div>`;
const X = { tx: $('.ntx', N), msg: $('.nmsg', N), body: $('.nbody', N), qs: $('.nqs', N), form: $('form', N), inp: $('#q', N), list: $('.nlist', N), use: $('.nuse', N), find: $('[data-n=find]', N) };
watch(X.qs);

/* 지난 대화. 처음에는 어떤 모습인지 보이게 예시를 넣어 둠 */
const ago = (d, h, m) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, m, 0, 0); return +t };
const DEMO = [
  { id: 'd1', at: ago(1, 14, 12), sym: '005930', demo: 1, msgs: [{ me: 1, t: '가장 많이 오른 때는?' }, { t: '2분기 실적 발표 무렵이에요. 나흘 동안 6% 넘게 올랐어요.' }, { me: 1, t: '그때 누가 샀어?' }, { t: '외국인이 가장 많이 샀어요. 기관도 함께 샀고, 개인은 팔았어요.' }] },
  { id: 'd2', at: ago(1, 9, 41), sym: '000660', demo: 1, msgs: [{ me: 1, t: '하이닉스 이평선 20, 60으로 바꿔줘' }, { t: '이동평균선을 20일, 60일로 바꿨어요.' }] },
  { id: 'd3', at: ago(3, 10, 5), sym: '035420', demo: 1, msgs: [{ me: 1, t: '네이버 재무 보여줘' }, { t: '종목 정보의 재무를 열었어요. 연간과 분기를 바꿔 볼 수 있어요.' }] },
];
let chats = load(KEY, null) ?? (REAL ? [] : DEMO), cur = null, st = '', T = 0, find = '', unread = false, stay = false, seen = false;
const store = () => save(KEY, chats.slice(0, 80)), talk = () => { if (!cur) { cur = { id: 'c' + Date.now().toString(36), at: Date.now(), sym: S.sym, msgs: [] }; chats.unshift(cur) } return cur };
const when = t => { const a = new Date(t), b = new Date(), d = Math.round((new Date(b).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return [d === 0 ? '오늘' : d === 1 ? '어제' : `${a.getMonth() + 1}월 ${a.getDate()}일`, `${String(a.getHours()).padStart(2, '0')}:${String(a.getMinutes()).padStart(2, '0')}`] };

const bubble = (m, last) => m.me ? `<div class="b me">${esc(m.t)}</div>` : `<div class="b"><p>${esc(m.t).replaceAll('\n', '<br>')}</p>${m.kv ? `<dl${m.kv.some(r => String(r[1]).length > 24) ? ' class="tx"' : ''}>${m.kv.map(r => `<dt>${esc(r[0])}</dt><dd class="${r[2] ?? ''}">${esc(r[1])}</dd>`).join('')}</dl>` : ''}${m.why ? `<ul class="mv">${m.why.map(([name, value, c, facts, guess, miss]) => `<li><b>${esc(name)}</b> <span class="${c}">${esc(value)}</span>${facts ? `<small><em>확인</em>${esc(facts)}</small>` : ''}${guess ? `<small><em>추정</em>${esc(guess)}</small>` : ''}${miss ? `<small>${esc(miss)}</small>` : ''}</li>`).join('')}</ul>` : ''}${m.note ? `<small>${esc(m.note)}</small>` : ''}${m.acts && last ? `<div class="acts">${m.acts.map(a => `<button data-act="${a[0]}" data-v="${esc(a[1] ?? '')}">${esc(a[2])}</button>`).join('')}</div>` : ''}</div>`;
function pastList() {
  const w = find.trim(), L = chats.filter(c => c.msgs.length && (!w || c.msgs.some(m => m.t.includes(w)) || sym(c.sym).name.includes(w))); let day = '';
  return `<ul class="past">${L.map(c => { const [d, t] = when(c.at), h = d === day ? '' : `<li class="day">${day = d}</li>`, a = c.msgs.find(m => m.me); return `${h}<li><button data-n="load" data-v="${c.id}" aria-current="${c === cur}"><b>${esc(a?.t ?? c.msgs[0].t)}</b><span>${sym(c.sym).name}, ${t}${c.demo ? ', 예시' : ''}</span></button><button class="x" data-n="del" data-v="${c.id}" aria-label="이 대화 지우기">${ic('M6 6l12 12M18 6L6 18')}</button></li>` }).join('') || `<li class="none">${w ? '찾는 대화가 없어요' : '아직 대화가 없어요'}</li>`}</ul>`;
}
/* 왼쪽 칸: 목록과 오늘 쓴 횟수. 적는 칸은 그대로 두어야 글자를 적는 중에도 다시 그릴 수 있음 */
function side() { const y = X.list.scrollTop; X.list.innerHTML = pastList(); X.list.scrollTop = y; X.use.textContent = `오늘 ${used()} / ${LIMIT}번` }
function draw() {
  const L = cur?.msgs ?? []; X.body.innerHTML = `<div class="talk">${cur && cur.sym !== S.sym ? `<p class="from">${josa(sym(cur.sym).name, '을')} 보며 나눈 대화예요</p>` : ''}${L.length ? L.map((m, i) => bubble(m, i === L.length - 1)).join('') : `<div class="b"><p>${sym(S.sym).name}에 대해 물어보거나, 화면을 바꿔 달라고 해 보세요.</p><small>주문은 제가 넣을 수 없어요.</small></div>`}</div>`; X.body.scrollTop = X.body.scrollHeight;
  side();
}
const ASK = { home: ['급등주 보여줘', '거래대금 많은 순위', '가장 많이 오른 때는?', '오늘 시장 어때?', '3% 넘게 빠지면 알려줘', '잔고 보여줘', '반도체 공시만 보여줘', '내 계좌 오늘 어때?'], briefing: ['오늘 시장 어때?', '코스피 수급 알려줘', '이번 주 일정 보여줘', '반도체 공시만 보여줘'], kis: ['내 종목 중 5일 동안 외국인이 판 것', '3% 넘게 빠지면 알려줘', '잔고 보여줘', '평단 7만원까지 낮추려면 몇 주야?', '내 계좌 오늘 어때?'], // KIS API를 연결해야 답할 수 있는 것
  base: ['가장 많이 오른 때는?', '일봉으로 바꾸고 20일선 넣어줘', '3% 넘게 빠지면 알려줘', '잔고 보여줘', 'RSI 보여줘', '외국인 수급 어때?', '급락 점검 열어줘', '내 종목 중 5일 동안 외국인이 판 것', '지지선이랑 저항선 그려줘', '재무 보여줘', '볼린저밴드랑 MACD 보여줘', '주봉으로 바꿔줘', '증권사 의견 어때?', '공매도 잔고 어때?', '하이킨아시로 바꿔줘', '20일 이격도 수식 만들어줘', '과거 비슷한 때는 어땠어?', '젠슨 황 근황 알려줘', '평단 7만원까지 낮추려면 몇 주야?', 'SK하이닉스랑 비교해줘', '내 계좌 오늘 어때?'], account: ['오늘 왜 빠졌어?', '어제는 왜 움직였어?', '예수금 얼마 있어?', '실현손익 보여줘', '받을 배당 있어?', '매매 내역 보여줘', '총자산 추이 알려줘', '비중 보여줘', '내 손익 어때?', '밝은 화면으로 바꿔줘'], analysis: ['이번 달 얼마 벌었어?', '가장 많이 번 종목은?', '내 투자 성향 알려줘', '반도체 20% 빠지면?', '내 포트폴리오 점검해줘', '지난주 수익률은?', '코스피 10% 내리면?', '환율 5% 떨어지면?', '산 이유가 아직 맞아?', '밝은 화면으로 바꿔줘'], my: ['차트랑 호가, 수급 탭 만들어 줘', '장 시작 전 탭 만들어 줘', '급락 점검 열어줘', '뉴스 블록 추가해줘', '호가 블록 빼줘', '일봉으로 바꾸고 20일선 넣어줘', '외국인 수급 어때?', '밝은 화면으로 바꿔줘'] };
/* 마이크가 켜져 있으면 노치에는 들은 말을 보임 */
let V = null; // { stop, text, turn } 켜 둔 마이크
const title = () => { X.tx.textContent = V ? V.text : st === 'open' ? `AI 대화, ${sym(S.sym).name}` : unread ? '새 답 보기' : 'AI에게 말하기' };
function set(s) {
  clearTimeout(T); if (st === s) return; if (st === 'msg' && s === '' && stay) unread = true; stay = false; st = s; N.dataset.s = s; if (s === '' || s === 'msg') X.inp.blur(); const open = s === 'open'; if (s) unread = false; N.classList.toggle('new', unread); title();
  if (s === 'peek' || open) { X.qs.innerHTML = (ASK[S.tab === 'account' && S.acct !== 'bal' ? 'analysis' : S.tab] ?? ASK.base).filter(t => S.linked || !ASK.kis.includes(t)).slice(0, open ? 18 : 4).map(t => `<button data-n="ask" data-v="${t}">${t}</button>`).join(''); X.qs.scrollLeft = 0; if (open) draw() }
}
const later = (ms, f) => { clearTimeout(T); T = setTimeout(f, ms) };
/* 처음 온 사람에게 AI 창이 어디인지와 추천 명령을 한 번 보여 줌. 바깥을 누르거나 Esc면 닫힘 */
addEventListener('jay-welcomed', () => { if (!st) set('peek') });
/* 마우스를 올리면 바로 펼치고 내리면 바로 닫음. 눌러서 크게 펼친 것, 적던 글이 있는 것, 골라야 하는 답이 떠 있는 것, 누른 채 끌고 나간 것은 그대로 둠.
   80ms는 펼쳐지는 도중에 가장자리를 스쳐도 깜빡이지 않게 하는 틈 */
const typing = () => X.inp.value || (document.activeElement?.matches('#notch input') && document.activeElement.value);
let peeked = -1e9;
N.addEventListener('mouseenter', () => { clearTimeout(T); if (!st) { peeked = performance.now(); set('peek') } });
/* 답 띠는 펼친 칸보다 작아서, 가만히 있던 마우스가 밖에 놓이기도 함. 마우스가 띠 위에서 움직인 적이 있어야 벗어날 때 닫음 */
N.addEventListener('mousemove', () => { if (st === 'msg') seen = true });
N.addEventListener('mouseleave', e => { if (!st || st === 'open' || e.buttons || (st === 'msg' && (stay || !seen))) return; later(80, () => { if (!typing() && !(st === 'peek' && document.activeElement === X.inp)) set('') }) });
N.addEventListener('click', e => {
  if (st === 'peek' && performance.now() - peeked < 320) { e.preventDefault(); set('open'); draw(); X.inp.focus(); return } /* 펼쳐지는 0.3초 사이의 누름은 아래 칸이 마우스 밑을 지나가는 중이라, 접힌 노치를 누른 것으로 봄 */
  const b = e.target.closest('[data-n]'); if (!b) return; const v = b.dataset.v;
  switch (b.dataset.n) {
    case 'open': set('open'); draw(); X.inp.focus(); break;
    case 'new': cur = null; X.tx.textContent = `AI 대화, ${sym(S.sym).name}`; draw(); X.inp.focus(); break;
    case 'close': set(''); break; case 'ask': run(v); break; case 'mic': mic(); break; case 'micEnd': V?.stop(); break;
    case 'load': cur = chats.find(c => c.id === v) ?? null; X.tx.textContent = `AI 대화, ${sym(cur?.sym ?? S.sym).name}`; draw(); break;
    case 'del': chats = chats.filter(c => c.id !== v); if (cur?.id === v) cur = null; store(); draw();
  }
});
N.addEventListener('input', e => { if (e.target.dataset.n === 'find') { find = e.target.value; X.list.innerHTML = pastList() } });
X.form.addEventListener('submit', e => { e.preventDefault(); const v = X.inp.value.trim(); X.inp.value = ''; if (v) run(v) });
document.addEventListener('pointerdown', e => { if (st && !N.contains(e.target)) set('') });
export const aiKey = e => { if (e.key === 'Escape' && st) { set(''); return true } if (e.key === 'Escape' && V) { V.stop(); return true } if (e.key === '/' && !e.ctrlKey && !e.target.closest('input,textarea,select')) { e.preventDefault(); if (st !== 'open') set('peek'); X.inp.focus(); return true } return false };

/* 다른 화면으로 넘어갈 때 작은 칸과 띠는 접음. 크게 펼친 것은 밖을 누를 때까지 그대로 둠 */
export const hush = () => { if (st && st !== 'open') set('') };

/* 시연: 말한 것처럼 보여 줌. 듣는 모습 → 글자가 한 자씩 → 진짜로 실행. 말이 없으면 word만 잠깐 띄움 */
let ears = [], epoch = 0, keptTalk = null;
/* 로그인 화면의 미리 보기로 쓰는 동안에는 빈 대화에서 시작하고, 끝나면 쓰던 대화로 되돌림 */
export function stageTalk(on) {
  epoch++; V?.stop(); ears.forEach(clearTimeout); ears = []; N.classList.remove('hear', 'busy'); set(''); title();
  if (on) { keptTalk ??= [chats, cur]; chats = []; cur = null } else if (keptTalk) { [chats, cur] = keptTalk; keptTalk = null }
  DONE.length = UNDONE.length = 0; pend = null; lastQ = ''; undoBar();
}
export function hear(t = '', word = '듣고 있어요') {
  if (V) return; // 진짜 마이크가 켜져 있으면 흉내는 쉬게 함
  ears.forEach(clearTimeout); ears = []; hush(); const at = (ms, f) => ears.push(setTimeout(f, ms));
  N.classList.add('hear'); X.tx.textContent = word;
  let ms = 700; [...t].forEach((_, i) => at(ms += 55, () => { X.tx.textContent = t.slice(0, i + 1) }));
  at(ms + (t ? 450 : 2600), () => { N.classList.remove('hear'); if (!st) X.tx.textContent = 'AI에게 말하기'; else if (st === 'open') X.tx.textContent = `AI 대화, ${sym(S.sym).name}`; if (t) run(t, true) });
}

/* ───────── 진짜 마이크 ─────────
   들은 말은 노치에 바로 보임. 주문하는 말은 AI 서버가 읽은 조건으로 확인 단계까지만 열고, 나머지는 글로 적었을 때와 똑같이 함 */
function mic() {
  if (V) return V.stop(); if (!LOCAL) return say({ t: '음성은 AI 서버를 연결한 뒤에 켤 수 있어요. 지금은 글로 적어 주세요.' });
  const v = V = { stop: () => {}, text: '마이크를 켜는 중이에요', turn: 0 }, put = t => { if (V === v) { v.text = t; title() } }; ears.forEach(clearTimeout); N.classList.add('hear'); $('.nend', N).hidden = false; set(''); title();
  v.stop = listen({
    ready: () => put('듣고 있어요'), heard: put, start: () => { v.turn++; N.classList.add('busy') }, drop: () => { v.turn++; N.classList.remove('busy') },
    async command(m, text) {
      const my = v.turn, live = () => V === v && my === v.turn, order = ['open_order_review', 'request_limit_reference'].includes(m.action?.type), bare = TEAM && !order && plainOrder(text); put(text);
      try {
        const ask = m.status !== 'success' && ORDER.test(text); // 주문하려는 말인데 빠진 것이 있어서 되묻는 답
        if (confirming() && !ask && !order && !bare) { talk().msgs.push({ me: 1, t: text, at: Date.now() }); say({ t: BUSY, own: 1, stay: 1 }); return BUSY.replace('\n', ' ') } // 확인하던 주문을 두고 화면을 바꾸지 않음
        if (bare) { talk().msgs.push({ me: 1, t: text, at: Date.now() }); const r = await noPrice(bare, text, live); if (!r) return null; say(r); return r.t.replaceAll('\n', ' ') }
        if (!order && !ask) { const r = await run(text); return live() ? (r.fail && m.answer && m.status !== 'success' ? m.answer : r.t).replaceAll('\n', ' ') : null }
        talk().msgs.push({ me: 1, t: text, at: Date.now() }); const r = order ? await openOrder(m, text, live) : { t: m.answer, stay: 1 }; if (!r) return null; say(r); return r.t.replaceAll('\n', ' ');
      } finally { if (live()) { N.classList.remove('busy'); put('듣고 있어요') } }
    },
    end(why) { if (V !== v) return; V = null; N.classList.remove('hear', 'busy'); $('.nend', N).hidden = true; title(); if (why) say({ t: why, fail: 1 }) },
  }).stop;
}
const notFound = w => ({ t: `${josa(w, '을')} 찾지 못했어요.\n종목 이름이나 여섯 자리 코드로 다시 말해 주세요.`, own: 1, fail: 1, stay: 1 });
/* AI 서버가 읽은 주문 조건으로 확인 단계를 엶. 그사이 새로 말했으면(live가 거짓) 아무것도 하지 않음 */
/* 가격 없이 말한 가장 단순한 주문: "(종목) 1주 사 줘". 문장 전체가 이 모양일 때만 읽고, 부정하거나 다른 말이 섞이면 읽지 않음 */
const COUNT = { 한: 1, 하나: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
function plainOrder(t) {
  const m = /^\s*(.*?)\s*(\d{1,5}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*주(?:를|만)?\s*(사|매수|매입|팔|매도)\s*(?:아|해)?\s*(?:줘|주세요|줄래|줄래요)\s*[.!?]?\s*$/.exec(t); if (!m) return null;
  const name = m[1].replace(/\s*(을|를|은|는|이|가)$/, '').trim(), L = findSyms(name), lost = missedSym(name), side = /사|매수|매입/.test(m[3]) ? 'buy' : 'sell', qty = +m[2] || COUNT[m[2]];
  if (name && (lost || L.length !== 1)) return { lost: lost || name }; return { code: L[0] ?? null, side, qty, venue: null };
}
/* 종목을 말하지 않았으면 보고 있는 차트의 종목. 차트가 없으면 되물음 */
async function noPrice(z, text, live) {
  if (z.lost) return notFound(z.lost); if (!S.linked) return { ...needKis(), own: 1 }; const code = z.code ?? (S.tab === 'stock' && !S.pair ? S.sym : null); if (!code) return { t: '어느 종목인지 함께 말해 주세요.', own: 1, stay: 1 };
  const no = await orderByReference({ ...z, code }, text, live), w = `${sym(code).name} ${won(z.qty)}주 ${z.side === 'buy' ? '매수' : '매도'}`;
  return no === null ? null : no ? { t: no, own: 1, stay: 1 } : { t: `${josa(w, '을')} 지금 호가로 채웠어요.\n가격과 금액을 확인한 뒤 직접 눌러 주세요.`, note: '주문은 아직 나가지 않았어요.', own: 1 };
}
async function openOrder(m, text, live = () => true) {
  if (m.action?.type === 'request_limit_reference') { // AI와 약속한 이벤트(backend docs/voice-limit-reference.md)
    const p = m.action.params ?? {}; if (!TEAM || m.status !== 'success' || !/^(BUY|SELL)$/.test(p.side) || !(Number.isSafeInteger(p.quantity) && p.quantity > 0) || (p.venue != null && !/^(KRX|NXT)$/.test(p.venue))) return { t: '주문 조건을 읽지 못해 주문을 열지 않았어요.', own: 1, fail: 1 };
    if (p.symbol_source === 'EXPLICIT' ? sym(p.symbol).code !== p.symbol || sym(p.symbol).lost : p.symbol_source !== 'CURRENT_CHART') return { t: '종목을 확인하지 못했어요. 종목 이름을 다시 말해 주세요.', own: 1, fail: 1, stay: 1 };
    return noPrice({ code: p.symbol_source === 'EXPLICIT' ? p.symbol : null, side: p.side === 'BUY' ? 'buy' : 'sell', qty: p.quantity, venue: p.venue ?? null }, text, live);
  }
  const p = m.action?.params ?? {}, ok = m.status === 'success' && /^(BUY|SELL)$/.test(p.side) && Number.isSafeInteger(p.quantity) && p.quantity > 0; if (!ok) return { t: '주문 조건을 읽지 못해 주문을 열지 않았어요.', own: 1, fail: 1 };
  if (p.order_type !== 'LIMIT' || !(Number.isSafeInteger(p.limit_price) && p.limit_price > 1)) return { t: '말로 하는 주문은 지정가만 돼요. 한 주에 얼마인지 함께 말해 주세요.', own: 1, stay: 1 };
  /* 말한 종목과 AI가 읽은 종목이 다르면 열지 않음. 종목을 말하지 않았으면("한 주 사 줘") AI가 앞 대화에서 고른 것을 씀 */
  const said = findSyms(text), lost = missedSym(text); if (lost && !said.includes(p.symbol)) return notFound(lost);
  if (said.length && !said.includes(p.symbol)) return { t: `말한 종목은 ${sym(said[0]).name}인데 AI가 ${josa(sym(p.symbol).code === p.symbol ? sym(p.symbol).name : p.symbol, '으로')} 읽어서 주문을 열지 않았어요.\n종목 이름을 또박또박 다시 말해 주세요.`, own: 1, fail: 1, stay: 1 };
  if (!S.linked) return { ...needKis(), own: 1 }; const no = await orderByAI({ code: p.symbol, side: p.side === 'BUY' ? 'buy' : 'sell', qty: p.quantity, price: p.limit_price }, text, live);
  return no === null ? null : no ? { t: no, own: 1, fail: 1, stay: 1 } : { t: m.answer, note: '주문은 아직 나가지 않았어요. 주문 블록에서 직접 눌러 주세요.', own: 1 };
}

/* 답을 보여 줌: 펼쳐져 있으면 대화에, 접혀 있으면 작은 띠로 */
export function say(m) {
  const c = talk(); c.msgs.push({ at: Date.now(), ...m }); c.at = Date.now(); store();
  if (st === 'open') { draw(); return }
  if (st === 'peek' && X.inp.value.trim()) { unread = true; N.classList.add('new'); return } // 적는 중이면 방해하지 않고 표시만
  const L = m.t.split('\n'); $('b', X.msg).textContent = L[0]; $('small', X.msg).textContent = L[1] ?? (m.kv ? m.kv.slice(0, 3).map(r => r[0] + ' ' + r[1]).join(', ') : m.note ?? '누르면 대화 전체를 볼 수 있어요'); $('span', X.msg).innerHTML = (m.acts ?? []).slice(0, m.stay && m.acts?.map(a => a[2]).join('').length < 24 ? 4 : 2).map(a => `<button data-act="${a[0]}" data-v="${esc(a[1] ?? '')}">${esc(a[2])}</button>`).join('') || '<button data-n="open">자세히</button>';
  seen = stay = false; st = ''; set('msg'); undoBar(); stay = !!m.stay; const end = () => { if (N.matches(':hover')) return later(900, end); set('') }; if (!stay) later(6500, end);
}
export const touch = (...ks) => { if (S.pair) { S.pair = null; go.follow(); go.bars() } /* 두 종목 보기에서는 블록이 가려짐 */ if (S.tab !== 'stock' && S.tab !== 'my') go.tab('stock'); /* 블록이 바뀐 것이 보이게 */ for (const k of ks) glow($(`.block[data-b=${k}]`)) };
const glow = n => { if (!n) return; n.classList.add('touched'); clearTimeout(n.tt); n.tt = setTimeout(() => n.classList.remove('touched'), 2400) };

/* ───────── 되돌리기 ─────────
   AI가 바꾼 것은 바로 적용하고, 단추 하나로 되돌림. 말하기 전과 뒤의 모습을 견줘서 AI가 바꾼 것만 되돌림.
   주문 블록은 AI가 바꿀 수 없어서 여기에도 넣지 않음 */
const shot = () => ({ ...chartNow(), sym: S.sym, tab: S.tab, dark: S.mode, won: S.won, on: JSON.stringify([...S.on].filter(k => k !== 'order').sort()), my: mySnap(), flow: S.flow, info: S.info });
const SOFT = new Set(['flow', 'info']); // 이것만 바뀌었으면 되돌리기 단추를 보이지 않음 (자료를 보여 준 것뿐이라서)
const DONE = [], UNDONE = []; let mid = null; // AI가 바꾼 것을 차례로 쌓아 둠. "되돌려줘"를 또 말하면 그 앞의 것도 되돌림
const some = (o, K) => Object.fromEntries(K.map(k => [k, o[k]]));
function remember(a, b, h0) { const K = Object.keys(a).filter(k => k in b && a[k] !== b[k]); if (!K.some(k => !SOFT.has(k))) return false; DONE.push({ at: Date.now(), before: some(a, K), after: some(b, K), hist: [h0, histLen()] }); if (DONE.length > 30) DONE.shift(); UNDONE.length = 0; return true }
export async function takeBack(redo, quiet) {
  const h = (redo ? UNDONE : DONE).pop(); if (!h) { if (!quiet) say({ t: '되돌릴 것이 없어요.' }); return false } const P = redo ? h.after : h.before, C = Object.entries(P).filter(([k]) => /^(look|draw)\.|^formulas$/.test(k));
  if ('sym' in P) await go.sym(P.sym); if (C.length) redo ? chartBack(Object.fromEntries(C)) : chartBack(Object.fromEntries(C), ...h.hist); if ('flow' in P) S.flow = P.flow; if ('info' in P) S.info = P.info;
  if ('on' in P || 'my' in P) { const Q = redo ? h.before : h.after; arrange(P.on && JSON.parse(P.on), P.my && JSON.parse(P.my), Q.my && JSON.parse(Q.my)) } if ('tab' in P) go.tab(P.tab); if ('dark' in P) go.theme(P.dark); if ('won' in P) go.cur(P.won ? '원' : '달러'); go.redraw('flow', 'info');
  if (redo) DONE.push({ ...h, at: Date.now(), hist: [histLen() - 1, histLen()] }); else UNDONE.push(h); if (!quiet) talkSoon(BACK(redo)); else undoBar(); return true;
}
const BACK = redo => redo ? { t: '다시 바꿨어요.', own: 1, acts: [['aiundo', '', '되돌리기']] } : { t: '바꾸기 전으로 되돌렸어요.', own: 1, acts: [['airedo', '', '다시 바꾸기']] };
/* 노치가 접혀 있어도 2분 동안은 되돌리기 단추가 보임 */
function undoBar() { const z = DONE[DONE.length - 1], on = !!z && Date.now() - z.at < 12e4; $('.nundo', N).hidden = !on }
setInterval(undoBar, 5000);

/* ───────── 알아듣기 ───────── */
const IND = [['ichimoku', /일목|구름대/], ['bb', /볼린저|볼밴/], ['macd', /macd|맥디/i], ['rsi', /rsi|알에스아이/i], ['stoch', /스토캐스틱|스토/], ['vol', /거래량(?!\s*(비율|순위|많|상위))/], ['vp', /매물대/], ['obv', /obv/i], ['env', /엔벨로프/], ['sar', /sar|파라볼릭/i], ['adx', /adx|dmi/i], ['cci', /cci/i], ['atr', /atr/i]];
const NONE = /vwap|브이왑|켈트너|keltner|돈치안|donchian|슈퍼 ?트렌드|super ?trend|윌리엄스|williams|\bmfi\b|\btrix\b|트릭스|피벗|pivot|투자 ?심리|심리도|\bvr\b|모멘텀|\broc\b|채널|렌코|renko|삼선 ?전환|카기|p&f|이격 ?과리|엘리어트|파동|프랙탈|갭 ?표시/i;
const FRAMES = [[/(\d+)\s*분(?!기|석|할)/, m => m[1] + 'm'], [/(\d+)\s*시간/, m => m[1] + 'h'], [/일봉|날봉/, () => 'day'], [/주봉/, () => 'week'], [/월봉/, () => 'month'], [/년봉|연봉/, () => 'year']];
const FNAME = { day: '일봉', week: '주봉', month: '월봉', year: '년봉' }, fn = f => FNAME[f] ?? f.replace('m', '분봉').replace('h', '시간봉');
const WORDS = [[/per/i, 'PER은 주가가 한 주가 번 이익의 몇 배인지예요. 이익이 회계 처리로 부풀려지면 낮아 보일 수 있어요.'], [/pbr/i, 'PBR은 주가가 한 주가 가진 순자산의 몇 배인지예요.'], [/rsi/i, 'RSI는 최근 오른 폭과 내린 폭을 견줘 0에서 100으로 나타내요. 70 위면 많이 올랐고 30 아래면 많이 내렸다는 뜻이지, 사고팔 신호는 아니에요.'], [/macd/i, 'MACD는 짧은 평균과 긴 평균의 차이예요. 흐름의 방향과 세기를 볼 때 써요.'], [/볼린저/, '볼린저밴드는 20일 평균에서 보통 벗어나는 폭을 위아래로 그린 띠예요.'], [/공매도/, '공매도는 주식을 빌려서 먼저 판 뒤, 나중에 사서 갚는 거래예요.'], [/호가/, '호가는 사고팔려고 걸어 둔 가격이에요. 가격대마다 움직이는 한 단계가 정해져 있어요.'], [/체결강도/, '체결강도는 산 주문이 판 주문의 몇 %인지예요. 100보다 크면 산 쪽이 많았다는 뜻이에요.'], [/vi|변동성 ?완화/i, 'VI(변동성완화장치)는 가격이 갑자기 크게 움직일 때 2분쯤 거래를 모았다가 한꺼번에 체결하는 장치예요. 그동안은 시장가로 주문할 수 없어요.'], [/상한가|하한가/, '하루에 움직일 수 있는 가장 높은 가격과 가장 낮은 가격이에요. 어제 종가에서 위아래로 30%까지예요.'], [/fok/i, 'FOK는 한 번에 전부 체결되지 않으면 주문을 취소하는 조건이에요.'], [/ioc/i, 'IOC는 바로 체결되는 만큼만 체결하고 나머지는 취소하는 조건이에요.']];
const BLK = [['book', /호가/], ['trades', /체결(?!강도)/], ['watch', /관심/], ['cmp', /업종.*비교|업종 ?블록|비교 ?블록/], ['acct', /계좌 줄|계좌 블록/], ['why', /이유 블록|왜 블록/], ['flow', /투자자 블록|수급 블록/], ['info', /정보 블록/]];
/* 내 탭에 넣고 빼는 말. 앞의 것부터 가져가고, 가져간 글자는 지워서 겹쳐 잡지 않음 */
const WANT = [['brFlow', /(시장|코스피|코스닥)의? ?(수급|순매수)|투자자별 ?순매수|순매수/], ['brIdx', /시장 ?지표|(시장 ?)?지수/], ['brSum', /(장 ?)?마감 ?(요약|정리)|시장 ?요약/], ['brIssue', /이슈/], ['brNews', /뉴스|기사|공시/], ['brCal', /(주요 ?)?일정|캘린더|달력/],
  ['acSum', /(자산|계좌) ?요약|총 ?자산|내 ?자산/], ['acRsv', /예약( ?주문)?/], ['acOrd', /(주문|매매|거래) ?내역/], ['order', /주문( ?(창|블록))?/], ['acHold', /보유( ?(종목|주식|현황))?|잔고/],
  ['anCurve', /(누적 ?)?수익률( ?(곡선|그래프|차트))?/], ['anFirst', /먼저 ?볼( ?(것|거))?|점검 ?(할 ?(것|거)|목록|블록)/], ['anMix', /(자산 ?)?구성|비중/], ['info', /(종목 ?)?정보|재무|증권사/], ['anSum', /성과( ?요약)?|리포트/],
  ['chart', /차트/], ['book', /호가/], ['trades', /체결(?!강도)( ?내역)?/], ['watch', /관심( ?종목)?/], ['why', /이유|왜( ?움직\S*)?/], ['flow', /수급|투자자|누가 ?샀\S*/], ['cmp', /업종 ?비교|비교/], ['acct', /계좌 ?(줄|블록)/]];
const wanted = t => { let s = t; const K = []; for (const [k, r] of WANT) { const m = s.match(r); if (!m) continue; K.push([m.index, k]); s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length) } return K.sort((a, b) => a[0] - b[0]).map(x => x[1]) };
const names = K => K.map(k => NAME[k]).join(', ');
/* 내 탭을 열고 보여 줌 */
const toMy = () => { if (S.tab === 'my') go.apply(); else go.tab('my') };
const openTab = name => { const z = myTabs().find(x => x.name === name); if (z && !z.on) myOpen(z.id); return !!z };
/* 말 한마디로 탭 만들기. 블록을 말하면 그것만 정해진 배치에 담고, 아니면 처음 모습 가운데에서 고름 */
function newTab(t) {
  need(); const all = wanted(t), K = all.filter(k => !HANDS.has(k));
  const P = K.length > 1 ? null : /장 ?(시작|열기) ?전|아침|개장 ?전/.test(t) ? 'open' : /브리핑/.test(t) ? 'brief' : /내 ?계좌/.test(t) ? 'account' : /(내|계좌) ?분석/.test(t) ? 'analysis' : /주식 ?현황|종목 ?상세/.test(t) ? 'stock' : null;
  if (!P && !all.length && !/빈 ?탭|새 ?탭/.test(t)) return { t: '어떤 블록을 담을까요?\n"차트랑 호가, 수급 탭 만들어 줘"처럼 말해 주세요.', stay: 1 };
  const my = P ? presetBlocks(P, true) : lay(K), said = t.match(/["'“‘]([^"'”’]{1,14})["'”’]/)?.[1], name = said ?? (P ? PRESETS[P].name : K.length ? K.slice(0, 2).map(k => NAME[k]).join('·') : '새 탭');
  if (myAdd(name, my) == null) return { t: `내 탭은 ${MYMAX}개까지 만들 수 있어요.\n안 쓰는 탭을 지우고 다시 말해 주세요.` };
  toMy(); const got = my.map(i => i[0]), out = K.filter(k => !got.includes(k)), hands = all.filter(k => HANDS.has(k));
  return { t: `'${myTabs().find(x => x.on).name}' 탭을 만들었어요.`, kv: got.length ? [['블록', names(got)]] : undefined, note: [hands.length ? `${josa(names(hands), '은')} 주문 단추가 있어서 제가 넣지 않아요. 블록 목록에서 직접 넣어 주세요.` : '', out.length ? `${josa(names(out), '은')} 자리가 모자라 넣지 못했어요.` : ''].filter(Boolean).join(' ') || undefined };
}
/* 블록 넣고 빼기. "블록"이나 "내 탭"을 말했을 때만 여기서 받고, 주식현황의 블록만 말한 것은 아래의 답으로 감 */
function blockAsk(t) {
  const off = /꺼|숨겨|닫아|빼|없애|지워|치워/.test(t); if (!off && !/추가|넣|켜|놓|붙|보이게/.test(t)) return null; if (!/블록/.test(t) && !/내 ?탭 ?(에|에서|의)/.test(t)) return null;
  const all = wanted(t), K = all.filter(k => !HANDS.has(k)); if (!all.length || all.length === 1 && all[0] === 'order') return null;
  if (!K.length) return no('주문 단추가 있는 블록은 제가 만지지 않아요.\n켜고 끄는 단추를 직접 눌러 주세요.');
  if (S.tab !== 'my' && !/내 ?탭/.test(t) && K.every(k => STOCK.includes(k))) return null;
  need(); if (S.tab !== 'my') go.tab('my');
  if (off) { const was = K.filter(isOn); was.forEach(k => go.toggle(k, false, true)); return { t: was.length ? `${names(was)} 블록을 뺐어요.` : `${names(K)} 블록은 이 탭에 없어요.` } }
  const had = K.filter(isOn), add = [], full = []; for (const k of K.filter(k => !isOn(k))) (go.toggle(k, true, true) ? add : full).push(k);
  if (!add.length && full.length) return no('자리가 없어서 넣지 못했어요. 다른 블록을 줄이거나 빼 주세요.');
  touch(...add, ...had); return { t: add.length ? `${names(add)} 블록을 넣었어요.` : `${names(had)} 블록은 여기 있어요.`, note: full.length ? `${josa(names(full), '은')} 자리가 없어서 넣지 못했어요.` : undefined };
}
const PEOPLE = [[/젠슨/, '젠슨 황', 'NVDA'], [/머스크|일론/, '일론 머스크', 'TSLA'], [/팀 ?쿡/, '팀 쿡', 'AAPL'], [/이재용/, '이재용 회장', '005930'], [/최태원/, '최태원 회장', '000660']];
/* 다른 화면에서 할 일. 그 화면으로 가는 단추를 보여 줌 */
/* 내 계좌의 분석 탭에 있는 것(기간 성과, 종목별 손익, 투자 성향, 점검, 가정한 상황)은 노치에서 바로 답하고 그 칸을 열 수 있게 함 */
const SECTOR = { 배터리: '2차전지', 은행: '금융' };
const see = (v, label) => [['ana', v, label]];
async function analysisAsk(t, L) {
  if (TEAM) return null; // 계좌 분석은 백엔드에 아직 없음
  const s = t.match(/(반도체|2차전지|배터리|인터넷|자동차|금융|은행|바이오|통신|방산|조선|원전|필수소비재|유틸리티|코스피|지수|시장|환율|달러).{0,8}?(\d+(?:\.\d+)?) ?(?:%|퍼센트|퍼|프로).{0,6}?(빠|내|떨|하락|오르|올|상승)/);
  if (s && /면/.test(t) && !L.length && !/사 ?줘|팔아|주문|매수|매도/.test(t) && (!/알려 ?줘|알림|지켜/.test(t) || /어떻게|얼마나|영향/.test(t))) {
    need(); await acctReady();
    const up = /오르|올|상승/.test(s[3]), pc = (up ? 1 : -1) * +s[2], kind = /환율|달러/.test(s[1]) ? 'fx' : /코스피|지수|시장/.test(s[1]) ? 'market' : 'sector', name = SECTOR[s[1]] ?? s[1];
    const r = H.stress(kind, name, pc), what = kind === 'fx' ? '환율' : kind === 'market' ? '코스피' : `${name} 업종`;
    if (!r.rows.length) return { t: `${kind === 'fx' ? '달러로 가진 것' : `${name} 종목`}이 없어서, ${josa(what, '이')} 움직여도 바로 받는 영향은 없어요.` };
    return { t: `${josa(what, '이')} ${s[2]}% ${up ? '오르면' : '빠지면'} 내 자산은 약 ${won(Math.abs(r.v))}원(${pct(r.pct, 1)}) ${r.v >= 0 ? '늘어요' : '줄어요'}.`, kv: r.rows.map(([n, v]) => [n, signed(v) + '원', cls(v)]), note: kind === 'market' ? '추정이에요. 종목마다 코스피와 같이 움직이는 정도(베타)를 곱했어요.' : '추정이에요. 다른 것은 그대로라고 치고 계산했어요.', acts: see('port:sector', '포트폴리오 점검 보기') };
  }
  const when = t.match(/(이번|지난|저번) ?(주|달|분기|해)|올해|작년|지난해|전주|전월/)?.[0];
  if (when && !L.length && /수익|손익|벌|잃|성과|승률/.test(t)) {
    need(); await acctReady();
    const kind = /주/.test(when) ? 'week' : /달|월/.test(when) ? 'month' : /분기/.test(when) ? 'quarter' : 'year', back = /지난|저번|작년|전주|전월/.test(when) ? 1 : 0, z = H.around(kind, back);
    const word = { week: ['이번 주', '지난주'], month: ['이번 달', '지난달'], quarter: ['이번 분기', '지난 분기'], year: ['올해', '지난해'] }[kind][back];
    const x = z.days.length ? H.stats(z.start, z.last) : null;
    if (!x || !x.F.length && !x.confirmed) return { t: `${word}에는 확정한 손익이 없어요.`, acts: see('report', '성과 리포트 보기') };
    return { t: `${word} 확정 손익은 ${signed(x.confirmed)}원이에요.\n실현 수익률은 ${pct(x.rate)}예요.`, kv: [['실현손익', signed(x.realized) + '원', cls(x.realized)], ['배당·이자', won(x.div + x.interest) + '원'], ['수수료·세금', won(x.cost) + '원'], ['승률', x.win == null ? '판 것 없음' : `${x.win.toFixed(0)}% (${x.sells.length}번 중)`], ['체결', x.count + '건']], note: `${back ? '' : '오늘까지 계산했어요. '}시안의 예시 기록이에요.`, acts: see(`report::${kind}${back ? ':' + z.key : ''}`, '성과 리포트 보기') };
  }
  if (/(가장|제일) ?(많이 ?)?(번|벌|잃|손해|까먹)/.test(t) && !L.length) {
    need(); await acctReady();
    const D = H.cal(), x = H.stats(D[Math.max(0, D.length - 63)], D.at(-1)), by = H.byStock(x.F), lose = /잃|손해|까먹/.test(t), top = lose ? by.at(-1) : by[0];
    if (!top || (lose ? top.v >= 0 : top.v <= 0)) return { t: `최근 3개월에 ${lose ? '잃은' : '번'} 종목이 없어요.` };
    return { t: `최근 3개월에 가장 많이 ${lose ? '잃은' : '번'} 종목은 ${josa(top.name, '이에요')}.`, kv: (lose ? [...by].reverse() : by).slice(0, 4).map(r => [r.name, signed(r.v) + '원', cls(r.v)]), note: '판 것만, 수수료와 세금을 빼고 셌어요.', acts: see('report', '성과 리포트 보기') };
  }
  if (/투자 ?성향|(매매|투자) ?(습관|스타일|유형|패턴)|어떤 ?투자자|닮은 ?투자자/.test(t)) {
    need(); await acctReady(); const y = H.style();
    if (!y || !(kept('views') || kept('screens') || kept('surge'))) return { t: '행동 기록이 모자라 아직 성향을 알 수 없어요.', acts: see('log', '행동 로그 보기') };
    return { t: `투자 성향은 '${y.name}'에 가까워요.\n${y.line}`, kv: [['보유 기간(가운데 값)', `${y.hold.toFixed(0)}거래일`], ['뉴스를 보고 산 비율', `${y.news.toFixed(0)}%`], ['재무·공시를 본 비율', `${y.fin.toFixed(0)}%`], ['닮은 투자자', y.who]], note: '내 기록을 나눠 본 것이에요. 좋고 나쁨이나 매매 의견은 아니에요.', acts: see('log', '행동 로그 보기') };
  }
  if (/(구매|산|매수) ?이유/.test(t)) {
    need(); await acctReady(); const R = H.held().filter(r => A.now.memos[r.c]);
    if (L.length) { // 종목을 말하면 그 종목의 이유만 답함
      const c = L[0], name = sym(c).name; if (!R.some(r => r.c === c)) return { t: `${josa(name, '은')} 적어 둔 구매 이유가 없어요.`, acts: see('port:why', '이유 적기') };
      const [v, say2, ev] = H.check(c); return { t: `${josa(name, '을')} 산 이유의 판정은 '${v}'${josa(v, '이에요').slice(v.length)}.\n${say2}`, kv: ev.slice(0, 3).map(([kind, title]) => [kind, title]), note: 'AI 판정은 틀릴 수 있어요. 근거를 확인해 주세요.', acts: see('port:why', '근거 보기') };
    }
    return { t: R.length ? `적어 둔 이유 ${R.length}개를 뉴스·공시와 견줘 봤어요.` : '적어 둔 구매 이유가 없어요.', kv: R.map(r => [r.name, H.check(r.c)[0]]), note: 'AI 판정은 틀릴 수 있어요. 근거를 확인해 주세요.', acts: see('port:why', '근거 보기') };
  }
  if (/(포트폴리오|계좌|내 ?종목).{0,8}(점검|진단|분석)|분산 ?(효과|점검|잘)|상관 ?(계수|관계)|위험 ?기여|내 ?(베타|변동성|위험|기준)/.test(t)) {
    need(); await acctReady(); const R = H.held(); if (!R.length) return { t: '가진 종목이 없어서 점검할 것이 없어요.' };
    const all = H.total(), m = H.measure(R, A.now.usd * fx(), all), gone = R.filter(r => A.now.memos[r.c] && H.check(r.c)[0] === '사라짐');
    return { t: `${gone.length ? `${gone[0].name}의 구매 이유가 사라졌어요.\n` : ''}비중만 보면 ${m.nW.toFixed(1)}종목, 같이 움직이는 정도까지 보면 ${m.nC.toFixed(1)}종목이에요.`, kv: [['상위 3종목 비중', `${(R.slice(0, 3).reduce((a, r) => a + r.value, 0) / all * 100).toFixed(1)}%`], ['예상 연 변동성', `${m.vol.toFixed(1)}%`], ['베타', m.beta.toFixed(2)], ['하루 VaR 95%', won(m.var95) + '원']], note: '예시 값이에요. 매매 의견은 드리지 않아요.', acts: see('port', '포트폴리오 점검 보기') };
  }
  if (/누적 ?(수익|손익)|(수익률?|손익) ?달력|승률/.test(t)) { need(); return { t: '성과 리포트에서 볼 수 있어요.', acts: see('report', '성과 리포트 보기') } }
}
const price = t => { const s = t.replace(/,/g, ''); let m = s.match(/(\d+(?:\.\d+)?)\s*만\s*(\d+)?\s*(천)?/); if (m) return +m[1] * 1e4 + (m[2] ? +m[2] * (m[3] ? 1e3 : 1) : 0); m = s.match(/\$?(\d+(?:\.\d+)?)\s*(원|달러)/) ?? s.match(/(\d{3,}(?:\.\d+)?)/); return m ? +m[1] : null };

/* "어제", "3일 전", "12월 20일"처럼 말한 날. 없으면 null */
const dayAsked = t => {
  const today = paper.today(), back = n => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10), m = t.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/), n = t.match(/(\d+)\s*일\s*전/);
  if (m) { const y = +today.slice(0, 4), d = `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; return d > today ? `${y - 1}${d.slice(4)}` : d }
  return n ? back(+n[1]) : /그저께|그제/.test(t) ? back(2) : /어제/.test(t) ? back(1) : null;
};

/* "만팔천 원", "십팔만", "이십일선"처럼 말로 부른 숫자를 숫자로 바꿈 */
const DIG = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 }, UNIT = { 십: 10, 백: 100, 천: 1000 }, TEN = { 만: 1e4, 억: 1e8 };
function numOf(s) { let all = 0, sec = 0, cur = null; for (const c of s.replace(/[,\s]/g, '').match(/\d+(?:\.\d+)?|\D/g)) if (/\d/.test(c)) cur = +c; else if (c in DIG) cur = (cur ?? 0) * 10 + DIG[c]; else if (c in UNIT) { sec += (cur ?? 1) * UNIT[c]; cur = null } else { all += (sec + (cur ?? 0) || 1) * TEN[c]; sec = 0; cur = null } return all + sec + (cur ?? 0) }
const NUM = /((?:\d[\d,]*(?:\.\d+)?|[일이삼사오육륙칠팔구]?\s?[십백천만억])(?:\s?(?:\d[\d,]*(?:\.\d+)?|[영공일이삼사오육륙칠팔구십백천만억]))*)(\s*(?:원|달러|일 ?(?:이평)?선|일봉|분봉|퍼센트|프로(?!그램)|퍼(?!센)|%)|\s*(?=되면|이하|이상|넘|아래|밑으로|까지))/g;
export const tidy = t => t.replace(NUM, (m, n, u) => /[십백천만억]/.test(n) || /\s/.test(n.trim()) ? numOf(n) + u : m).replace(/(^|[^가-힣])([일이삼사오육칠팔구])\s*(퍼센트|프로(?!그램))/g, (_, a, n, u) => a + DIG[n] + u);

/* 한 문장에 두 가지를 시키면 차례로 나눔. "일봉으로 바꾸고 20일선 넣어줘" */
const STEM = { 바꾸: '바꿔줘', 켜: '켜줘', 끄: '꺼줘', 넣: '넣어줘', 빼: '빼줘', 지우: '지워줘', 없애: '없애줘', 열: '열어줘', 닫: '닫아줘', 띄우: '띄워줘', '보여 주': '보여줘', 보여주: '보여줘', 추가하: '추가해줘', 그리: '그려줘', 숨기: '숨겨줘', 만들: '만들어줘', '알려 주': '알려줘', 알려주: '알려줘', 돌리: '돌려줘', 비교하: '비교해줘', 표시하: '표시해줘', 변경하: '바꿔줘' };
const CUT = new RegExp(`(${Object.keys(STEM).sort((a, b) => b.length - a.length).join('|')})고\\s+(?!다|모두|전부|나머지)`, 'g');
export const steps = t => { const L = t.replace(/((?:해|꿔|켜|꺼|어|여|려|워|아|애|빼|춰) ?줘(?:요)?)[,.]?\s+(?:그리고|그 ?다음에?|그런 ?다음에?|또)?\s*(?=\S)/g, '$1\n').replace(CUT, (_, s) => STEM[s] + '\n').replace(/\s(?:그리고|그 ?다음에?|그런 ?다음에?|이어서)\s/g, '\n').split('\n').map(x => x.trim()).filter(Boolean); return L.length > 1 && L.length < 6 ? L : [t] };

/* "SK"처럼 여러 종목일 수 있는 이름. 후보를 보여 주고 고르게 함 */
const LATIN = { 엘지: 'LG', 에스케이: 'SK', 케이티: 'KT', 씨제이: 'CJ', 지에스: 'GS', 엘에스: 'LS' }, HOUSE = /^(현대|한화|롯데|포스코|두산|신한|하나|미래에셋|한국|대한|신세계|코오롱|동원|효성|한진|금호|태광|삼양|대상|동국|세아|풍산|유진|한솔|아모레|호텔|에코|엘지|에스케이|케이티|씨제이|지에스|엘에스)$/, NOTSYM = /^(rsi|macd|obv|cci|atr|adx|dmi|sar|per|pbr|roe|eps|vi|ai|ma|bb|etf|hbm|ioc|fok|vwap|mfi|trix|vr|roc|ok|hi)$/i;
const ASKING = '(?:은|는|이|가|을|를|도|의)?\\s*((?:보여|띄워|열어|차트|얼마|시세|가격|현재가|어때|재무|실적|뉴스|소식|수급|외국인|기관|공매도|알려|왜|주가|목표가|증권사|일봉|주봉|\\d)[\\s\\S]*)?[?.]?$';
function which(t) {
  const m = t.trim().match(new RegExp(`^([A-Za-z&]{2,5}|[가-힣]{2,4}?)${ASKING}`)); if (!m || NOTSYM.test(m[1]) || !/^[A-Za-z]/.test(m[1]) && !HOUSE.test(m[1])) return null; const w = LATIN[m[1]] ?? m[1], k = w.toLowerCase();
  const L = search(w).filter(s => s.region === 'KR' && s.sector !== 'ETF' && s.name.toLowerCase().replace(/\s/g, '').startsWith(k) && !/우[ABC]?$|스팩/.test(s.name)).slice(0, 5); return L.length ? { L, rest: t.slice(t.indexOf(m[1]) + m[1].length).replace(/^(은|는|이|가|을|를|도|의)(?=\s|$)/, '').trim() } : null;
}
let pend = null, lastQ = ''; // 되물은 것과, 마지막으로 알아들은 물음
export const choose = c => { const z = pend; pend = null; run(`${sym(c).name} ${z?.rest || '보여줘'}`) };

const show = k => { const was = isOn(k); if (!was && go.toggle(k, true, true) === false) return null; touch(k); return was };
/* AI를 쓴 횟수. 한도를 넘으면 AI만 쉬고 시세와 주문은 그대로 됨. 한도 숫자는 예시이고 팀에서 정하면 바꿈 */
const LIMIT = 200, day = () => kst().toISOString().slice(0, 10), used = () => { const v = load('draft4-ai-use', {}); return v.day === day() ? v.n : 0 };

const WISH = /사 ?줘|사줘|매수 ?해|매입 ?해|팔아|매도 ?해|주문 ?(넣|해)|\d+\s*주(?!봉).*(사|팔)/; // 주문해 달라는 말
const ORDER = /사 ?줘|사줘|매수|매입|매도|팔아|주문 ?(넣|해)|\d+\s*주(?!봉).*(사|팔)/;
export function run(t, free) { // free: 시연은 쓴 횟수에 넣지 않고, 진짜 AI에게 묻지도 않음. 답을 돌려줌
  return new Promise(ok => { const done = m => { say(m); ok(m) };
  talk().msgs.push({ me: 1, t, at: Date.now() }); if (st === 'open') draw(); const n = used(); if (!free && n >= LIMIT) return done({ t: `오늘 쓸 수 있는 ${LIMIT}번을 모두 썼어요.\n시세와 주문은 그대로 쓸 수 있고, AI는 내일 다시 쓸 수 있어요.` });
  if (!free) save('draft4-ai-use', { day: day(), n: n + 1 }); N.classList.add('busy'); const ep = epoch;
  setTimeout(async () => {
    if (ep !== epoch) return;
    const L = steps(tidy(t)), first = shot(), h0 = histLen(); let end = first, m = null; const said = [];
    for (let i = 0; i < L.length; i++) {
      const a = shot(); mid = null; try { m = !free && L.length === 1 && await orderTalk(t) || await answer(L[i]) } catch (e) { m = e === NEED ? needKis() : { t: '자료를 받지 못했어요. 잠시 뒤에 다시 물어봐 주세요.', note: e.message, fail: 1 } }
      const b = mid ?? shot(); end = { ...end, ...some(b, Object.keys(a).filter(k => k in b && a[k] !== b[k])) }; if (L.length > 1) said.push(i === L.length - 1 ? m.t : m.t.split('\n')[0]);
      if (m.fail && i < L.length - 1) { said.push(`그래서 "${L.slice(i + 1).join(', ')}"는 하지 않았어요.`); break }
    }
    if (ep !== epoch) return; if (said.length > 1) m = { ...m, t: said.join('\n') }; if (!m.own && remember(first, end, h0)) m = { ...m, acts: [['aiundo', '', '되돌리기'], ...(m.acts ?? [])] }; if (!V) N.classList.remove('busy'); done(m); if (!m.fail && L.length === 1) lastQ = L[0];
  }, 180) });
}
/* 글로 적은 주문. AI 서버가 있으면 거기서 조건을 읽음. 없거나 주문하는 말이 아니면 null이고, 정해 둔 규칙이 답함 */
async function orderTalk(t) {
  if (!S.linked || !WISH.test(t)) return null; const bare = TEAM && plainOrder(t); if (bare) return noPrice(bare, t, () => true); const m = await askServer(t, talk().id); if (!m || m.status === 'error') return null;
  return ['open_order_review', 'request_limit_reference'].includes(m.action?.type) ? openOrder(m, t) : m.status === 'needs_clarification' ? { t: m.answer, own: 1, stay: 1 } : null;
}
export const talkSoon = m => { say(m); undoBar() };
go.showDraft = a => talkSoon(card(a));
/* 받는 중인 자료는 몇 초까지 기다림. 기다리는 동안 사람이 바꾼 것은 AI가 바꾼 것으로 치지 않음 */
const wait = async (f, ms = 7000) => { mid ??= shot(); let g = f(); for (const end = Date.now() + ms; g.state === 'load' && Date.now() < end; g = f()) await new Promise(r => setTimeout(r, 150)); return g.state === 'load' ? { state: 'fail', why: '자료가 늦어지고 있어요. 잠시 뒤에 다시 물어봐 주세요.' } : g };
const no = (t, more = {}) => ({ t, fail: 1, ...more });
/* 계좌, 알림, 내 탭이 필요한 답은 맨 앞에서 need()를 부름. KIS API를 연결하기 전이면 거기서 멈추고 연결을 안내함 */
const NEED = new Error('kis'), need = () => { if (!S.linked) throw NEED }, toLink = [['tab', 'mypage', '연결하기']];
const needKis = () => no('그건 KIS API를 연결하면 쓸 수 있어요.\n마이페이지에서 연결할 수 있어요.', { acts: toLink });
/* 연결 전에는 지난 거래일 자료라 '오늘', '지금 가격' 대신 그 날짜로 말함 */
const onDay = () => S.linked ? '오늘' : `${dayWord()}에`, priceWord = () => S.linked ? '지금 가격' : `${dayWord()} 가격`;
/* 알림: 무엇을 지켜볼지 보여 주고, 저장을 눌러야 시작함 */
function card(a) {
  const z = go.draftAlert(a); if (z.same) return { t: '같은 알림이 이미 있어요.', kv: z.rows, acts: [['inbox', '', '알림함 보기']] };
  return { t: `${z.text} 알려 드릴까요?\n저장을 눌러야 시작해요.`, kv: [...z.rows, ['알리는 곳', '이 화면과 알림함']], note: a.news ? '아직 적어만 두는 기능이라, 소식이 나와도 울리지 않아요.' : z.met ? '지금 이미 이 조건이에요. 저장하면 바로 울려요.' : a.sym === '*' ? '새로 산 종목도 저절로 들어가요. 종목마다 하루에 한 번 알려 드려요.' : undefined, acts: [['alertSave', z.id, '저장하기'], a.sym === '*' ? ['alertOne', z.id, `${sym(S.sym).name}만`] : ['alertNo', z.id, '그만두기']], stay: 1 };
}
function alertOf(t, L) {
  need();
  const all = /내 ?(종목|주식)|보유|가진 ?(것|거|종목|주식)|갖고 ?있는/.test(t), me = L[0] ?? S.sym, m = t.match(/(\d+(?:\.\d+)?)\s*(%|퍼센트|프로|퍼)/), x = t.match(/(\d+(?:\.\d+)?)\s*배/), dn = /빠|떨어|내려|내리|하락|급락/.test(t), here = /이거|이것|이 ?종목|얘|지금 ?종목/.test(t);
  if (/공시|뉴스|기사|실적|발표|소식/.test(t)) return card({ sym: me, news: true, t }); const sy = all || !L.length && !here ? '*' : me;
  if (m) { if (!dn && !/오르|올라|상승|급등|뛰/.test(t)) { pend = { at: Date.now(), make: s => /빠|떨어|내|하락/.test(s) ? `${t} 내리면 알려줘` : /오|올|상승|뛰/.test(s) ? `${t} 오르면 알려줘` : null }; return { t: `${m[1]}% 넘게 오르면 알려 드릴까요, 내리면 알려 드릴까요?` } } return card({ sym: sy, kind: '등락', v: dn ? -m[1] : +m[1] }) }
  if (x && /평소|보통|평균/.test(t)) return card({ sym: sy, kind: '배수', v: +x[1] });
  const v = price(t); if (!v) { pend = { at: Date.now(), make: s => /\d/.test(s) ? `${sym(me).name} ${s.replace(/(이)?(요|라고|면)?[.?]?$/, '')}${/%|퍼|프로/.test(s) ? ' 내리면' : ' 되면'} 알려줘` : null }; return { t: `${josa(sym(me).name, '이')} 얼마가 되면 알려 드릴까요?\n"18만 원"이나 "3% 내리면"처럼 답해 주세요.`, stay: 1 } }
  return card({ sym: me, price: v, op: /내려|내리|떨어|이하|아래|밑/.test(t) ? '이하' : /넘|이상|오르|올라/.test(t) ? '이상' : v >= q(me).price ? '이상' : '이하' });
}

async function answer(t) {
  if (pend) { const z = pend; pend = null; if (z.make && Date.now() - z.at < 18e4) { const s = z.make(t); if (s) return answer(tidy(s)) } }
  const L = findSyms(t), k0 = L[0] ?? S.sym, off = /꺼|숨겨|닫아|빼|없애|지워/.test(t), lost = missedSym(t);
  if (lost) return notFound(lost); // 비슷한 다른 종목으로 짐작하지 않음
  /* "하이닉스는?"처럼 종목만 바꿔 물으면 앞의 물음을 이어받음 */
  if (L.length === 1 && lastQ && /^\S+(은|는|도)\s*(요|어때|어떤데|어때요)?\s*[?.]?$/.test(t.replace(/\s+(?=(은|는|도)\b)/g, '').trim()) && t.replace(/\s/g, '').length <= sym(L[0]).name.length + 7) { let s = lastQ; for (const c of findSyms(lastQ)) for (const a of [sym(c).name, ...sym(c).alias]) s = s.replace(new RegExp(a.split('').map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'gi'), ''); return answer(`${sym(L[0]).name} ${s.replace(/^\s*(은|는|이|가|을|를|의|랑|하고)\s/, '').trim()}`) }
  if (/지난 ?대화|대화 ?기록|전에 ?(물|한)/.test(t)) { setTimeout(() => { set('open'); draw(); X.find.focus() }, 30); return { t: '지난 대화는 왼쪽에 있어요. 누르면 다시 볼 수 있어요.' } }
  if (/되돌려|되돌리|원래대로|방금.*취소/.test(t)) { if (await takeBack(false, true)) return BACK(false); return undo() ? { t: '차트를 바꾸기 전으로 되돌렸어요.', own: 1 } : no('되돌릴 것이 없어요.') }
  if (/(자동|예약|전부|모두|다).*(멈|정지|중지)|전체 ?정지/.test(t)) return need(), { t: '멈추는 단추를 눌러 주세요.\n예약 주문과 알림이 멈춰요. 멈출지는 직접 정하셔야 해요.', acts: [['stop', '', '자동 실행 멈춤 열기']], stay: 1 };
  if (/탭(을|를|도)? ?(하나 ?|새로 ?){0,2}(만들|생성|구성|꾸며|꾸려|짜 ?줘|추가)|새 ?탭/.test(t) && !/급락 ?점검/.test(t)) return newTab(t);
  if (/탭/.test(t) && /열|가 ?줘|보여|바꿔|옮겨|이동/.test(t)) { const z = myTabs().find(x => !/^(홈|종목 상세|주식현황|브리핑|내 계좌)$/.test(x.name) && t.replace(/\s/g, '').includes(x.name.replace(/\s/g, ''))); if (z && !/급락 ?점검/.test(z.name)) { need(); if (!z.on) myOpen(z.id); toMy(); return { t: `'${z.name}' 탭을 열었어요.` } } }
  { const a = blockAsk(t); if (a) return a }
  if (/(대기|미체결|걸어 ?둔).*주문|주문.*(현황|목록)|예약 주문/.test(t) && !/(넣|해 ?줘$)/.test(t)) { need(); const O = A.now.orders.filter(o => o.state === '대기' || o.state === '예약' || o.state === '확인 중'); return { t: O.length ? `기다리는 주문이 ${O.length}건 있어요.` : '기다리는 주문이 없어요.', kv: O.slice(0, 5).map(o => [`${sym(o.code).name} ${o.side === 'buy' ? '매수' : '매도'}`, `${fp(o.code, o.price)}, ${o.left}주${o.state === '예약' ? (o.hold ? ' (멈춘 예약)' : ' (예약)') : o.state === '확인 중' ? ' (확인 중)' : ''}${o.pending ? (o.pending.what === 'cancel' ? ' (취소 확인 중)' : ' (고치기 확인 중)') : ''}`]), note: '취소는 주문 블록이나 내 계좌에서, 고치기는 주문 블록에서 직접 하셔야 해요.' } }
  { const a = await analysisAsk(t, L); if (a) return a }
  if (/물타기|평단|평균 ?단가/.test(t) && /몇 ?주|까지|낮추|내리|계산/.test(t)) {
    need(); const h = A.now.holdings[k0], x = q(k0), v = price(t); if (!h) return no(`${josa(sym(k0).name, '은')} 갖고 있지 않아서 계산할 수 없어요.`); if (!v) { pend = { at: Date.now(), make: s => /\d/.test(s) ? `${sym(k0).name} 평단 ${s.replace(/(이)?요?[.?]?$/, '')}까지 낮추려면 몇 주야` : null }; return { t: `${sym(k0).name}의 평균 단가는 ${josa(money(k0, h.avg), '이에요')}.\n얼마까지 낮추고 싶은지 알려 주세요.`, stay: 1 } }
    const n = paper.toAverage(h, x.price, v); return n ? { t: `${josa(sym(k0).name, '을')} 지금 가격에 ${won(n)}주 더 사면 평균이 ${money(k0, v)} 아래로 내려가요.`, kv: [['지금 평균', `${money(k0, h.avg)}, ${h.qty}주`], ['주문 가격', money(k0, x.price)], ['필요한 돈', money(k0, n * x.price)]], note: '계산만 했어요. 사라는 뜻이 아니에요. 주문 창에는 넣지 않았어요.' } : { t: x.price >= h.avg ? `지금 가격 ${josa(money(k0, x.price), '이')} 평균 ${money(k0, h.avg)}보다 높아서, 더 사도 평균이 내려가지 않아요.` : `${josa(money(k0, x.price), '과')} ${money(k0, h.avg)} 사이의 값이어야 해요.` };
  }
  if (/어치/.test(t) && /몇 ?주|얼마나/.test(t)) { const v = price(t), x = q(k0).price * (isUS(k0) ? fx() : 1), n = v && x ? Math.floor(v / x) : 0; return v ? { t: n ? `${won(v)}원이면 ${sym(k0).name} ${won(n)}주예요.` : `${josa(sym(k0).name, '은')} 한 주에 ${josa(money(k0, q(k0).price), '이라')} ${won(v)}원으로는 살 수 없어요.`, kv: n ? [[priceWord(), money(k0, q(k0).price)], ['금액', won(n * x) + '원']] : undefined, note: '계산만 했어요. 주문은 주문 블록에서 직접 넣어 주세요.' } : no('얼마어치인지 알려 주세요.') }
  if (WISH.test(t)) return !S.linked ? no('주문은 제가 넣을 수 없어요.\nKIS API를 연결하면 주문 블록에서 직접 넣을 수 있어요.', { acts: toLink }) : no(`주문은 제가 넣을 수 없어요.\n${isOn('order') ? '오른쪽 주문 블록에서 직접 넣어 주세요.' : '주문 블록을 켜고 직접 넣어 주세요.'}`, { acts: isOn('order') ? undefined : [['on', 'order', '주문 블록 켜기']] });
  if (/(출금|이체|송금|환전) ?(해|시켜|부탁)/.test(t)) return no('돈을 옮기거나 바꾸는 건 제가 할 수 없어요.');
  if (/살까|팔까|사도 ?(돼|될|괜)|팔아도|추천|오를까|내릴까|전망/.test(t)) { go.info('AI 분석'); show('info'); return { t: '사라거나 팔라는 의견은 드리지 않아요.\n대신 사실을 모아서 종목 정보에 띄웠어요.' } }
  if (/알림/.test(t) && (off || /보여|목록|뭐 ?있/.test(t))) return need(), { t: off ? '알림은 알림함에서 지울 수 있어요.' : '걸어 둔 알림은 알림함에 있어요.', acts: [['inbox', '', '알림함 보기']] };
  if (/알려 ?줘|알림|지켜봐/.test(t) && /(되면|넘으면|넘게|내려가면|내리면|떨어지면|빠지면|오르면|올라가면|움직이면|이상|이하|나오면|뜨면|올라오면|알림 ?(걸|만들|등록))/.test(t)) return alertOf(t, L);
  /* 급락 점검: 내 종목과 관심 종목에서 가장 많이 빠진 것의 차트와 수급을 엶. KIS를 연결했으면 내 탭의 '급락 점검' 탭에서 */
  if (/급락 ?점검|(급락|폭락)(한|된)? ?(종목|주식|거|것).{0,5}(열|찾|보여|띄워|점검|있)/.test(t)) {
    const C = [...new Set([...(S.linked ? Object.keys(A.now.holdings) : []), ...S.list.KR])].filter(c => !isUS(c) && q(c).price && p(c) < 0).sort((a, b) => p(a) - p(b)).slice(0, 4), c = C[0]; if (!c) return no('지금은 내 종목과 관심 종목 중에 빠진 것이 없어요.');
    if (S.linked) { if (!openTab('급락 점검')) myAdd('급락 점검', presetBlocks('crash', true)); toMy(); chartOn() }
    if (S.sym !== c) await go.sym(c); S.flow = '투자자'; show('flow'); show('why'); const r = lastDays(1); if (r) go.pick(null, ...r); go.redraw('flow', 'why'); touch('chart', 'flow'); const nm = sym(c).name, opened = S.tab === 'my' ? `'급락 점검' 탭에 차트와 수급을 열었어요.` : '차트와 수급을 열었어요.';
    return { t: p(c) <= -3 ? `${josa(nm, '이')} ${pct(p(c))}로 가장 많이 빠졌어요.\n${opened}` : `크게 빠진 종목은 없어요. 가장 많이 내린 것은 ${nm}(${pct(p(c))})예요.\n${opened}`, kv: C.map(k => [sym(k).name, pct(p(k)), 'dn']), note: '3% 넘게 빠진 것을 급락으로 봐요.', acts: C.slice(1, 3).map(k => ['sym', k, sym(k).name]) };
  }
  /* 내 종목에서 찾기: "내 종목 중 5일 동안 외국인이 판 것" */
  { const who = t.match(/외국인|기관|개인/)?.[0], way = /판|팔|매도/.test(t) ? -1 : /산|샀|사는|사들|매수/.test(t) ? 1 : 0;
    if (who && way && /(내|보유|가진|갖고 ?있는|관심) ?(종목|주식|것|거)/.test(t)) {
      if (/(면|때).{0,8}(알려|알림)/.test(t)) return no('누가 사고파는지로는 아직 알림을 걸 수 없어요.\n가격, 하루 등락, 평소의 몇 배로 걸 수 있어요.');
      const star = /관심/.test(t); if (!star) need(); const today = /오늘/.test(t), n = /오늘|어제|하루/.test(t) ? 1 : /한 ?달|1 ?(달|개월)/.test(t) ? 20 : +(t.match(/(\d+) ?(일|거래일)/)?.[1] ?? 5), key = { 외국인: 'foreign', 기관: 'inst', 개인: 'person' }[who], C = (star ? S.list.KR : Object.keys(A.now.holdings)).filter(c => !isUS(c)), R = [];
      for (const c of C) { const g = await wait(() => M.feed.flows(c)); if (g.state !== 'ok') continue; const v = (today ? g.data : g.data.filter(r => !r.live)).slice(0, n).reduce((s, r) => s + (r[key] ?? 0), 0); if (v * way > 0) R.push([c, v]) }
      R.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); const when = today ? '오늘' : n === 1 ? '하루 동안' : `최근 ${n}일 동안`, kind = star ? '관심 종목' : '내 종목';
      return R.length ? { t: `${kind} ${C.length}개 중 ${R.length}개를 ${josa(who, '이')} ${when} ${way < 0 ? '팔았어요' : '샀어요'}.`, kv: R.slice(0, 8).map(([c, v]) => [sym(c).name, uk(v) + '원', cls(v)]), note: `${today ? '오늘 값은 장이 끝날 때까지 바뀌는 어림값이에요. ' : ''}국내 종목만 봐요. ${way < 0 ? '팔라' : '사라'}는 뜻이 아니에요.`, acts: R.slice(0, 2).map(([c]) => ['sym', c, sym(c).name]) } : { t: `${kind} 중에 ${josa(who, '이')} ${when} ${way < 0 ? '판' : '산'} 것이 없어요.` };
    } }
  if (/(뭐야|뭐예요|무슨 ?뜻|뭔가요|설명)/.test(t)) { const w = WORDS.find(x => x[0].test(t)); if (w) return { t: w[1] } }
  /* 종목 이름이 여러 종목일 수 있으면 되물음 */
  if (!L.length) { const w = which(t); if (w) { if (w.L.length === 1) return answer(`${w.L[0].name} ${w.rest || '보여줘'}`); pend = { at: Date.now(), rest: w.rest, make: s => { const z = w.L.find(x => s.replace(/\s/g, '').toLowerCase().includes(x.name.replace(/\s/g, '').toLowerCase())) ?? w.L[{ 첫: 0, 두: 1, 세: 2, 네: 3 }[s.trim()[0]] ?? -1]; return z ? `${z.name} ${w.rest || '보여줘'}` : null } }; return { t: '어느 종목인가요?', acts: w.L.map(s => ['pickSym', s.code, s.name]), stay: 1, note: '이름을 말해도 돼요.' } } }
  if (L.length >= 2 && !/일선|봉/.test(t) || (L.length && L[0] !== S.sym && /비교/.test(t))) return versus(L.length >= 2 ? L[0] : S.sym, L.length >= 2 ? L[1] : L[0]);
  if (/밝게|밝은|라이트|어둡게|어두운|다크/.test(t)) { const d = /어둡게|어두운|다크/.test(t); go.theme(d); for (let i = 0; i < 20 && S.dark !== d; i++) await new Promise(r => setTimeout(r, 20)); return { t: `${d ? '어두운' : '밝은'} 화면으로 바꿨어요.` } }
  if (/(원화|원으로|달러로|달러 ?표시)/.test(t) && /보여|바꿔|표시|봐|볼래/.test(t)) { const w = /원/.test(t.replace(/달러로|달러/g, '')); go.cur(w ? '원' : '달러'); if (S.tab !== 'account') touch('chart'); return { t: `미국 종목을 ${w ? '원으로' : '달러로'} 보여 드려요.`, note: w ? `1달러를 ${won(fx())}원으로 계산했어요. 주문은 달러로 넣어요.` : undefined } }
  if (/내 ?탭/.test(t) && !BLK.some(x => x[1].test(t))) { need(); go.tab('my'); return { t: '내 탭으로 옮겼어요. 보던 구간은 그대로예요.' } } if (/홈(으로|에서| ?화면| ?탭)/.test(t) && /가|열|옮|이동|보여|돌아/.test(t)) { go.tab('home'); return { t: '홈으로 옮겼어요.' } } if (/주식 ?현황|종목 ?상세|상세 ?창/.test(t)) { go.tab('stock'); return { t: `${sym(S.sym).name} 상세를 열었어요.` } }
  /* 내 계좌 화면에 늘어놓지 않은 것(배당, 확정 손익, 총자산 흐름, 움직인 이유)은 노치에서 바로 답함 */
  if (/배당(금)? ?(내역|입금|일정|보여|알려|언제|얼마|받|확인)|(받은|받을|내) ?배당|^배당(금)?\??$/.test(t)) { need(); await acctReady(); const { next, got } = dividends(), sum = got.reduce((s, d) => s + d.net, 0); return { t: next.length ? `받을 배당이 ${next.length}건 있어요.` : '예정된 배당이 없어요.', kv: next.map(d => [sym(d.c).name, `약 ${won(d.net)}원, 배당락일 ${md(Date.parse(d.ex))}`]), note: `${sum ? `최근에 받은 배당은 ${won(sum)}원이에요. ` : ''}날짜와 금액은 시안용 예시예요.` } }
  if (/실현 ?(손익|수익)|(일별|월별|날짜별) ?(확정 ?)?손익|(수수료|세금).{0,8}(냈|나갔)/.test(t)) { need(); await acctReady(); const by = /일별|날짜별/.test(t) ? '일' : '월', g = realized(by); return g.sells ? { t: `최근 3개월에 확정한 손익은 ${signed(g.net)}원이에요.`, kv: [...g.groups.slice(0, 8).map(([k, v]) => [by === '월' ? `${+k.slice(5)}월` : md(Date.parse(k)), signed(v) + '원', cls(v)]), ['수수료', won(g.fee) + '원'], ['세금', won(g.tax) + '원']], note: '수수료와 세금을 뺀 값이에요. 시안의 예시 기록으로 계산했어요.', acts: [['ask', '매매 내역 보여줘', '매매 내역 보기']] } : { t: '최근 3개월에 판 거래가 없어요.' } }
  if (/총 ?자산 ?(추이|기록|흐름|변화)/.test(t)) { need(); await acctReady(); const T = worthTrend(); if (!T) return no('지난 종가를 아직 다 받지 못했어요.'); const L = T.L, n = L.length, hi = L.indexOf(Math.max(...L)), lo = L.indexOf(Math.min(...L)), d = L[n - 1] - L[0]; return { t: `총자산은 ${n}거래일 동안 ${won(Math.abs(d))}원 ${d >= 0 ? '늘었어요' : '줄었어요'}.`, kv: [[`처음, ${md(T.days[0])}`, won(L[0]) + '원'], [`가장 높은 날, ${md(T.days[hi])}`, won(L[hi]) + '원'], [`가장 낮은 날, ${md(T.days[lo])}`, won(L[lo]) + '원'], ['지금', won(L[n - 1]) + '원']], note: '지금 가진 종목을 지난 종가로 계산한 예시예요.' } }
  if (/(매매|거래|체결|주문) ?내역|비중 ?(표|보여|어때)|계좌 ?(화면|탭)?(으?로)? ?(보여|열어|띄워|가 ?줘|이동|옮겨)/.test(t) && !/계좌 ?(줄|블록)/.test(t)) {
    need(); const to = S.tab === 'account' && S.acct === 'bal' ? '' : '내 계좌로 옮겼어요.\n'; go.acct('bal');
    if (/(매매|거래|체결|주문) ?내역/.test(t)) { const span = /오늘/.test(t) ? '오늘' : /주일|1 ?주|(이번|지난) ?주/.test(t) ? '1주' : /한 ?달|1 ?개월|(이번|지난) ?달/.test(t) ? '1개월' : '3개월'; openOrders(span); glow($('.pn[data-p=ord]')); return { t: `${to}'주문 내역' 칸에 ${span === '오늘' ? '오늘' : `최근 ${span}`} 것을 띄웠어요.` } }
    if (/비중/.test(t)) { glow($('.pn[data-p=hold]')); const kr = Object.entries(A.now.holdings).reduce((s, [c, h]) => s + (isUS(c) ? 0 : h.qty * q(c).price), 0), us = Object.entries(A.now.holdings).reduce((s, [c, h]) => s + (isUS(c) ? h.qty * q(c).price * fx() : 0), 0), all = worth(), share = v => all ? Math.round(v / all * 100) + '%' : '0%'; return { t: `${to}종목별 비중은 '보유 종목' 칸에 있어요.`, kv: [['국내 주식', share(kr)], ['미국 주식', share(us)], ['현금', share(all - kr - us)]] } }
    return { t: to ? '내 계좌로 옮겼어요.' : '지금 보고 있는 화면이 내 계좌예요.' };
  }
  const mine = /(내 ?계좌|내 ?자산|수익|손익).*(어때|왜|얼마|어떻)/.test(t) || !L.length && (S.tab === 'account' ? /왜.*(빠|줄|올|내렸|늘|움직)|(빠|줄|올|내렸|늘|움직).*(왜|이유)/ : /오늘 ?왜 ?(빠|줄|올)/).test(t);
  if (mine && !/(이번|지난|올해)/.test(t)) {
    need(); const here = S.tab === 'account';
    if (/왜|이유/.test(t)) {
      await acctReady(); const day = dayAsked(t), g = await wait(() => whyMoved(day)); if (g.state !== 'ok') return no(g.why);
      const all = g.gains.reduce((s, v) => s + v, 0), prev = g.total - all, date = new Date(g.at).toISOString().slice(0, 10), when = date === paper.today() ? '오늘' : `${md(g.at)}에`;
      const by = new Map(); g.codes.forEach((c, i) => by.set(sym(c).sector, (by.get(sym(c).sector) ?? 0) + g.gains[i])); const top = [...by].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      return { t: `내 자산은 ${when} ${won(Math.abs(all))}원${prev > 0 ? ` (${pct(all / prev * 100)})` : ''} ${all >= 0 ? '늘었어요' : '줄었어요'}.${top ? ` 업종으로는 ${top[0]}(${signed(top[1])}원) 영향이 가장 컸어요.` : ''}\n${!day && date !== paper.today() ? '오늘은 장이 쉬어서 가장 최근 거래일로 답했어요.' : '크게 움직인 종목부터예요.'}`, why: g.list.map(r => [sym(r.c).name, `${signed(r.gain)}원, ${pct(r.pct)}`, cls(r.gain), r.facts, r.guess, r.miss]), note: `${day ? '지금 가진 수량으로 계산한 예시예요.' : `${ACCT} 기준이에요.`}`, acts: [...(day || date !== paper.today() ? [] : [['ask', '내 계좌 어제는 왜 움직였어?', '어제는?']]), ...(here ? [] : [['page', '내 계좌', '내 계좌 보기']])] };
    }
    const g = todayGain(), R = Object.entries(A.now.holdings).map(([c, h]) => [c, h.qty * (q(c).price - q(c).prev) * (isUS(c) ? fx() : 1)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
    return R.length ? { t: `내 자산은 ${won(worth())}원이고, 오늘 ${won(Math.abs(g))}원 ${g >= 0 ? '늘었어요' : '줄었어요'}.\n가장 크게 움직인 종목은 ${josa(sym(R[0][0]).name, '이에요')}.`, kv: R.map(([c, v]) => [sym(c).name, signed(v) + '원', cls(v)]), note: `${ACCT} 기준이에요.`, acts: [['ask', '내 계좌 오늘은 왜 움직였어?', '이유 보기']] } : { t: `내 자산은 ${won(worth())}원이에요. 가진 종목이 없어요.` };
  }
  if (/판 ?돈|정산|출금/.test(t)) { need(); const due = paper.settlement(A.now); return { t: '산 돈과 판 돈은 거래일로 이틀 뒤에 정산돼요.\n판 돈은 그때부터 출금할 수 있어요.', kv: due.map((x, i) => [i ? md(Date.parse(x.day)) : '오늘', won(x.cash) + '원']), note: `${ACCT} 원화 예수금 기준이에요.` } }
  if (/예수금|주문 ?가능|현금|쓸 ?수 ?있는 ?돈|(보유|내|남은) ?달러|달러 ?(얼마|잔고)/.test(t)) { need(); const a = A.now, free = paper.freeCash(a, '005930'), us = paper.freeCash(a, 'NVDA'); return { t: /달러/.test(t) ? `달러는 $${us.toLocaleString('en-US', { maximumFractionDigits: 2 })} 있어요.\n원화로는 약 ${won(us * fx())}원이에요.` : `지금 주문할 수 있는 돈은 ${won(free)}원이에요.`, kv: [['예수금', won(a.cash) + '원'], ...(a.cash - free > 1 ? [['기다리는 주문에 묶인 돈', won(a.cash - free) + '원']] : []), ['달러', `$${us.toLocaleString('en-US', { maximumFractionDigits: 2 })} (약 ${won(us * fx())}원)`]], note: `${ACCT} 기준이에요.` } }
  /* 시장, 순매수, 일정, 전체 소식은 브리핑 */
  { const a = briefAsk(t, L); if (a) return a }
  if (/잔고|보유 ?(종목|주식|현황)|내 ?(종목|주식)|뭐 ?(갖고|들고)|가진 ?(종목|주식)/.test(t) && !/공매도|신용|대차|융자|찾|골라/.test(t)) { need(); const R = Object.entries(A.now.holdings).map(([c, h]) => [c, h, h.qty * q(c).price * (isUS(c) ? fx() : 1)]).sort((a, b) => b[2] - a[2]), v = R.reduce((s, x) => s + x[2], 0); if (S.tab !== 'account') { S.watch.tab = '보유'; S.watch.q = ''; show('watch'); go.redraw('watch') } return R.length ? { t: `${R.length}종목을 갖고 있고, 모두 ${won(v)}원이에요.`, kv: R.slice(0, 6).map(([c, h]) => { const g = (q(c).price / h.avg - 1) * 100; return [sym(c).name, `${h.qty}주, ${pct(g, 1)}`, cls(g)] }), note: `${ACCT} 기준이에요.${R.length > 6 ? (S.tab === 'account' ? ' 나머지는 보유 종목 칸에 있어요.' : ' 나머지는 관심종목의 보유에서 볼 수 있어요.') : ''}` } : { t: '가진 종목이 없어요.' } }
  if (/순위|상위|(많이|크게) ?(오른|내린|거래된) ?종목|급등주|급락주/.test(t) && S.tab === 'home') { // 홈에서는 가운데 표를 그대로 정렬
    const k = /거래 ?대금|대금/.test(t) ? 'value' : /거래량/.test(t) ? 'volume' : 'pct', down = !/내린|하락|급락/.test(t); go.homeSort(k, down, /미국|미장|해외/.test(t) ? '해외' : /국내|국장|한국/.test(t) ? '국내' : undefined);
    return { t: `홈의 표를 ${{ value: '거래대금이 많은', volume: '거래량이 많은', pct: down ? '많이 오른' : '많이 내린' }[k]} 순으로 바꿨어요.`, kv: go.homeFirst(5).map((c, i) => [`${i + 1}. ${sym(c).name}`, pct(p(c)), cls(p(c))]), note: '사라는 뜻이 아니에요.' };
  }
  if (/순위|상위|(많이|크게) ?(오른|내린|거래된) ?종목|급등주|급락주/.test(t)) { S.watch.tab = '순위'; S.watch.q = ''; S.rank = /거래 ?대금|대금/.test(t) ? '대금' : /거래량/.test(t) ? '거래량' : /내린|하락|급락/.test(t) ? '내림' : '오름'; S.watch.region = /미국|미장|해외/.test(t) ? 'US' : /국내|국장|한국/.test(t) ? 'KR' : S.watch.region; show('watch'); go.redraw('watch'); const g = await wait(() => ranked(S.watch.region)); return g.state === 'ok' ? { t: `${{ 오름: '많이 오른', 내림: '많이 내린', 대금: '거래대금이 많은', 거래량: '거래량이 많은' }[S.rank]} 순위를 관심종목에 띄웠어요.`, kv: g.data.slice(0, 5).map((c, i) => [`${i + 1}. ${sym(c).name}`, pct(p(c)), cls(p(c))]), note: '사라는 뜻이 아니에요.' } : no(g.why) }

  /* 소식과 지난 사례 */
  const who = PEOPLE.find(x => x[0].test(t)); if (who && /근황|소식|뉴스|요약|알려|어때/.test(t)) return digest(who[2], who[1]);
  if (/요약/.test(t) && /소식|뉴스|기사|공시/.test(t)) { if (k0 === S.sym) { go.info('뉴스·공시'); show('info') } return digest(k0) }
  if (/(과거|예전|이전|전에).{0,10}(유사|비슷|이런|같은)|유사 ?사례|비슷한 ?(때|사례|경우)/.test(t)) {
    if (k0 !== S.sym) await go.sym(k0); const Z = similar(), r = x => `${pct(x[0], 1)} ~ ${pct(x[1], 1)}`; touch('chart', 'why'); const head = `${span(S.rg[0], S.rg[1])}에 ${pct(Z.pct, 1)} 움직였어요.`;
    return Z.list.length ? { t: `${head}\n최근 ${Z.months}개월에 비슷하게 움직인 때가 ${Z.list.length}번 있었어요.`, kv: [['다음 날 가운데 값', pct(Z.d1, 1), cls(Z.d1)], ['다음 날 범위', r(Z.r1)], ['닷새 뒤 가운데 값', pct(Z.d5, 1), cls(Z.d5)], ['닷새 뒤 범위', r(Z.r5)]], note: '차트의 일봉으로 계산했어요. 앞으로도 그렇다는 뜻이 아니에요.' } : { t: `${head}\n최근 ${Z.months}개월에는 이만큼 움직인 때가 없었어요.` };
  }

  if (L.length && L[0] !== S.sym) { await go.sym(L[0]); if (S.sym !== L[0]) return no(`${josa(sym(L[0]).name, '을')} 불러오지 못했어요.`) } const nm = sym(S.sym).name;
  /* 앞에서 고른 구간에 대해 이어서 물음: "그때 누가 샀어?" */
  const then = /그때|그 ?날|그 ?(구간|기간|무렵|며칠)|이때|이 ?구간|저때/.test(t), buyer = /누가 ?(많이 ?)?(샀|팔|산|판|사고|매수|매도)/.test(t);
  if ((then || buyer) && S.rg?.[0]) {
    const [a, b] = S.rg, z = stat(a, b), days = `${span(a, b)}에`;
    if (buyer || /외국인|기관|개인|수급|투자자|샀|팔았/.test(t)) { S.flow = '투자자'; const on = show('flow'); go.redraw('flow'); const g = await wait(() => M.feed.flowsIn(S.sym, a, b)); if (g.state !== 'ok' || !g.data.length) return no(g.why ?? '이 구간의 투자자 자료가 아직 없어요.'); const sold = /팔|판|매도/.test(t) && !/샀|산|매수/.test(t), R = buyers(g.data).sort((x, y) => sold ? x[1] - y[1] : y[1] - x[1]), top = R[0]; return { t: `${days} ${sold ? top[1] < 0 ? `${josa(top[0], '이')} 가장 많이 팔았어요` : '셋 다 샀어요' : top[1] > 0 ? `${josa(top[0], '이')} 가장 많이 샀어요` : '셋 다 팔았어요'}.`, kv: R.map(([n, v]) => [n, uk(v) + '원', cls(v)]), note: on === false ? '누가 샀을까 블록을 켰어요.' : g.data.some(r => r.live) ? '오늘 값은 장이 끝날 때까지 바뀌는 어림값이에요.' : undefined } }
    if (/업종|시장|코스피|코스닥/.test(t)) { show('cmp'); const c = await wait(() => { const v = M.feed.compare(S.sym, dayOf(a), b); return v.sector == null && v.market == null ? { state: 'load' } : { state: 'ok', data: v } }); return c.state === 'ok' ? { t: `${days} ${josa(nm, '은')} ${pct(z.pct, 1)} 움직였어요.`, kv: [...(c.data.sector == null ? [] : [['업종', pct(c.data.sector, 1), cls(c.data.sector)]]), ...(c.data.market == null ? [] : [['시장', pct(c.data.market, 1), cls(c.data.market)]])] } : no(c.why) }
    if (/거래량/.test(t)) return { t: `${days} 거래량은 평소의 ${z.vol.toFixed(1)}배였어요.` };
    if (/얼마|몇 ?%|몇 ?퍼|움직|올랐|내렸/.test(t) && !/왜|이유/.test(t)) return { t: `${days} ${pct(z.pct, 1)} 움직였어요.\n거래량은 평소의 ${z.vol.toFixed(1)}배였어요.` };
    const m = await wait(() => { const v = moveNow(); return !v || v.title === '소식 찾는 중' ? { state: 'load' } : { state: 'ok', data: v } }); show('why'); return m.state === 'ok' && m.data.say ? { t: `${days} ${pct(z.pct, 1)} 움직였어요.\n${m.data.say}`, note: m.data.proof.length ? `근거: ${m.data.proof.map(x => x.title).join(', ')}` : undefined } : { t: `${days} ${pct(z.pct, 1)} 움직였어요.\n맞는 공시나 기사를 찾지 못했어요.` };
  }

  /* 차트: 한 문장에 있는 것을 모두 바꿈. "일봉에 20일선이랑 RSI 보여줘" */
  if (/수식|이격도|%b|돌파선/i.test(t) && /만들|그려|보여|띄워/.test(t)) { const i = /거래량/.test(t) ? 1 : /최고가|신고가/.test(t) ? 2 : /돌파/.test(t) ? 3 : /%b|볼린저/i.test(t) ? 4 : 0, x = EXAMPLES[i], n = t.match(/(\d+)\s*일/)?.[1], src = n ? x.src.replaceAll(/,20\)/g, `,${n})`) : x.src, name = n ? `${x.name.replace(/\d+일? ?/, '').trim()} ${n}` : x.name; chartOn(); act.add({ id: 'f' + Date.now().toString(36), name, src, where: x.where, color: ['#e58fb1', '#dfb34c', '#8f9bf2'][S.formulas.length % 3] }); touch('chart'); return { t: `${name} 수식을 만들어 차트에 켰어요.\n${src}`, note: '지표에서 고치거나 끌 수 있어요. 사고팔 신호가 아니에요.' } }
  if (/지지|저항|(큰 ?흐름|굵직).*(만|보여|그려)|종가 ?기준/.test(t) || (S.look.sr && /큰 ?흐름|굵직|촘촘|자세히|종가|꼬리/.test(t))) { // 선이 없을 때 "큰 흐름만 보여줘"라고 해도 바로 그림
    if (off) { act.ind('sr', false); return { t: '지지선과 저항선을 지웠어요.' } } const o = S.look.sr ?? { span: 3, by: 'tail' }, z = { span: /큰 ?흐름|크게|굵직|너무 ?많/.test(t) ? 10 : /촘촘|자세히|작은/.test(t) ? 3 : o.span, by: /종가|몸통/.test(t) ? 'close' : /꼬리|고가|저가/.test(t) ? 'tail' : o.by }; chartOn(); const R = act.sr(z); touch('chart');
    return { t: `${nm} 일봉 6개월에서 선 ${R.length}개를 찾았어요.`, kv: R.map(l => [`${l.kind}선, ${l.touches.length}번 닿음`, money(S.sym, l.price), l.kind === '저항' ? 'up' : 'dn']), note: `${z.by === 'close' ? '종가' : '고가와 저가'} 기준이에요. "큰 흐름만", "종가 기준으로"처럼 말하면 다시 그려요. 사고팔 신호가 아니에요.` };
  }
  if (/지표.*(다|모두|전부).*(꺼|지워|없애)|(다|모두|전부).*지표.*(꺼|지워)/.test(t)) { act.off(); return { t: '지표를 모두 껐어요.' } } if (/그림|그린 ?(거|것|선)/.test(t) && off) { const n = drawingCount(); act.wipe(); return n ? { t: `그림 ${n}개를 지웠어요.` } : no('지울 그림이 없어요.') }
  const did = [], topic = /수급|외국인|기관|개인|투자자|공매도|신용|대차|프로그램|재무|실적|뉴스|공시|소식|증권사|목표가|왜|이유/.test(t); let hint;
  for (const [r, f] of FRAMES) { const m = t.match(r); if (!m || topic || !/봉|으로|바꿔|차트/.test(t)) continue; const v = f(m); if (!['1m', '3m', '5m', '10m', '15m', '30m', '1h', '2h', '4h', 'day', 'week', 'month', 'year'].includes(v)) return no('그 주기는 없어요. 1, 3, 5, 10, 15, 30분과 1, 2, 4시간, 일, 주, 월, 년이 있어요.'); chartOn(); act.frame(v); did.push(`${josa(fn(v), '으로')} 바꿨어요`); break }
  const ty = [['heikin', /하이킨|헤이킨/], ['hollow', /할로우|속 ?빈/], ['bar', /바 ?차트|바로 ?바|ohlc/i], ['line', /라인|선 ?차트|선으로/], ['candle', /캔들|봉 ?차트|봉으로/]].find(x => x[1].test(t)); if (ty && !topic && !(ty[0] === 'candle' && did.length)) { chartOn(); act.type(ty[0]); did.push(`차트를 ${TYPES[ty[0]]} 모양으로 바꿨어요`); if (ty[0] === 'heikin') hint = '하이킨아시는 흐름을 매끈하게 보여 주려고 평균을 써서, 봉의 값이 실제 가격과 달라요.' }
  /* 이동평균선: "20일선 넣어줘"는 더하고, "이평선 20, 60으로 바꿔줘"는 바꾸고, "20일선 빼줘"는 뺌 */
  const isMa = /이평|이동 ?평균/.test(t), nums = isMa || /\d+\s*(일|주|봉|개월)?\s*선/.test(t) ? [...t.replace(/(\d),(?=\d{3})/g, '$1').matchAll(/(\d+)(?!\s*(?:분|시간|원|만|%|배|월|년))/g)].map(m => +m[1]).filter(v => v > 1 && v < 401) : [];
  if (nums.length && !topic) {
    const have = S.look.on.includes('ma') ? S.look.ma : [], add = off ? have.filter(n => !nums.includes(n)) : /만\s*(보|남|표|켜)|바꿔|바꾸|변경/.test(t) || isMa && !/추가|넣어|더해|더 ?보/.test(t) ? nums : [...new Set([...have, ...nums])]; chartOn();
    if (off) { const cut = have.filter(n => nums.includes(n)); if (!cut.length) return no(`${nums.map(maName).join(', ')}은 켜져 있지 않아요.`); add.length ? act.ma(add) : act.ind('ma', false); did.push(`${josa(cut.map(maName).join(', '), '을')} 뺐어요`) }
    else if (add.length > 5) return no(`이동평균선은 다섯 개까지 그릴 수 있어요. 지금은 ${have.map(maName).join(', ')}이 있어요. 하나를 빼 달라고 말해 주세요.`);
    else { const R = act.ma(add), old = nums.every(n => have.includes(n)) && add.length === have.length; did.push(old ? `${josa(nums.map(maName).join(', '), '은')} 이미 켜져 있어요` : add.length === nums.length ? `이동평균선을 ${josa(R.map(maName).join(', '), '으로')} 바꿨어요` : `${josa(nums.map(maName).join(', '), '을')} 넣었어요`) }
  } else if (isMa && !topic) { chartOn(); act.ind('ma', !off); did.push(`이동평균선을 ${off ? '껐어요' : `켰어요. ${S.look.ma.map(maName).join(', ')}이에요`}`) }
  const I = IND.filter(x => x[1].test(t)); if (I.length && !topic) { chartOn(); I.forEach(x => act.ind(x[0], !off)); did.push(`${josa(I.map(x => INAME[x[0]]).join(', '), '을')} ${off ? '껐어요' : '켰어요'}`) }
  const back = t.match(/최근\s*(\d+)?\s*(일|주|개월|달|년)/); if (back && !topic && /보여|봐|확대|크게|차트/.test(t)) { const n = +(back[1] ?? 1) * { 일: 1, 주: 5, 개월: 21, 달: 21, 년: 245 }[back[2]]; chartOn(); if (S.look.frame !== 'day') act.frame('day'); act.last(n); did.push(`최근 ${back[1] ?? 1}${josa(back[2], '을')} 크게 보여 드려요`) }
  const none = !topic && t.match(NONE); if (none || did.length) {
    if (did.length) touch('chart'); const few = off ? '' : fewText(); if (!none) return { t: did.map(x => x + '.').join('\n'), note: few || hint };
    return no(`${did.map(x => x + '.\n').join('')}"${none[0]}"${/[가-힣]$/.test(none[0]) && (none[0].slice(-1).charCodeAt(0) - 0xac00) % 28 ? '은' : '는'} 아직 없는 지표예요.\n지금 쓸 수 있는 지표를 알려 드릴게요.`, { kv: GROUPS.map(([g, L]) => [g, L.map(i => i[1]).join(', ')]), acts: [['ask', '볼린저밴드 보여줘', '볼린저밴드'], ['ask', 'RSI 보여줘', 'RSI'], ['ask', 'MACD 보여줘', 'MACD']] });
  }

  /* 이유 */
  const up = /오른|올랐|상승|급등/.test(t), dn = /내린|내렸|떨어|하락|빠진|빠졌|급락/.test(t);
  if ((up || dn || /왜|이유/.test(t)) && !/재무|업종 ?비교/.test(t)) { const R = movesOf().filter(m => up ? m.pct > 0 : dn ? m.pct < 0 : true), m = /가장|제일|많이|크게/.test(t) ? R.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))[0] : R[R.length - 1]; if (!m) return no('그런 구간을 찾지 못했어요.'); go.pick(m.id); touch('chart', 'why'); return { t: `${span(m.from, m.to)}에 ${pct(m.pct, 1)} 움직였어요.\n${m.say ?? '맞는 공시나 기사를 찾지 못했어요.'}`, note: m.proof.length ? `근거: ${m.proof.map(x => x.title).join(', ')}` : undefined, acts: [['ask', '그때 누가 샀어?', '누가 샀는지 보기']] } }
  if (/평소|얼마나 ?(많이|크게)? ?움직/.test(t)) { const x = times(); return x == null ? no('견줄 만큼 지난 날이 쌓이지 않았어요.') : { t: `${josa(nm, '은')} ${onDay()} ${pct(p())} 움직였고, 평소의 ${x.toFixed(1)}배예요.`, note: '평소는 앞선 20거래일 동안 하루에 움직인 폭의 평균이에요.' } }

  /* 자료 */
  const flow = [['프로그램', /프로그램/], ['공매도', /공매도|대차/], ['신용', /신용|융자/], ['투자자', /수급|외국인|기관|개인|투자자/]].find(x => x[1].test(t));
  if (flow && !off) {
    S.flow = flow[0]; go.redraw('flow'); const was = show('flow'), F = await wait(() => flow[0] === '프로그램' ? M.feed.program(S.sym) : flow[0] === '공매도' ? M.feed.shorts(S.sym) : flow[0] === '신용' ? M.feed.credit(S.sym) : M.feed.flows(S.sym)); if (F.state !== 'ok') return no(F.why);
    if (flow[0] !== '투자자') return { t: `${nm}의 ${flow[0]} 자료를 누가 샀을까 블록에 띄웠어요.` };
    const n = /하루|오늘/.test(t) ? 1 : /20\s*일|한 ?달|1\s*(달|개월)/.test(t) ? 20 : +(t.match(/(\d+)\s*일/)?.[1] ?? 5), D = n === 1 ? F.data.slice(0, 1) : F.data.filter(r => !r.live).slice(0, n), B = buyers(D), w = n === 1 ? (F.data[0]?.live ? '오늘' : `${md(F.data[0].time)}`) : `최근 ${D.length}일`; { const r = lastDays(n === 1 ? 1 : n); if (r) go.pick(null, ...r) }
    return { t: `${nm} 투자자별 거래예요.`, kv: B.map(([a, v]) => [`${a}, ${w}`, uk(v) + '원', cls(v)]), note: B.length > 3 ? '기타법인은 자사주를 사는 회사처럼 금융회사가 아닌 회사예요.' : n === 1 && F.data[0]?.live ? '장이 끝날 때까지 바뀌는 어림값이에요.' : was ? '차트의 구간도 같은 날로 맞췄어요.' : '누가 샀을까 블록을 켰어요.' };
  }
  if (/상한가|하한가/.test(t)) { if (isUS(S.sym)) return no('미국 주식은 하루에 움직일 수 있는 폭을 정해 두지 않아요.'); const b = limitsOf(S.sym, q()), x = q().price; return { t: `${nm}의 ${dayWord()} 상한가는 ${money(S.sym, b.top)}, 하한가는 ${josa(money(S.sym, b.low), '이에요')}.`, kv: [[priceWord(), money(S.sym, x)], ['상한가까지', pct((b.top / x - 1) * 100, 1), 'up'], ['하한가까지', pct((b.low / x - 1) * 100, 1), 'dn']] } }
  const inf = [['재무', /재무|실적|per|pbr|매출|영업이익|순이익|부채/i], ['뉴스·공시', /뉴스|공시|기사|소식/], ['증권사', /증권사|리포트|목표가|컨센서스/], ['기업', /기업|회사|뭐 ?하는|시가 ?총액|시총|52주/], ['AI 분석', /분석|주도주|업종(?!.*비교)|요약/]].find(x => x[1].test(t));
  if (inf && !off) {
    go.info(inf[0]); show('info'); const x = q();
    if (inf[0] === '재무') { const g = await wait(() => M.feed.company(S.sym)); if (g.state !== 'ok') return no(g.why); const c = g.data, own = REAL ? x : undefined, R = ratios(c, S.sym, x.price, own), y = c.years[c.years.length - 1], w = checks(c, S.sym, x.price, own).filter(z => z.level !== '괜찮음'); return { t: `${nm} 재무를 띄웠어요.${w.length ? `\n${josa(w.map(z => z.title).join(', '), '을')} 확인해 보세요.` : ''}`, kv: [['PER(지난해 이익)', R.per ? R.per.toFixed(1) + '배' : '적자'], ...(R.perNow ? [['PER(최근 네 분기)', R.perNow.toFixed(1) + '배']] : []), ...(R.margin == null ? [] : [['영업이익률', R.margin.toFixed(1) + '%']]), [`${y.label}년 순이익`, y.net == null ? '–' : won(y.net) + (isUS(S.sym) ? '백만 달러' : '억 원')]] } }
    if (inf[0] === 'AI 분석') { const g = await wait(() => { const z = M.feed.standing(S.sym); return z ? { state: 'ok', data: z } : { state: isUS(S.sym) || sym(S.sym).sector === 'ETF' ? 'none' : 'load', why: '이 종목은 업종 자료가 없어요. 다른 자료는 종목 정보에 모아 뒀어요.' } }); if (g.state !== 'ok') return no(g.why); const z = g.data; const say2 = { '업종보다 약함': '업종보다 약해요', '업종보다 강함': '업종보다 강해요', '업종과 비슷함': '업종과 비슷해요' }[z.word] ?? josa(z.word, '이에요'); return { t: `${josa(nm, '은')} ${onDay()} ${say2}.\n${z.name} 업종은 ${z.count}개 가운데 ${z.place}위예요.`, note: `${dayWord()} 움직임만 견준 거예요. 사라는 뜻이 아니에요.` } }
    if (inf[0] === '증권사') { const g = await wait(() => M.feed.reports(S.sym)); return g.state === 'ok' ? { t: `증권사 ${g.data.length}곳의 목표가를 띄웠어요.`, kv: g.data.slice(0, 4).map(r => [`${r.house} ${r.opinion}`, money(S.sym, r.target)]), note: '각 증권사의 의견이고, 이 서비스의 의견이 아니에요.' } : no(g.why) }
    return { t: `${nm}의 ${inf[0]} 자료를 종목 정보에 띄웠어요.` };
  }
  if (/주문 ?창|주문 블록/.test(t)) return no('주문 블록은 제가 만지지 않아요.\n켜고 끄는 단추를 직접 눌러 주세요.', { acts: [['on', 'order', isOn('order') ? '주문 블록 끄기' : '주문 블록 켜기']] });
  const b = BLK.find(x => x[1].test(t)); if (b) { if (/내 ?탭/.test(t)) { need(); go.tab('my') } if (off) { if (!isOn(b[0])) return { t: `${NAME[b[0]]} 블록은 꺼져 있어요.` }; go.toggle(b[0], false, true); return { t: `${NAME[b[0]]} 블록을 껐어요.` } } const was = show(b[0]); return was == null ? no('자리가 없어서 넣지 못했어요. 다른 블록을 줄이거나 꺼 주세요.') : was ? { t: `${NAME[b[0]]} 블록은 여기 있어요.` } : { t: `${NAME[b[0]]} 블록을 켰어요.` } }
  if (/얼마|가격|시세|현재가/.test(t) || L.length) { const x = q(), m = times(); touch('chart'); return { t: `${S.linked ? `${josa(nm, '은')} 지금` : `${nm}의 ${dayWord()} 가격은`} ${josa(money(S.sym, x.price), '이에요')}.\n${S.linked ? '어제' : '전날'}보다 ${pct(p())} 움직였어요.`, kv: [['고가', fp(S.sym, x.high)], ['저가', fp(S.sym, x.low)], ['거래대금', isUS(S.sym) && !S.won ? '$' + big(x.value) : big(x.value * (isUS(S.sym) ? fx() : 1)) + '원'], ...(m == null || m < .05 ? [] : [['평소 하루 움직임의', m.toFixed(1) + '배']])] } }
  return no('잘 못 알아들었어요. 다시 말해 주세요.\n이런 말을 알아들어요.', { kv: [['차트', '"일봉으로 바꾸고 20일선 넣어줘"'], ['이유', '"가장 많이 내린 때는?"'], ['자료', '"외국인 수급 어때?"'], ['알림', '"3% 넘게 빠지면 알려줘"']] });
}
/* 내 탭에 차트가 없으면 차트부터 켬 */
const chartOn = () => { if (!isOn('chart')) go.toggle('chart', true, true) };
/* 소식 요약: 제목과 짧은 글만 모으고, 없는 내용은 지어내지 않음 */
async function digest(c, who) {
  const g = await wait(() => M.feed.news(c)), n = who ? `${who}(${sym(c).name})` : sym(c).name; if (g.state !== 'ok' || !g.data.length) return no(g.state === 'ok' ? `${n} 관련 소식을 찾지 못했어요.` : g.why ?? '소식을 불러오는 중이에요. 잠시 뒤에 다시 물어봐 주세요.');
  const L = g.data, by = [...new Set(L.flatMap(x => x.codes))].filter(x => x !== c).slice(0, 3); return { t: `${n} 소식 ${L.length}건이에요.\n${L[0].text || L[0].title}`, kv: L.slice(0, 4).map(x => [x.title, `${x.source}, ${x.when}`]), note: by.length ? `함께 언급된 종목: ${by.map(x => sym(x).name).join(', ')}` : undefined, acts: c === S.sym ? [['info', '뉴스·공시', '모두 보기']] : [['sym', c, `${sym(c).name} 열기`]] };
}
async function versus(a, b) {
  await Promise.all([a, b].map(c => M.feed.load?.(c))); const G = [await wait(() => M.feed.company(a)), await wait(() => M.feed.company(b))], bad = G.find(g => g.state !== 'ok'); if (bad) return no(`두 종목의 회사 자료가 다 있어야 견줄 수 있어요.\n${bad.why}`);
  const R = [a, b].map((c, i) => ({ c, n: sym(c).name, r: ratios(G[i].data, c, q(c).price, REAL ? q(c) : undefined), d: p(c), y: G[i].data })), f = (x, u = '배') => x == null ? '–' : x.toFixed(1) + u, g = z => { const Y = z.y.years, l = Y[Y.length - 1], o = Y[Y.length - 3]; return o?.sales && l.sales ? (Math.sqrt(l.sales / o.sales) - 1) * 100 : null };
  return { t: `${josa(R[0].n, '과')} ${josa(R[1].n, '을')} 견줬어요.\n앞이 ${R[0].n}, 뒤가 ${josa(R[1].n, '이에요')}.`, kv: [[dayWord(), `${pct(R[0].d)} / ${pct(R[1].d)}`], ['PER', `${f(R[0].r.per)} / ${f(R[1].r.per)}`], [R[0].r.evName, `${f(R[0].r.ev)} / ${f(R[1].r.ev)}`], ['영업이익률', `${f(R[0].r.margin, '%')} / ${f(R[1].r.margin, '%')}`], ['매출 성장(1년)', `${f(g(R[0]), '%')} / ${f(g(R[1]), '%')}`]], note: '사실만 견줬어요. 어느 쪽을 사라는 뜻이 아니에요.', acts: [['sym', b === S.sym ? a : b, `${sym(b === S.sym ? a : b).name} 열기`]] };
}
Object.assign(go, { say: t => say({ t }), ask: run });
set('peek'); set(''); undoBar();
