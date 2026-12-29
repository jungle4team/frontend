// 시연 도구: 발표할 때 화면의 상태를 바꾸고 일을 일으켜 보는 칸. 왼쪽 아래의 '시연'으로 열고 닫음. 실제 서비스에는 없음
import { paper, sym, isUS, snap } from '../src/market/index.js';
import { S, A, M, $, q, p, go, josa, pct, span, signed, movesOf, setAccount } from './core.js';
import { linkKis } from './user.js';
import { LOCAL, REAL, TEAM, FILL, BANK, useFeed, useFill } from './real.js';
import { leave } from './onboard.js';
import { say, hear } from './ai.js';
import { drawAccount, ready } from './account.js';
import { openAnalysis, demoState, demoSet, demoConsent, redrawAnalysis } from './analysis.js';
import * as H from './history.js';

const FEED = () => TEAM ? 'team' : REAL ? 'real' : 'sample';
const box = $('#demo'), btn = $('#demoBtn');
const nm = c => sym(c).name, kr = () => isUS(S.sym) ? '005930' : S.sym; // VI와 공시는 국내 종목으로 보여 줌
const inApp = () => { if (S.tab === 'mypage' || S.tab === 'settings') go.tab('home') };
/* 일을 보여 주려면 연결돼 있고 장이 열려 있어야 함. 아니면 먼저 맞춰 둠 */
function live() { if (!S.linked) linkKis(true); if (M.feed.play.shut || M.feed.play.cut) M.feed.pretend({ shut: false, cut: false, now: true }); inApp() }

/* ───────── 내 계좌에 든 것의 개수. 처음 예시를 먼저 쓰고, 모자라면 만들어 붙임 ───────── */
const full = () => paper.withDemo(paper.startAccount());
const MORE = ['005380', '000270', '055550', '068270', '012450', '042660', '034020', '096770'], CODES = [...MORE, '000660', '035420', '105560', '000100'];
const HELD = ['005930', '000660', '035420', 'NVDA', '373220', '035720', '105560', '033780', '017670', '015760', '000100', '900001', ...MORE]; // 담는 순서
const isRsv = o => !!o.when && (o.state === '예약' || o.state === '만료'), isOrd = o => o.day === paper.today() && !isRsv(o);
const at = i => `${String(9 + i % 6).padStart(2, '0')}:${String(5 + i * 7 % 50).padStart(2, '0')}:12`;
const MAX = { hold: 20, rsv: 12, ord: 11 }, NAME = { hold: '보유 종목', rsv: '예약 주문', ord: '오늘 주문' };
const now = () => ({ off: A.now.stopped, ana: demoState(), hold: Object.keys(A.now.holdings).length, rsv: A.now.orders.filter(isRsv).length, ord: A.now.orders.filter(isOrd).length });
const holds = n => {
  const base = full().holdings;
  return Object.fromEntries(HELD.slice(0, n).map(c => [c, A.now.holdings[c] ?? base[c] ?? { qty: Math.max(1, Math.round(7e5 / q(c).price)), avg: snap(c, q(c).price * (.92 + +c % 17 / 100)) }]));
};
const books = (n, has) => {
  const L = full().orders.filter(o => isRsv(o) && (o.side === 'buy' || has[o.code]));
  for (let i = 0; L.length < n; i++) { const c = CODES[i % CODES.length], price = snap(c, q(c).price * (.97 - i * .004)), qty = Math.max(1, Math.round(4e5 / price)); L.push({ id: 2001 + i, code: c, side: 'buy', kind: '예약 주문', tif: '없음', price, qty, left: qty, state: '예약', day: paper.dayAgo(1 + i % 4), time: at(i), fills: [], when: { op: '이하', price }, until: paper.dayAfter(paper.today(), 8 + i) }) }
  return L.slice(0, n);
};
const deals = n => {
  const L = full().orders.filter(isOrd), first = [1, 1003, 4, 1002, 1004, 3, 1001]; L.sort((a, b) => first.indexOf(a.id) - first.indexOf(b.id)); // 적게 넣어도 체결, 미체결, 거절이 골고루 보이게
  for (let i = 0; L.length < n; i++) { const c = CODES[i % CODES.length], price = q(c).price, qty = Math.max(1, Math.round(3e5 / price)), time = at(i + 2); L.push({ id: 3001 + i, code: c, side: 'buy', kind: '지정가', tif: '없음', price, qty, left: 0, state: '체결', day: paper.today(), time, fee: paper.feeOf(c, price * qty, 'buy'), fills: [{ price, qty, time, day: paper.today() }] }) }
  return L.slice(0, n);
};
/* 바뀐 계좌를 모든 화면에 다시 그림 */
function refresh() { go.follow(); go.levels(); go.redraw('order', 'book', 'watch', 'acct'); drawAccount(true); redrawAnalysis() }
/* 개수는 내 계좌의 잔고·주문에서 보여야 하므로 그리로 감. 보유 종목은 분석 탭에도 보이므로(stay) 거기 있으면 그대로 둠 */
function shown(stay) { refresh(); if (S.tab !== 'my' && !(S.tab === 'account' && (stay || S.acct === 'bal'))) { go.acct('bal'); drawAccount(true) } if (!A.now.seeded) ready().then(redrawAnalysis); draw() }
function count(k, n) {
  live(); n = Math.max(0, Math.min(MAX[k], n)); const a = A.now;
  if (k === 'hold') { const holdings = holds(n); setAccount({ ...a, holdings, orders: a.orders.filter(o => holdings[o.code] || o.side === 'buy' || !(o.state === '예약' || o.state === '대기')) }) } // 없어진 종목을 팔려던 주문도 같이 없앰
  else setAccount({ ...a, orders: k === 'rsv' ? [...a.orders.filter(o => !isRsv(o)), ...books(n, a.holdings)] : [...deals(n), ...a.orders.filter(o => !isOrd(o))] });
  shown(k === 'hold');
}
function preset(k) {
  live(); const a = full(), some = k === '조금';
  if (k === '비움') setAccount({ ...a, holdings: {}, orders: [], seeded: true });
  else { const holdings = some ? Object.fromEntries(HELD.slice(0, 2).map(c => [c, a.holdings[c]])) : a.holdings, past = a.orders.filter(o => !isRsv(o) && !isOrd(o) && (!some || holdings[o.code])); setAccount({ ...a, holdings, orders: some ? [...deals(2), ...books(1, holdings), ...past] : a.orders }) }
  shown(true);
}

