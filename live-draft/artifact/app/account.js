// 내 계좌: 요약 줄, 보유 종목, 예약 주문, 주문 내역. 바뀐 글자만 고쳐 그림.
// 총자산 흐름, 움직인 이유, 확정 손익, 배당은 화면에 늘어놓지 않고 AI 노치가 물으면 답함 (아래쪽에서 내보내는 것)
// 주문을 바꾸는 칸과 단추에는 data-agent="off-limits"를 붙여서 사람이 직접 누른 것만 받음 (main.js의 guard)
import { paper, sym, isUS } from '../src/market/index.js';
import { settlement, stuck } from './bank.js';
import { S, A, M, cv, esc, won, pct, cls, signed, uk, fp, q, p, fx, worth, setAccount, go, times, ACCT, REAL, TEAM, DAY, daysOf, movesOf, ms, md, josa, load, pageNow } from './core.js';
import { morph, isOn, toggle, showSym } from './layout.js';
import { cancelOrders, form } from './order.js';

const V = { sort: '비중', dir: -1, kind: '전체', period: '오늘', memo: null, msg: '', at: null };
const PERIOD = { 오늘: 0, '1주': 7, '1개월': 31, '3개월': 92 };
const rate = c => isUS(c) ? fx() : 1; // 미국 종목은 지금 환율로 원으로 바꿈
const usd = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wons = v => signed(v) + '원';
const dateOf = t => new Date(t).toISOString().slice(0, 10);
const ago = n => dateOf(Date.parse(paper.today()) - n * DAY); // 오늘에서 n일 전 날짜
const side = o => `<b class="${o.side === 'buy' ? 'up' : 'dn'}">${o.side === 'buy' ? '매수' : '매도'}</b>`;
const link = c => `<button class="nm" data-a="go" data-v="${c}">${esc(sym(c).name)}</button>`;
const head = (t, meta = '') => `<h2><b>${t}</b><span class="meta">${meta}</span></h2>`;
const none = t => `<p class="none">${t}</p>`;
const rows = () => Object.entries(A.now.holdings).map(([c, h]) => {
  const x = q(c), now = x.price || h.avg, value = h.qty * now * rate(c), cost = h.qty * h.avg * rate(c);
  return { c, h, x, value, cost, gain: value - cost, ratio: (now / h.avg - 1) * 100, day: x.price ? h.qty * (x.price - x.prev) * rate(c) : 0 };
});

/* ───────── 요약 ───────── */
function sum() {
  const R = rows(), a = A.now, value = R.reduce((s, r) => s + r.value, 0), cost = R.reduce((s, r) => s + r.cost, 0), gain = value - cost;
  const item = (label, v, small, c = '') => `<div><span class="sub">${label}</span><b class="${c}">${v}</b><small class="${c || 'sub'}">${small}</small></div>`;
  return `<div class="kpis"><div class="total"><span class="sub">총자산</span><b>${won(worth())}원</b><small class="sub">${ACCT}, 주식과 현금</small></div>`
    + item('평가 손익', wons(gain), cost ? pct(gain / cost * 100) : '–', cls(gain))
    + item('평가 금액', won(value) + '원', `${R.length}종목`)
    + (TEAM ? item('예수금', won(a.cash) + '원', '이틀 뒤 정산까지 반영') : item('원화 주문 가능', won(paper.freeCash(a, '005930')) + '원', `예수금 ${won(a.cash)}원`)
    + item('달러 예수금', usd(a.usd), `약 ${won(a.usd * fx())}원, 1달러 ${won(fx())}원`))
    + '</div>';
}

