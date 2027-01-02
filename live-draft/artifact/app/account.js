// 내 계좌: 요약 줄, 보유 종목, 오늘 주문. 잔고와 주문은 모두 백엔드가 준 것. 바뀐 글자만 고쳐 그림.
// 지난 날의 주문, 총자산 흐름, 배당은 백엔드에 아직 없어서 두지 않음
// 주문을 바꾸는 칸과 단추에는 data-agent="off-limits"를 붙여서 사람이 직접 누른 것만 받음 (main.js의 guard)
import { account, sym } from '../src/market/index.js';
import { settlement, stuck, checkPending } from './bank.js';
import { showSnapshots } from './snapshots.js';
import { showActivity } from './activity.js';
import { S, A, BANK, cv, esc, won, pct, cls, signed, fp, q, p, worth, setAccount, go, ACCT, md, pageNow } from './core.js';
import { morph, showSym } from './layout.js';
import { cancelOrders } from './order.js';

const V = { sort: '비중', dir: -1, kind: '전체', memo: null, msg: '', at: null };
const wons = v => signed(v) + '원';
const side = o => `<b class="${o.side === 'buy' ? 'up' : 'dn'}">${o.side === 'buy' ? '매수' : '매도'}</b>`;
const link = c => `<button class="nm" data-a="go" data-v="${c}">${esc(sym(c).name)}</button>`;
const head = (t, meta = '') => `<h2><b>${t}</b><span class="meta">${meta}</span></h2>`;
const rows = () => Object.entries(A.now.holdings).map(([c, h]) => {
  const x = q(c), now = x.price || h.avg, value = h.qty * now, cost = h.qty * h.avg;
  return { c, h, x, value, cost, gain: value - cost, ratio: (now / h.avg - 1) * 100, day: x.price ? h.qty * (x.price - x.prev) : 0 };
});

/* ───────── 요약 ───────── */
const waitingData = () => '<p class="void" role="status">' + esc(BANK.fail || '계좌 자료를 불러오고 있어요.') + '</p>';
const historyButton = '<button class="tlink" data-agent="off-limits" data-a="snapshots">장마감 기록</button> · <button class="tlink" data-agent="off-limits" data-a="activity">행동 로그</button>';
function sum() {
  if (!BANK.loaded) return head('총자산', historyButton) + waitingData();
  const R = rows(), a = A.now, value = R.reduce((s, r) => s + r.value, 0), cost = R.reduce((s, r) => s + r.cost, 0), gain = value - cost;
  const item = (label, v, small, c = '') => `<div><span class="sub">${label}</span><b class="${c}">${v}</b><small class="${c || 'sub'}">${small}</small></div>`;
  return `<div class="kpis"><div class="total"><span class="sub">총자산</span><b>${won(worth())}원</b><small class="sub">${ACCT} · ${historyButton}</small></div>`
    + item('평가 손익', wons(gain), cost ? pct(gain / cost * 100) : '–', cls(gain))
    + item('평가 금액', won(value) + '원', `${R.length}종목`)
    + item('예수금', won(a.cash) + '원', '이틀 뒤 정산까지 반영') + '</div>' + (BANK.fail ? `<p class="warn" role="status">${esc(BANK.fail)} 마지막으로 받은 잔고예요.</p>` : '');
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
  if (!BANK.loaded) return head('보유 종목') + waitingData();
  const total = worth(), R = rows().sort((a, b) => (SORT[V.sort](a) - SORT[V.sort](b)) * V.dir);
  const T = head('보유 종목', `${R.length}종목, 이익 ${R.filter(r => r.gain > 0).length}, 손실 ${R.filter(r => r.gain < 0).length}`);
  return T + `<div class="list">${!R.length ? '<div class="void">가진 종목이 없어요</div>' : `<table class="tb hl"><tr>${COLS.map(th).join('')}</tr>${R.map(r => {
    const w = total ? r.value / total * 100 : 0, memo = A.now.memos[r.c], open = V.memo === r.c;
    return `<tr><td>${link(r.c)}</td><td>${won(r.h.qty)}</td><td>${fp(r.c, r.h.avg)}</td><td>${fp(r.c, r.x.price)}</td><td class="${cls(p(r.c))}">${r.x.price ? pct(p(r.c)) : '–'}</td><td class="${cls(r.gain)}">${wons(r.gain)}</td><td class="${cls(r.gain)}">${pct(r.ratio)}</td><td><span class="wbar"><i style="width:${Math.min(100, w).toFixed(1)}%"></i></span><span class="pc">${w.toFixed(0)}%</span></td><td><button class="memo${memo ? '' : ' sub'}" data-a="memo" data-v="${r.c}" aria-expanded="${open}" title="${esc(memo ?? '')}">${memo ? esc(memo) : '+ 적기'}</button></td></tr>`
      + (open ? `<tr class="ed"><td colspan="${COLS.length}"><textarea data-a="memoText" data-v="${r.c}" rows="2" maxlength="300" placeholder="왜 샀는지 적어 두면 나중에 그 이유가 아직 맞는지 돌아볼 수 있어요">${esc(memo ?? '')}</textarea><small class="sub">Enter로 저장, Shift+Enter로 줄바꿈</small></td></tr>` : '');
  }).join('')}</table>`}</div>`;
}