/* ───────── 일어난 일 ───────── */
const tell = (kind, c, t, acts) => { go.note(kind, t.split('\n')[0], c, undefined, acts.find(a => a[0] === 'ana')?.[1]); say({ t, acts }) }; // 노치가 먼저 말하고 알림함에도 남김. 분석 탭으로 가는 알림은 알림함에서 눌러도 그 칸이 열림
const seeFiling = ['ask', '공시 보여줘', '공시 보기'], toAcct = t => ['acct', 'bal', t], seeReason = t => ['ana', 'port:why', t];
const active = () => A.now.orders.find(o => o.state === '예약' && !o.hold && !isUS(o.code));
/* 녹화해 둔 급락 시세를 차례로 재생함. 끝나면 '급락 점검'을 열어 볼지 물음 */
const TAPE = [-.7, -1.2, -.4, -1.5, .5, -1.4, -.9, -1.1];
let playing = false;
async function crash() {
  if (playing) return; playing = true;
  const c = !isUS(S.sym) && A.now.holdings[S.sym] ? S.sym : '005930'; if (S.sym !== c) await go.sym(c);
  let i = 0; const step = () => { if (i < TAPE.length) return M.feed.jump(c, TAPE[i++], () => setTimeout(step, 250)); playing = false; tell('급락', c, `${josa(nm(c), '이')} ${pct(p(c))}까지 빠졌어요.\n급락 점검을 열어 볼까요?`, [['ask', '급락 점검 열어 줘', '급락 점검 열기']]) };
  step();
}
const HAPPEN = {
  '+3% 급등': () => M.feed.jump(S.sym, 3),
  '−3% 급락': () => M.feed.jump(S.sym, -3),
  '급락 장면 재생': () => crash(),
  'VI 발동': async () => { const c = kr(), on = !sym(c).vi; if (S.sym !== c) await go.sym(c); M.feed.pretend({ vi: [c, on] }); go.redraw('order', 'watch', 'book'); go.look(); go.note('VI', on ? `${nm(c)} VI가 발동했어요. 2분 동안 모아서 체결해요` : `${nm(c)} VI가 풀렸어요`, c) },
  '예약 조건 충족': async () => {
    if (A.now.stopped) setAccount({ ...A.now, stopped: false }); if (!active()) count('rsv', Math.max(1, now().rsv)); const o = active(); if (!o) return;
    inApp(); if (S.tab === 'account' || S.tab === 'home') go.tab('stock'); if (S.sym !== o.code) await go.sym(o.code); M.feed.jump(o.code, (o.when.price / q(o.code).price - 1) * 100);
  },
  '미체결 체결': async () => { let o = A.now.orders.find(x => x.state === '대기' && !x.pending); if (!o) { count('ord', Math.max(2, now().ord)); o = A.now.orders.find(x => x.state === '대기') } if (!o) return; if (S.tab === 'account' || S.tab === 'home') go.tab('stock'); if (S.sym !== o.code) await go.sym(o.code); M.feed.jump(o.code, (o.price / q(o.code).price - 1) * 100) },
  'HTS에서 체결': () => {
    const c = S.sym, x = q(c), qty = isUS(c) ? 1 : 3, id = Math.max(3999, ...A.now.orders.map(o => o.id)) + 1;
    const o = { id, code: c, side: 'buy', kind: '지정가', tif: '없음', price: x.price, qty, left: qty, state: '대기', day: paper.today(), time: paper.nowTime(), fills: [], from: '외부' };
    setAccount(paper.onPrice({ ...A.now, orders: [o, ...A.now.orders] }, c, x, null)); go.note('체결', `증권사 HTS에서 ${nm(c)} 매수 ${qty}주가 체결됐어요`, c); go.levels(); go.redraw('order', 'watch', 'acct'); drawAccount(true);
  },
  '손실 한도 도달': () => { const hit = A.now.loss < A.now.limits.loss; setAccount({ ...A.now, loss: hit ? A.now.limits.loss : 0 }); go.note('한도', hit ? '오늘 손실 한도에 닿았어요. 새로 살 수 없고, 가진 주식은 팔 수 있어요' : '손실 한도를 처음 값으로 되돌렸어요'); go.redraw('order'); drawAccount(true) },
  '새 기사': () => { const c = S.sym, g = M.feed.news(c), n = g.state === 'ok' && (g.data.find(x => x.kind === '기사') ?? g.data[0]); tell('기사', c, `${nm(c)} 새 기사가 나왔어요.\n${n?.title ?? ''}`, [['ask', '뉴스 보여줘', '기사 보기']]) },
  '새 공시': async () => { const c = kr(); if (S.sym !== c) await go.sym(c); tell('공시', c, `${nm(c)} 새 공시가 나왔어요.\n자기주식 취득 결정`, [seeFiling]) },
  '산 이유와 이어진 소식': async () => { const c = Object.keys(A.now.memos).find(x => A.now.holdings[x]); if (!c) return say({ t: '적어 둔 구매 이유가 없어요.\n내 계좌의 포트폴리오 점검에서 먼저 적어 주세요.', acts: [seeReason('적으러 가기')] }); if (S.sym !== c) await go.sym(c); tell('구매 이유', c, `${josa(nm(c), '을')} 산 이유와 이어진 소식이 나왔어요.\n적어 둔 이유: ${A.now.memos[c]}`, [seeFiling, seeReason('점검 보기')]) },
  '밤사이 공시로 예약 보류': async () => { if (!active()) count('rsv', Math.max(1, now().rsv)); const o = active(); if (!o) return; if (S.sym !== o.code) await go.sym(o.code); setAccount(paper.pause(A.now, o.id, true)); go.levels(); go.redraw('order'); drawAccount(true); tell('공시', o.code, `밤사이 ${nm(o.code)} 공시가 나와서 예약 주문 1건을 멈춰 뒀어요.\n확인한 뒤에 직접 켜 주세요.`, [seeFiling, toAcct('예약 보기')]) },
};