/* ───────── 보유 종목 ───────── */
/* 누르면 그 열의 값으로 정렬하는 제목. 다시 누르면 거꾸로 */
const SORT = { 오늘: r => r.x.price ? p(r.c) : 0, '평가 손익': r => r.gain, 수익률: r => r.ratio, 비중: r => r.value };
const COLS = ['종목', '수량', '평균가', '현재가', '오늘', '평가 손익', '수익률', '비중', '구매 이유'];
const th = t => {
  if (!SORT[t]) return `<th>${t}</th>`;
  const on = V.sort === t, up = on && V.dir > 0;
  return `<th aria-sort="${on ? (up ? 'ascending' : 'descending') : 'none'}"><button data-a="sort" data-v="${t}" title="${t} 순으로 정렬">${t}<i>${up ? '▲' : '▼'}</i></button></th>`;
};
function hold() {
  const total = worth(), limit = A.now.limits.weight, R = rows().sort((a, b) => (SORT[V.sort](a) - SORT[V.sort](b)) * V.dir);
  const T = head('보유 종목', `${R.length}종목, 이익 ${R.filter(r => r.gain > 0).length}, 손실 ${R.filter(r => r.gain < 0).length}`);
  return T + `<div class="list">${!R.length ? '<div class="void">가진 종목이 없어요</div>' : `<table class="tb hl"><tr>${COLS.map(th).join('')}</tr>${R.map(r => {
    const w = total ? r.value / total * 100 : 0, memo = A.now.memos[r.c], open = V.memo === r.c;
    return `<tr><td>${link(r.c)}${isUS(r.c) ? '<em>미국</em>' : ''}</td><td>${won(r.h.qty)}</td><td>${fp(r.c, r.h.avg)}</td><td>${fp(r.c, r.x.price)}</td><td class="${cls(p(r.c))}">${r.x.price ? pct(p(r.c)) : '–'}</td><td class="${cls(r.gain)}">${wons(r.gain)}</td><td class="${cls(r.gain)}">${pct(r.ratio)}</td><td class="${w > limit ? 'hi' : ''}" title="${w > limit ? `내 기준 ${limit}%를 넘었어요` : ''}"><span class="wbar"><i style="width:${Math.min(100, w).toFixed(1)}%"></i></span><span class="pc">${w.toFixed(0)}%</span></td><td><button class="memo${memo ? '' : ' sub'}" data-a="memo" data-v="${r.c}" aria-expanded="${open}" title="${esc(memo ?? '')}">${memo ? esc(memo) : '+ 적기'}</button></td></tr>`
      + (open ? `<tr class="ed"><td colspan="${COLS.length}"><textarea data-a="memoText" data-v="${r.c}" rows="2" maxlength="300" placeholder="왜 샀는지 적어 두면 나중에 그 이유가 아직 맞는지 돌아볼 수 있어요">${esc(memo ?? '')}</textarea><small class="sub">Enter로 저장, Shift+Enter로 줄바꿈</small></td></tr>` : '');
  }).join('')}</table>`}</div>`;
}