/* ───────── 오늘 주문 ───────── */
const KIND = { 전체: () => true, 체결: o => o.fills.length > 0, 미체결: o => o.state === '대기' || o.state === '확인 중', 거부: o => o.state === '거절' || o.state === '접수 안 됨' };
const waiting = o => o.state === '확인 중' || !!o.pending;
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
  const got = o.fills.reduce((s, f) => s + f.qty, 0), why = o.state === '대기' && !o.pending ? stuck(o) : '';
  const state = o.pending ? '취소 확인 중' : o.state === '대기' ? '미체결' : o.state;
  const qty = got && got < o.qty ? `${won(got)}/${won(o.qty)}주 체결` : `${won(o.qty)}주`;
  return `<tr><td class="sub">${o.time.slice(0, 5)}</td><td>${side(o)} ${link(o.code)}</td><td>${qty}, ${o.kind === '취소' ? '취소' : o.kind === '시장가' && !got ? '시장가' : fp(o.code, o.price)}</td>`
    + `<td><em class="${KIND.거부(o) || waiting(o) ? 'w' : ''}">${state}</em>${o.state === '대기' && !o.pending ? why ? `<small class="sub" title="${esc(why)}">취소 불가</small>` : `<button class="cx" data-agent="off-limits" data-a="cancel" data-v="${o.id}">취소</button>` : ''}${o.manual ? '<button class="cx" data-agent="off-limits" data-a="pending">상태 확인</button>' : ''}${o.lid && got ? `<button class="cx" data-a="settle" data-v="${o.id}" aria-expanded="${V.settle === o.id}">정산</button>` : ''}</td><td class="sub">${o.venue ?? ''}${o.from === '외부' ? ' 외부' : ''}</td></tr>`
    + (V.settle === o.id ? `<tr class="rsn settle"><td></td><td colspan="4">${settleView(o)}</td></tr>` : '')
    + (o.why ? `<tr class="rsn"><td></td><td colspan="4">${esc(o.why)}</td></tr>` : '');
}
function ord() {
  if (!BANK.loaded) return head('오늘 주문') + waitingData();
  const T = A.now.orders.filter(o => o.day === account.today()), L = T.filter(KIND[V.kind]).sort((x, y) => y.time.localeCompare(x.time));
  return head('오늘 주문')
    + `<div class="acct-row"><span class="tx" role="group" aria-label="주문 상태">${Object.keys(KIND).map(k => `<button data-a="kind" data-v="${k}" aria-pressed="${k === V.kind}">${k} ${T.filter(KIND[k]).length}</button>`).join('')}</span><span class="said" role="status">${V.at === 'ord' ? V.msg : ''}</span></div>`
    + (L.length ? `<div class="list"><table class="tb ot"><tr><th>시각</th><th>종목</th><th>수량, 가격</th><th>상태</th><th>거래소</th></tr>${L.map(orderRow).join('')}</table></div>` : `<div class="void">${V.kind !== '전체' ? '해당하는 주문이 없어요.' : '오늘 낸 주문이 없어요.'}</div>`);
}

/* ───────── 화면 ───────── */
const PANELS = [['sum', '요약'], ['hold', '보유 종목'], ['ord', '오늘 주문', true]], DRAW = { sum, hold, ord };
/* 내 탭의 블록. 내 계좌 화면의 칸과 같은 내용이고, 정렬처럼 고른 값도 함께 씀 */
const OWN = { acSum: 'sum', acHold: 'hold', acOrd: 'ord' };
export const BLOCK = Object.fromEntries(Object.entries(OWN).map(([k, p]) => [k, () => `<section class="pn" data-p="${p}">${DRAW[p]()}</section>`]));
let el = null; const cell = {};
function build() {
  el = document.createElement('div'); el.className = 'acct-page'; el.hidden = true;
  el.innerHTML = PANELS.map(([k, label, off]) => `<section class="pn" data-p="${k}" aria-label="${label}"${off ? ' data-agent="off-limits"' : ''}></section>`).join('');
  cv.append(el); for (const [k] of PANELS) cell[k] = el.querySelector(`[data-p=${k}]`);
}
/* 글자를 적는 칸이 있는 곳은 적는 동안 다시 그리지 않음 */
const typing = n => { const a = document.activeElement; return !!a && n.contains(a) && a.matches('input,textarea') };
let last = 0, later = 0;
export function drawAccount(now) {
  const mine = S.tab === 'my';
  if (!S.linked || !mine && (pageNow() !== 'account' || !el)) return;
  const t = performance.now(); if (!now && t - last < 1000) { later ||= setTimeout(() => { later = 0; drawAccount(true) }, 1000 - (t - last)); return }
  last = t;
  if (mine) return go.refresh(Object.keys(OWN));
  for (const [k] of PANELS) if (!typing(cell[k])) morph(cell[k], DRAW[k]());
}
/* 탭이 바뀔 때마다 부름 */
export function syncAccount() {
  const on = pageNow() === 'account' && S.linked;
  if (!el) { if (!on) return; build() }
  if (el.hidden === !on) return;
  el.hidden = !on;
  if (on) drawAccount(true);
}
/* ───────── 누르기와 적기 ───────── */
let quiet = 0;
const say = t => { V.msg = t; clearTimeout(quiet); if (t) quiet = setTimeout(() => { V.msg = ''; drawAccount(true) }, 4000) };
export function accountClick(b, direct = false) {
  const a = b.dataset.a, v = b.dataset.v;
  V.at = b.closest('[data-p]')?.dataset.p ?? null; // 알림 글을 누른 칸에 띄움
  if (a === 'go') return showSym(v, direct);
  if (a === 'snapshots') return showSnapshots();
  if (a === 'activity') return showActivity();
  if (a === 'pending') { b.disabled = true; return checkPending() }
  if (a === 'sort') { V.dir = V.sort === v ? -V.dir : -1; V.sort = v } else if (a === 'kind') V.kind = v;
  else if (a === 'memo') V.memo = V.memo === v ? null : v;
  else if (a === 'settle') V.settle = V.settle === v ? null : v;
  else if (a === 'cancel') return cancelOrders([v]);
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
  if (t.dataset.a === 'memoText') drawAccount(true);
}