/* ───────── 노치 AI ───────── */
const NOTCH = {
  '듣는 중': () => hear(), '찾는 중': () => hear('', '찾아보고 있어요'),
  '먼저 말 걸기': () => { const m = movesOf().at(-1); if (!m) return; say({ t: `${josa(nm(S.sym), '이')} ${span(m.from, m.to)}에 ${pct(m.pct, 1)} 움직였어요.\n${m.title}`, acts: [['ev', m.id, '이유 보기']] }) },
};
const TALK = ['지지선이랑 저항선 그려 줘', '큰 흐름만 보여 줘', '종가 기준으로 바꿔 줘', '볼린저밴드 그려 줘', '가장 많이 오른 때는 왜 올랐어?', '급락 점검 열어 줘', '내 종목 중 5일 동안 외국인이 판 것', '3% 넘게 빠지면 알려 줘', '내 계좌 오늘 어때?', '삼성전자 열 주 사 줘'];

/* ───────── 계좌 분석: 계좌 모양, 투자 성향, 산 이유의 판정, 행동 기록, 리포트 발행 ───────── */
const SHAPE = { '한 곳에 몰림': { '000660': 51, '005930': 21, '035420': 2, '900001': 30 }, '고르게 나눔': { '005930': 14, '105560': 10, '017670': 18, '015760': 35, '033780': 8, '000100': 8, '005380': 4, '035420': 5, '373220': 3 } };
const WHO = [['hunter', '이슈 사냥꾼'], ['patient', '오래 기다림'], ['dividend', '배당 모으기'], ['careful', '살피며 고름']];
const ASKS = ['이번 달 얼마 벌었어?', '가장 많이 잃은 종목은?', '반도체 20% 빠지면?', '내 포트폴리오 점검해 줘', '삼성전자 산 이유 아직 맞아?', '내 투자 성향 알려 줘'];
/* 분석 탭의 그 칸을 보여 줌. 지난 체결이 붙은 뒤에 열어야 리포트와 성향이 맞음 */
const view = async (tab, part) => { inApp(); await ready(); openAnalysis(tab, { part }) };
function shape(v) {
  const a = full(); // 처음 예시에서 시작하고, 고른 모양이면 보유 종목만 바꿈
  if (SHAPE[v]) {
    a.holdings = Object.fromEntries(Object.entries(SHAPE[v]).map(([c, qty]) => [c, { qty, avg: a.holdings[c]?.avg ?? snap(c, q(c).price * (.92 + +c % 17 / 100)) }]));
    a.orders = a.orders.filter(o => a.holdings[o.code] || o.side === 'buy' || !(o.state === '예약' || o.state === '대기'));
  }
  setAccount(a); refresh(); view('port');
}
/* 한빛테크(지어낸 회사)를 산 이유: 유지(뒤집히기 전)와 사라짐. 사라짐은 일이 일어난 것이라 알림이 옴 */
function reasonCase(calm) {
  const a = A.now, c = '900001';
  if (!a.holdings[c] || !a.memos[c]) { const base = full(); setAccount({ ...a, holdings: { ...a.holdings, [c]: a.holdings[c] ?? base.holdings[c] }, memos: { ...a.memos, [c]: a.memos[c] ?? base.memos[c] }, why: { ...a.why, [c]: a.why?.[c] ?? base.why[c] } }) }
  demoSet({ calm }); refresh();
  if (calm) view('port', 'why');
  else tell('구매 이유', c, '한빛테크를 산 이유의 전제가 바뀌었어요.\n신규 시설투자 계획 철회 공시가 나왔어요.', [seeReason('점검 보기')]);
}
async function publish() {
  inApp(); await ready(); const p = H.periods('week').list.at(-1); if (!p) return say({ t: '아직 발행할 리포트가 없어요.\n체결이 생기면 기간이 끝난 뒤에 만들어져요.' });
  const s = H.stats(p.start, p.last);
  tell('리포트', undefined, `${H.label(p)} 리포트가 나왔어요.\n확정 손익 ${signed(s.confirmed)}원, 체결 ${s.count}건이에요.`, [['ana', `report::week:${p.key}`, '리포트 보기']]);
}
function analysis(x, v) {
  live();
  if (x === 'shape') shape(v);
  else if (x === 'who') { demoSet({ who: v }); const d = demoState(); if (!d.consent || d.cleared) demoConsent(true); view('log') }
  else if (x === 'why') reasonCase(v === 'calm');
  else if (x === 'consent') { demoConsent(v === 'on'); view('log') }
  else if (x === 'publish') publish();
  else hear(v);
  draw();
}