/* ───────── 예약 주문과 주문 내역 ───────── */
const KIND = { 전체: () => true, 체결: o => o.fills.length > 0, 미체결: o => o.state === '대기' || o.state === '확인 중', 거부: o => o.state === '거절' || o.state === '접수 안 됨' };
const path = o => o.from ?? (o.when ? '예약' : '앱');
const waiting = o => o.state === '확인 중' || !!o.pending;
/* 끝난 예약은 일주일 동안 예약 주문에 보여 줌 */
const reserved = o => !!o.when && (o.state === '예약' || (o.state === '만료' && o.until >= ago(7)) || (o.state === '확인 중' && o.kind === '예약 주문'));
function reserveRow(o) {
  const over = o.state === '만료', stopped = A.now.stopped;
  const tag = over ? '끝남' : waiting(o) ? '확인 중' : o.hold ? '멈춤' : stopped ? '자동 실행 멈춤' : '지켜보는 중';
  return `<li${o.hold || over ? ' class="off"' : ''}><span class="l1">${side(o)} ${link(o.code)}<small class="sub">${tag}</small></span><span class="l2"><span>${fp(o.code, o.when.price)} ${josa(o.when.op, '이')} 되면 ${fp(o.code, o.price)}에 ${won(o.left)}주</span></span><span class="l2"><span>${o.until ? md(Date.parse(o.until)) + '까지' : ''}</span>`
    + (waiting(o) ? '' : over ? `<span class="bt"><button data-a="forget" data-v="${o.id}">지우기</button></span>` : `<span class="bt"><button data-a="${o.hold ? 'resume' : 'pause'}" data-v="${o.id}">${o.hold ? '켜기' : '멈추기'}</button><button data-a="cancel" data-v="${o.id}">취소</button></span>`) + '</span></li>';
}
function rsv() {
  const a = A.now, R = a.orders.filter(reserved), n = R.filter(o => o.state === '예약' && !o.hold && !a.stopped).length;
  return head('예약 주문', `<span role="status">${V.at === 'rsv' && V.msg ? V.msg : R.length ? `${n}건 지켜보는 중` : ''}</span>`)
    + '<p class="lim sub">정한 가격이 되면 지정가 주문을 자동으로 넣어요.</p>'
    + (R.length ? `<ul class="ords list">${R.map(reserveRow).join('')}</ul>` : '<div class="void">걸어 둔 예약이 없어요</div>')
    + '<button class="line" data-a="newRsv">+ 예약 주문 걸기</button>';
}
/* 주문 하나의 정산. 확정된 것과 잠정치를 나눠 적고, 백엔드가 모르는 값은 미확인으로 둠 */
const NOSETTLE = { NO_FILL: '체결된 수량이 없어서 정산할 것이 없어요.', OUT_OF_RANGE: '석 달이 지난 주문이라 조회할 수 없어요.', AMBIGUOUS: '같은 종목의 다른 주문과 비용이 합쳐져 있어서 이 주문의 몫을 정할 수 없어요.', MISMATCH: '한투 자료와 주문 기록이 서로 달라서 금액을 보여 주지 않아요.' };
function settleView(o) {
  const g = settlement(o, () => drawAccount(true)); if (g.state === 'load') return '정산 내역을 확인하고 있어요'; if (g.state === 'fail') return esc(g.why);
  const d = g.data; if (NOSETTLE[d.status]) return NOSETTLE[d.status]; const wait = d.status === 'PENDING', w = v => v == null ? '미확인' : won(v) + '원', s = v => v == null ? '미확인' : signed(v) + '원';
  const x = wait ? d.observed?.order ?? { filledAmountKrw: d.filledAmountKrw } : { filledAmountKrw: d.filledAmountKrw, feeKrw: d.matchedFeeKrw, taxKrw: d.matchedTaxKrw, cashAmountKrw: d.cashAmountKrw }, r = wait ? d.observed?.roundTrip : d.roundTrip, sure = /^MATCHED/.test(r?.profitStatus ?? '');
  const rows = [['체결금액', w(x.filledAmountKrw)], ['수수료', w(x.feeKrw)], ['세금', w(x.taxKrw)], [d.side === 'BUY' ? '낸 금액' : '받은 금액', w(x.cashAmountKrw)], ...(r ? [['매매손익(비용 뺌)', s(r.netProfitKrw)]] : [])];
  const say = wait ? d.pendingMessage ?? '한투 자료를 기다리고 있어요.' : d.status === 'PARTIAL' ? '확인된 값만 보여 줘요.' : d.timing === 'RECHECKED' ? `결제일(${md(Date.parse(d.settlementDay))}) 뒤에 다시 확인한 금액이에요.` : '결제 전에 조회한 금액이라 바뀔 수 있어요.';
  return `<b>${wait ? '잠정' : d.status === 'PARTIAL' ? '일부 확인' : '확인'}</b> ${rows.map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('')}<small>${esc(say)}${r && !sure ? ' 손익은 매입 기준이 확인되지 않아 참고용이에요.' : ''}</small>`;
}
function orderRow(o) {
  const got = o.fills.reduce((s, f) => s + f.qty, 0);
  const state = o.pending ? (o.pending.what === 'cancel' ? '취소 확인 중' : '고치기 확인 중') : o.state === '대기' ? '미체결' : o.state;
  const qty = got && got < o.qty ? `${won(got)}/${won(o.qty)}주 체결` : `${won(o.qty)}주`;
  return `<tr><td class="sub">${V.period === '오늘' ? o.time.slice(0, 5) : ms(Date.parse(o.day))}</td><td>${side(o)} ${link(o.code)}</td><td>${qty}, ${o.kind === '시장가' && !got ? '시장가' : fp(o.code, o.price)}</td>`
    + `<td><em class="${KIND.거부(o) || waiting(o) ? 'w' : ''}">${state}</em>${o.state === '대기' && !o.pending ? stuck(o) ? `<small class="sub" title="${esc(stuck(o))}">${o.venue === 'NXT' || !o.mine ? '한투 앱에서 취소' : '취소 대기'}</small>` : `<button class="cx" data-a="cancel" data-v="${o.id}">취소</button>` : ''}${o.lid && got ? `<button class="cx" data-a="settle" data-v="${o.id}" aria-expanded="${V.settle === o.id}">정산</button>` : ''}</td><td class="sub">${path(o)}</td></tr>`
    + (V.settle === o.id ? `<tr class="rsn settle"><td></td><td colspan="4">${settleView(o)}</td></tr>` : '')
    + (o.why ? `<tr class="rsn"><td></td><td colspan="4">${esc(o.why)}</td></tr>` : '');
}
function ord() {
  const a = A.now, today = paper.today(), from = ago(PERIOD[V.period]);
  const T = a.orders.filter(o => o.day >= from && o.day <= today && !reserved(o)), L = T.filter(KIND[V.kind]).sort((x, y) => (y.day + y.time).localeCompare(x.day + x.time));
  return head('주문 내역', `<select data-a="period" aria-label="기간">${Object.keys(PERIOD).map(x => `<option${x === V.period ? ' selected' : ''}>${x}</option>`).join('')}</select>`)
    + (TEAM ? '' : `<p class="lim sub">오늘 주문 ${paper.usedCount(a)} / ${a.limits.count}번, 손실 한도 ${won(Math.max(0, a.limits.loss - a.loss))}원 남음. 한도에 닿아도 가진 주식은 팔 수 있어요.</p>`)
    + `<div class="acct-row"><span class="tx" role="group" aria-label="주문 상태">${Object.keys(KIND).map(k => `<button data-a="kind" data-v="${k}" aria-pressed="${k === V.kind}">${k} ${T.filter(KIND[k]).length}</button>`).join('')}</span><span class="said" role="status">${V.at === 'ord' ? V.msg : ''}</span></div>`
    + (L.length ? `<div class="list"><table class="tb ot"><tr><th>${V.period === '오늘' ? '시각' : '날짜'}</th><th>종목</th><th>수량, 가격</th><th>상태</th><th>경로</th></tr>${L.map(orderRow).join('')}</table></div>`
      : `<div class="void">${V.kind !== '전체' ? '해당하는 주문이 없어요.' : V.period === '오늘' ? '오늘 낸 주문이 없어요.' : '이 기간에 낸 주문이 없어요.'}</div>`);
}

/* 포트폴리오 점검의 비중 조정에서 만든 초안. 주문이 아니고, 주문 칸에 담아 사람이 직접 넣어야 함. 초안이 있을 때만 보임 */
function draft() {
  return head('주문 초안', '아직 주문이 아니에요') + `<ul class="ords">${(A.now.drafts ?? []).map(d => `<li><span class="l1">${side(d)} ${link(d.code)}<small class="sub">${won(d.qty)}주, 만들 때 가격 ${fp(d.code, d.price)}</small></span><span class="bt"><button data-a="useDraft" data-v="${d.id}">주문 칸에 담기</button><button data-a="dropDraft" data-v="${d.id}">지우기</button></span></li>`).join('')}</ul>`;
}

/* ───────── 화면 ───────── */
const PANELS = [['sum', '요약'], ['draft', '주문 초안', true], ['hold', '보유 종목'], ['rsv', '예약 주문', true], ['ord', '주문 내역', true]].filter(x => !TEAM || x[0] !== 'rsv'); // 예약 주문은 백엔드에 아직 없음
const DRAW = { sum, draft, hold, rsv, ord };
/* 내 탭의 블록. 내 계좌 화면의 칸과 같은 내용이고, 정렬과 기간처럼 고른 값도 함께 씀 */
const OWN = { acSum: 'sum', acHold: 'hold', acRsv: 'rsv', acOrd: 'ord' };
export const BLOCK = Object.fromEntries(Object.entries(OWN).map(([k, p]) => [k, () => `<section class="pn" data-p="${p}">${DRAW[p]()}</section>`]));
let el = null; const cell = {};
function build() {
  el = document.createElement('div'); el.className = `acct-page${TEAM ? ' team' : ''}`; el.hidden = true;
  el.innerHTML = PANELS.map(([k, label, off]) => `<section class="pn" data-p="${k}" aria-label="${label}"${off ? ' data-agent="off-limits"' : ''}></section>`).join('');
  cv.append(el); for (const [k] of PANELS) cell[k] = el.querySelector(`[data-p=${k}]`);
}
/* 글자를 적는 칸이 있는 곳은 적는 동안 다시 그리지 않음 */
const typing = n => { const a = document.activeElement; return !!a && n.contains(a) && a.matches('input,textarea') };
/* 바뀐 것만 고치면 고르는 상자의 값이 어긋날 수 있어서 한 번 더 맞춤 */
const picked = n => { for (const s of n.querySelectorAll('select')) { const o = s.querySelector('option[selected]'); if (o && s.value !== o.value) s.value = o.value } };
let last = 0, later = 0;
export function drawAccount(now) {
  const mine = S.tab === 'my';
  if (!S.linked || !mine && (pageNow() !== 'account' || !el)) return;
  const t = performance.now(); if (!now && t - last < 1000) { later ||= setTimeout(() => { later = 0; drawAccount(true) }, 1000 - (t - last)); return }
  last = t;
  if (mine) return go.refresh(Object.keys(OWN));
  cell.draft.hidden = !A.now.drafts?.length; el.classList.toggle('has-draft', !cell.draft.hidden);
  for (const [k] of PANELS) if (!typing(cell[k])) { morph(cell[k], DRAW[k]()); picked(cell[k]) }
}
/* 지난 종가를 받고, 지난 매매가 없는 시안 계좌에는 예시 기록을 넣음 */
export async function ready() {
  if (M.feed.load) await Promise.allSettled(Object.keys(A.now.holdings).map(c => daysOf(c).length ? null : M.feed.load(c, 1)));
  const past = (c, back) => { const D = daysOf(c), d = D[D.length - 1 - back]; return d && { day: dateOf(d.time), price: d.close } };
  if (!REAL && !A.now.seeded) { // 실제 계좌에는 지어낸 기록을 넣지 않음
    setAccount(paper.withHistory(A.now, past));
    go.levels();
  }
  if (!REAL && !A.now.traded && setAccount(paper.withTrades(A.now, past))) go.levels();
  drawAccount(true);
}
/* 탭이 바뀔 때마다 부름 */
export function syncAccount() {
  const on = pageNow() === 'account' && S.acct === 'bal' && S.linked; // 연결 전에는 mypage.js의 잠긴 화면이 대신 나옴
  if (!el) { if (!on) return; build() }
  if (el.hidden === !on) return;
  el.hidden = !on;
  if (on) { drawAccount(true); ready() }
}
/* 말로 "매매 내역 보여줘"라고 할 때 */
export function openOrders(period) { V.period = period; V.kind = '전체'; drawAccount(true) }