/* ───────── 칸 ───────── */
const SCREEN = { login: '로그인', join: '가입', off: '연결 전', on: '연결됨' }, MARKET = { open: '장중', shut: '장 마감', cut: '시세 끊김' };
const chips = (x, L, on) => `<div class="dm-row">${L.map(([v, t]) => `<button data-x="${x}" data-v="${v}"${on === undefined ? '' : ` aria-pressed="${v === on}"`}>${t}</button>`).join('')}</div>`, same = L => L.map(t => [t, t]);
let sure = false, seen = ''; // sure: '처음부터 다시'를 한 번 눌렀는지, seen: 지금 칸에 적힌 개수와 자동 실행
setInterval(() => { if (!box.hidden && seen !== JSON.stringify(now())) draw() }, 500); // 체결되거나 화면에서 직접 바꾼 개수도 따라감
function draw() {
  if (box.hidden) return; const n = now(); seen = JSON.stringify(n); const y = box.scrollTop, f = document.activeElement?.closest('#demo') ? [document.activeElement.dataset.x, document.activeElement.dataset.v] : null;
  const feed = LOCAL ? `<h3>시세와 계좌</h3>${chips('feed', [['team', '팀 백엔드'], ['real', '내 키로 직접'], ['sample', '예시']], FEED())}${TEAM ? `<h3>백엔드에 아직 없는 자료 (순위, 지수, 뉴스, 재무, 수급)</h3>${chips('fill', [['on', '내 키로 채우기'], ['off', '준비 중으로 두기']], FILL ? 'on' : 'off')}` : ''}` : '';
  if (REAL) { box.innerHTML = `<h2><b>시연 도구</b><span class="meta"></span><button data-x="close">닫기</button></h2>${feed}<p class="sub">${BANK.ready ? `지금은 ${TEAM ? '팀 백엔드로 받는' : '한국투자증권의'} 실제 시세와 내 계좌(${BANK.account})예요. 주문을 넣으면 진짜로 나가요.` : TEAM ? `지금은 팀 백엔드에 연결돼 있어요. ${BANK.why}` : `지금은 한국투자증권의 실제 시세예요. ${BANK.why}`}</p><p class="sub">급등락, 체결, 공시 같은 일을 만들어 보려면 예시로 바꿔 주세요.</p>`; return }
  box.innerHTML = `<h2><b>시연 도구</b><span class="meta"></span><button data-x="close">닫기</button></h2><p class="sub">발표할 때만 써요. 실제 서비스에는 없어요. 시세, 잔고, 공시, 기사는 모두 지어낸 예시예요.</p>${feed}
<h3>화면</h3>${chips('screen', Object.entries(SCREEN), S.linked ? 'on' : 'off')}
<h3>장 상태</h3>${chips('market', Object.entries(MARKET), !S.linked ? '' : M.feed.play.cut ? 'cut' : M.feed.play.shut ? 'shut' : 'open')}
<h3>자동 실행 (예약 주문과 알림)</h3><div class="dm-row">${[['unstop', '켜짐', !A.now.stopped], ['stop', '멈춤', A.now.stopped]].map(([act, t, on]) => `<button ${on ? '' : `data-act="${act}"`} aria-pressed="${on}"${S.linked ? '' : ' disabled'}>${t}</button>`).join('')}</div>
<h3>내 계좌</h3>${Object.keys(MAX).map(k => `<div class="dm-n"><span>${NAME[k]}</span><button data-x="less" data-v="${k}" aria-label="${NAME[k]} 줄이기" ${n[k] ? '' : 'disabled'}>−</button><b>${n[k]}</b><button data-x="more" data-v="${k}" aria-label="${NAME[k]} 늘리기" ${n[k] < MAX[k] ? '' : 'disabled'}>+</button></div>`).join('')}${chips('preset', same(['비움', '조금', '가득']))}
<div class="dm-sec" id="dmAna"><h3>계좌 분석</h3><p class="dm-k">계좌 모양</p>${chips('shape', same([...Object.keys(SHAPE), '처음 예시']))}<p class="dm-k">투자 성향 (행동 로그)</p>${chips('who', WHO, n.ana.who)}<p class="dm-k">한빛테크를 산 이유 (사라짐을 누르면 알림)</p>${chips('why', [['calm', '유지'], ['gone', '사라짐']], n.ana.calm ? 'calm' : 'gone')}<p class="dm-k">행동 기록</p>${chips('consent', [['on', '동의함'], ['off', '동의 전']], n.ana.consent ? 'on' : 'off')}<p class="dm-k">성과 리포트</p>${chips('publish', [['week', '새 리포트 발행']])}<p class="dm-k">AI에게 묻기</p>${chips('ask', same(ASKS))}</div>
<h3>일어난 일</h3>${chips('happen', same(Object.keys(HAPPEN)))}
<h3>노치 AI</h3>${chips('notch', same(Object.keys(NOTCH)))}<h3>말한 것처럼 보여 주기</h3>${chips('talk', same(TALK))}
<button class="dm-reset" data-x="reset">${sure ? '한 번 더 누르면 모두 지워요' : '처음부터 다시'}</button>`;
  box.scrollTop = y; if (f) [...box.querySelectorAll('button')].find(b => b.dataset.x === f[0] && b.dataset.v === f[1])?.focus({ preventScroll: true });
}
export function openDemo(on = box.hidden) { box.hidden = !on; btn.setAttribute('aria-expanded', on); sure = false; draw(); if (on && S.tab === 'account' && S.acct !== 'bal') box.scrollTop = $('#dmAna')?.offsetTop ?? 0 } // 분석 탭에서 열면 그 칸부터 보임
btn.addEventListener('click', () => openDemo());
box.addEventListener('click', e => {
  const b = e.target.closest('[data-x]'); if (!b || b.disabled) return; const { x, v } = b.dataset; if (x !== 'reset') sure = false;
  if (x === 'close') { openDemo(false); btn.focus() }
  else if (x === 'fill') { if ((v === 'on') !== FILL) useFill(v === 'on') }
  else if (x === 'feed') { if (v !== FEED()) useFeed(v) }
  else if (x === 'screen') { if (v === 'login' || v === 'join') { openDemo(false); leave(v === 'join' ? 'terms' : 'land') } else { linkKis(v === 'on'); inApp(); draw() } }
  else if (x === 'market') { if (!S.linked) linkKis(true); M.feed.pretend({ shut: v === 'shut', cut: v === 'cut' }); go.state(); go.redraw('order'); draw() }
  else if (x === 'less' || x === 'more') count(v, now()[v] + (x === 'more' ? 1 : -1));
  else if (x === 'preset') preset(v);
  else if (['shape', 'who', 'why', 'consent', 'publish', 'ask'].includes(x)) analysis(x, v);
  else if (x === 'happen') { live(); HAPPEN[v](); draw() }
  else if (x === 'notch') { inApp(); NOTCH[v]() }
  else if (x === 'talk') { inApp(); hear(v) }
  else if (x === 'reset') { if (!sure) { sure = true; return draw() } for (const k of Object.keys(localStorage)) if (k.startsWith('draft4-')) localStorage.removeItem(k); history.replaceState(null, '', location.pathname + location.search); location.reload() }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden && box.contains(document.activeElement)) { openDemo(false); btn.focus() } });