/* ───────── 화면에 늘어놓지 않고 AI 노치가 물으면 답하는 것 ───────── */
/* 총자산 흐름. 날마다 저장하는 것은 서버의 몫이라, 시안에서는 지금 가진 종목을 지난 종가로 계산한 예시 */
export function worthTrend() {
  const H = Object.entries(A.now.holdings).map(([c, h]) => ({ c, k: h.qty * rate(c), D: daysOf(c) }));
  if (!H.length || H.some(x => x.D.length < 2)) return null;
  const n = Math.min(60, ...H.map(x => x.D.length)), cash = A.now.cash + A.now.usd * fx();
  const L = Array.from({ length: n }, (_, i) => cash + H.reduce((s, x) => s + x.k * x.D[x.D.length - n + i].close, 0));
  L[n - 1] = worth();
  return { L, days: (H.find(x => !isUS(x.c)) ?? H[0]).D.slice(-n).map(d => d.time) };
}

/* 왜 움직였는지. day는 'YYYY-MM-DD', 없으면 가장 최근 거래일. 많이 움직인 종목 넷을 확인된 사실과 추정으로 나눠서 */
export function whyMoved(day) {
  if (!rows().length) return { state: 'fail', why: '가진 종목이 없어요.' };
  const T = worthTrend(); if (!T) return { state: 'load' };
  let k = T.days.length - 1; while (day && k >= 0 && dateOf(T.days[k]) > day) k--;
  if (k < 1) return { state: 'fail', why: '그날 자료는 없어요. 최근 60거래일까지 볼 수 있어요.' };
  return k === T.days.length - 1 ? latest(T.days[k]) : before(T, k);
}
/* 가장 최근 거래일: 지금 시세, 그날의 외국인·기관, 공시와 기사 */
function latest(t) {
  const start = Date.parse(dateOf(t)), fresh = n => n.time != null ? n.time >= start : /^\d{1,2}:\d{2}$|^오늘/.test(n.when);
  const R = rows().filter(r => r.x.price).sort((a, b) => Math.abs(b.day) - Math.abs(a.day));
  let busy = false;
  const list = R.slice(0, 4).map(r => {
    const facts = [], x = times(r.c); if (x != null && x >= .05) facts.push(`평소 하루 움직임의 ${x.toFixed(1)}배`);
    let guess = '', miss = '';
    if (isUS(r.c)) miss = '미국 종목은 소식 자료가 아직 없어요.';
    else {
      const f = M.feed.flows(r.c), n = M.feed.news(r.c);
      if (f.state === 'ok') { const d = f.data[0]; if (d && (d.live || d.time >= start)) { if (d.foreign != null) facts.push(`외국인 ${uk(d.foreign)}원`); if (d.inst != null) facts.push(`기관 ${uk(d.inst)}원`) } } else busy ||= f.state === 'load';
      if (n.state === 'ok') { const L = n.data.filter(fresh), g = L.find(z => z.kind === '공시'), b = L.find(z => z.kind !== '공시'); if (g) facts.push(`공시 "${g.title}"`); if (b) guess = `"${b.title}" 기사가 나왔어요. 이것 때문인지는 확인되지 않았어요.`; else if (!g) miss = '이날 나온 공시나 기사를 찾지 못했어요.' } else busy ||= n.state === 'load';
    }
    return { c: r.c, gain: r.day, pct: p(r.c), facts: facts.join(', '), guess, miss };
  });
  return { state: busy ? 'load' : 'ok', at: t, gains: R.map(r => r.day), codes: R.map(r => r.c), total: worth(), list };
}
/* 지난 날: 그날의 등락, 거래량, 외국인·기관, 그때 걸친 공시와 기사. 지금 가진 수량으로 계산한 예시 */
function before({ L, days }, k) {
  const n = L.length, t = days[k];
  const R = rows().map(r => {
    const D = daysOf(r.c), j = D.length - n + k; if (j < 1) return null;
    const from = Math.max(1, j - 20), rise = i => D[i].close / D[i - 1].close - 1;
    let s = 0, v = 0; for (let i = from; i < j; i++) { s += Math.abs(rise(i)); v += D[i].volume }
    return { c: r.c, gain: r.h.qty * (D[j].close - D[j - 1].close) * rate(r.c), pct: rise(j) * 100, times: s ? Math.abs(rise(j)) / (s / (j - from)) : 0, vol: v ? D[j].volume / (v / (j - from)) : 0 };
  }).filter(Boolean).sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain));
  const list = R.slice(0, 4).map(r => {
    const facts = [], f = M.feed.flows(r.c), d = f.state === 'ok' ? f.data.find(x => x.time === t) : null;
    if (r.times >= 1) facts.push(`평소 하루 움직임의 ${r.times.toFixed(1)}배`);
    if (r.vol >= 1.3) facts.push(`거래량 평소의 ${r.vol.toFixed(1)}배`);
    if (d?.foreign != null) facts.push(`외국인 ${uk(d.foreign)}원`); if (d?.inst != null) facts.push(`기관 ${uk(d.inst)}원`);
    const e = isUS(r.c) ? null : movesOf(r.c).find(m => t >= m.from && t <= m.to), when = e && e.from !== e.to ? `${ms(e.from)}~${ms(e.to)} ` : '';
    const filed = e?.proof.find(z => z.kind === '공시'), story = e?.proof.find(z => z.kind !== '공시');
    if (filed) facts.push(`${when}공시 "${filed.title}"`);
    const guess = e ? `${when}${e.title}${story ? `: "${story.title}" 기사가 나왔어요` : ''}. 이것 때문인지는 확인되지 않았어요.` : '';
    const miss = guess ? '' : isUS(r.c) ? '미국 종목은 소식 자료가 아직 없어요.' : '이날 나온 공시나 기사를 찾지 못했어요.';
    return { c: r.c, gain: r.gain, pct: r.pct, facts: facts.join(', '), guess, miss };
  });
  return { state: 'ok', at: t, gains: R.map(r => r.gain), codes: R.map(r => r.c), total: L[k], list };
}

/* 최근 3개월에 확정한 손익과 비용. 판 것의 차익은 팔 때 적어 둔 값을 쓰고, 없으면 지금 평균 단가로 어림함. by는 '월'이나 '일' */
export function realized(by) {
  const from = ago(92), G = new Map(), g = { net: 0, fee: 0, tax: 0, sells: 0 };
  for (const o of A.now.orders) {
    const all = o.fills.reduce((s, f) => s + f.qty, 0), r = rate(o.code), h = A.now.holdings[o.code];
    for (const f of o.fills) {
      const day = f.day ?? o.day; if (day < from) continue;
      const [fee, tax] = paper.costsOf(o.code, f.price * f.qty, o.side), gross = o.side !== 'sell' ? 0 : o.pnl != null ? o.pnl * f.qty / all : h ? (f.price - h.avg) * f.qty : 0;
      const net = (gross - fee - tax) * r, key = by === '일' ? day : day.slice(0, 7);
      g.net += net; g.fee += fee * r; g.tax += tax * r; if (o.side === 'sell') g.sells++;
      G.set(key, (G.get(key) ?? 0) + net);
    }
  }
  return { ...g, groups: [...G].sort((a, b) => b[0].localeCompare(a[0])) };
}

/* 배당은 시안용 예시. 실제로는 증권사의 권리 내역(한국투자증권 period_rights 등)에서 받아야 함.
   배당락일 전날까지 갖고 있으면 받고, 세금 15.4%를 뗀 돈이 들어옴. 날짜는 오늘을 기준으로 잡아서 언제 열어도 보이게 함 */
const DIV_TAX = .154;
export function dividends() {
  if (REAL) return { next: [], got: [] };
  const next = [['005930', 2, 361], ['000660', 2, 375], ['105560', 35, 900]] // 종목, 배당락일까지 남은 거래일, 한 주당
    .filter(([c]) => A.now.holdings[c]).map(([c, n, per]) => ({ c, ex: paper.dayAfter(paper.today(), n), net: Math.floor(A.now.holdings[c].qty * per * (1 - DIV_TAX)) }));
  const got = [[20, '000660', 12, 375], [26, '005930', 20, 361]] // 며칠(거래일) 전에 받았는지, 종목, 수량, 한 주당
    .filter(([, c]) => A.now.holdings[c]).map(([n, c, qty, per]) => ({ day: paper.dayAgo(n), c, net: Math.floor(qty * per * (1 - DIV_TAX)) }));
  return { next, got };
}

/* ───────── 누르기와 적기 ───────── */
let quiet = 0;
const say = t => { V.msg = t; clearTimeout(quiet); if (t) quiet = setTimeout(() => { V.msg = ''; drawAccount(true) }, 4000) };
/* 예약 주문은 주문 칸에서 만듦. 주문은 주문 칸에서 사람이 확인하고 넣음 */
function toReserve() {
  if (REAL) return say('실제 계좌에서는 예약 주문을 아직 쓸 수 없어요');
  if (!(S.tab === 'my' && isOn('order'))) go.tab('stock'); if (!isOn('order')) toggle('order', true); // 내 탭에 주문 블록이 있으면 그 자리에서
  const o = form(), x = q(); Object.assign(o, { kind: '예약 주문', at: x.price, op: o.side === 'buy' ? '이하' : '이상', step: 'edit', amend: null, msg: '조건과 수량을 정해서 예약해 주세요' }); go.redraw('order');
}
/* 초안을 주문 칸에 담음. 값은 지금 시세로 다시 채우고, 넣는 것은 사람 */
async function useDraft(id) {
  const d = A.now.drafts?.find(x => x.id === id); if (!d) return;
  go.tab('stock'); await go.sym(d.code); if (S.sym !== d.code) return; if (!isOn('order')) toggle('order', true);
  Object.assign(form(), { side: d.side, kind: '지정가', price: q(d.code).price, qty: d.qty, by: '수량', step: 'edit', amend: null, msg: '초안을 담았어요. 확인하고 직접 넣어 주세요' }); go.redraw('order');
}
export function accountClick(b) {
  const a = b.dataset.a, v = b.dataset.v;
  V.at = b.closest('[data-p]')?.dataset.p ?? null; // 알림 글을 누른 칸에 띄움
  if (a === 'go') return showSym(v);
  if (a === 'newRsv') return toReserve();
  if (a === 'useDraft') return useDraft(+v);
  if (a === 'dropDraft') { setAccount({ ...A.now, drafts: A.now.drafts.filter(x => x.id !== +v) }); return drawAccount(true) }
  if (a === 'sort') { V.dir = V.sort === v ? -V.dir : -1; V.sort = v } else if (a === 'kind') V.kind = v;
  else if (a === 'memo') V.memo = V.memo === v ? null : v;
  else if (a === 'settle') V.settle = V.settle === +v ? null : +v;
  else if (a === 'cancel') say(cancelOrders([+v]) ? '취소를 보냈어요' : '취소했어요');
  else if (a === 'pause' || a === 'resume') { setAccount(paper.pause(A.now, +v, a === 'pause')); say(a === 'pause' ? '예약을 멈췄어요' : A.now.stopped ? '켰어요. 자동 실행을 다시 켜면 움직여요' : '예약을 켰어요') }
  else if (a === 'forget') setAccount(paper.forget(A.now, +v));
  else return;
  const box = b.closest('.bd, .acct-page'); // 누른 자리. 내 탭에서는 블록 안
  go.levels(); go.redraw('order', 'book'); drawAccount(true);
  if (a === 'memo' && V.memo) box?.querySelector('textarea')?.focus();
}
export function accountInput(e) { // 구매 이유를 적는 중
  const t = e.target;
  if (t.dataset.a === 'memoText') setAccount({ ...A.now, memos: { ...A.now.memos, [t.dataset.v]: t.value } });
}
/* 구매 이유를 적다가 Enter: 저장하고 닫음 */
export function memoDone(t) { const v = t.dataset.v, box = t.closest('.bd, .acct-page'); V.memo = null; t.blur(); drawAccount(true); box?.querySelector(`.memo[data-v="${v}"]`)?.focus({ preventScroll: true }) }
export function accountChange(e) { // 다 적었거나 골랐을 때
  const t = e.target;
  if (t.dataset.a === 'period') V.period = t.value; else if (t.dataset.a !== 'memoText') return;
  drawAccount(true);
}
