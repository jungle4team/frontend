// 팀 백엔드(jungle4team/backend, #45)의 로그인, 계좌, 주문. 규격은 백엔드의 docs/krx-live-frontend.md, accounts.md, trading-status.md.
// 보낸 주문은 다시 보내지 않음. 결과를 모르면 같은 주문의 상태만 다시 읽음
const OFF = '백엔드가 답하지 않아요.';
let csrf = '', acc = 0;
/* { ok, data } 또는 { ok: false, status, code, why } */
export async function api(path, body, post = body !== undefined, method = post ? 'POST' : 'GET') {
  try {
    const r = await fetch(path, { method, headers: post ? { 'X-CSRF-TOKEN': csrf, ...(body !== undefined && { 'Content-Type': 'application/json' }) } : undefined, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    if (r.status === 204) return { ok: true }; const v = await r.json().catch(() => null);
    return r.ok ? { ok: true, data: v?.data } : { ok: false, status: r.status, code: v?.code ?? '', reason: v?.reason, why: r.status >= 500 ? OFF : r.status === 401 ? '백엔드 로그인이 끝났어요. 마이페이지에서 다시 로그인해 주세요.' : v?.message ?? '백엔드가 요청을 받지 않았어요.' };
  } catch { return { ok: false, status: 0, code: 'NETWORK', why: OFF } }
}

/* ───────── 로그인과 계좌. step: 다음에 할 일. login, signup, link, 다 됐으면 '' ───────── */
const WHY = { LIVE_DISABLED: '백엔드에 실전 주문이 꺼져 있어요. 잔고는 볼 수 있어요.', ACCOUNT_REQUIRED: '한국투자증권 계좌를 연결해 주세요.', MULTIPLE_ACCOUNTS: '연결한 계좌가 여러 개라 주문할 계좌를 정할 수 없어요.', ORDER_LOCKED: '30분 동안 주문이 없어서 잠겼어요. 마이페이지에서 다시 로그인해 주세요.', NO_PERMISSION: '오늘 이 계좌의 주문 권한이 백엔드에 없어요.' };
export async function status() {
  const no = (step, why) => ({ team: true, ready: false, order: false, step, why }), me = await api('/api/auth/me');
  if (!me.ok) return me.status === 401 ? no('login', '마이페이지에서 백엔드에 로그인하면 내 계좌를 쓸 수 있어요.') : no('off', me.status === 404 ? '백엔드에 Google 로그인이 꺼져 있어요.' : me.why);
  csrf = me.data.csrfToken; const who = { userId: me.data.userId, nick: me.data.profile?.nickname ?? '', style: me.data.profile?.style ?? '', interests: me.data.profile?.interests ?? [] }; if (!me.data.registered) return { ...no('signup', '백엔드 가입을 마쳐 주세요.'), ...who };
  const L = await api('/api/accounts'); if (!L.ok) return { ...no('off', L.why), ...who }; if (!L.data?.length) return { ...no('link', '마이페이지에서 한국투자증권 계좌를 연결해 주세요.'), ...who };
  const t = await trading(); acc = t.accountId ?? L.data[0].accountId; return { ...who, team: true, ready: true, step: '', ...t.now };
}
/* 주문할 수 있는지와 개인 체결통보가 이어져 있는지. feed는 시세 연결과 다른 것이고, 끊겨 있어도 주문을 막지 않음. 백엔드는 이 물음에 한투를 부르지 않음 */
async function trading() {
  const s = await api('/api/trading/status'), t = s.data, order = s.ok && t.mode === 'LIVE' && t.reason === 'READY' && t.accountConnected && t.orderEnabled && !t.orderLocked && t.accountId > 0;
  return { accountId: t?.accountId, now: { order, feed: s.ok ? t.executionFeedConnected === true : null, why: order ? '' : s.ok ? WHY[t.reason] ?? '지금은 백엔드에서 주문할 수 없어요.' : s.why } };
}
/* 다시 확인. 계좌가 바뀌었으면 화면을 새로 열어야 함 */
export async function recheck() { const t = await trading(); return { ...t.now, moved: t.accountId > 0 && t.accountId !== acc } }
export const login = () => { location.href = '/oauth2/authorization/google' };
export const logout = () => api('/api/auth/logout', undefined, true);
/* 약관과 프로필은 가입 화면에서 사람이 고른 그대로 보냄 */
export const signup = p => api('/api/auth/signup', { termsVersion: 'local-v1', agreed: Object.fromEntries(['svc', 'risk', 'views', 'acts', 'asks'].map(k => [k, !!p.terms[k]])), nickname: p.nick, style: p.style, interests: p.interests });
/* 계좌 연결. 적은 값은 백엔드에만 보내고 이 브라우저에 남기지 않음 */
export const link = v => api('/api/accounts', { environment: 'REAL', ...v });

/* ───────── 관심종목. 백엔드에 회원마다 저장됨. 계좌를 연결하지 않아도 쓸 수 있음 ───────── */
const toCodes = r => r.ok ? { ok: true, codes: r.data.filter(x => x.active).map(x => x.symbol) } : { ok: false, why: r.status === 403 ? '백엔드 가입을 마치면 관심종목을 쓸 수 있어요.' : r.why };
export const watchlist = async () => toCodes(await api('/api/watchlists'));
/* 넣거나 뺀 뒤에는 백엔드의 목록을 다시 읽음. id는 종목 마스터의 id */
export async function setWatch(id, on) { const r = await api(`/api/watchlists/${id}`, undefined, true, on ? 'PUT' : 'DELETE'); return r.ok ? watchlist() : { ok: false, why: r.status === 404 ? '백엔드의 종목 목록에 없는 종목이에요.' : r.why } }

/* ───────── 잔고와 오늘 주문 ───────── */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* 저장하지 못해도 이번에는 씀 */ } };
const DOUBT = 'draft4-team-doubt', today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
let doubt = load(DOUBT, null), told = null, looking = false, sending = false;
const setDoubt = d => { doubt = d; save(DOUBT, d) }, STATE = { FILLED: '체결', PENDING: '대기', PARTIALLY_FILLED: '대기', CANCELLED: '취소', REJECTED: '거절' };
const canCancel = o => o.cancelable === true && o.venue === 'KRX' && !!o.clientOrderId && !!o.orderNo && o.remainingQuantity > 0;
function toRow(o) {
  if (o.orderRole === 'AMEND_OR_CANCEL' && !o.filledQuantity && !o.remainingQuantity) return []; const [day, time] = o.orderedAt.split('T'), side = o.side === 'BUY' ? 'buy' : 'sell', price = o.orderPriceKrw ?? 0;
  // 어느 주문인지는 백엔드가 이어 준 orderId로만 앎. 종목이나 가격으로 짐작하지 않음
  return [{ no: o.orderNo, code: o.symbol, name: o.name ?? '', side, kind: /시장가/.test(o.orderType ?? '') ? '시장가' : '지정가', price, qty: o.quantity, left: o.remainingQuantity, done: o.filledQuantity, avg: o.filledQuantity ? o.filledAmountKrw / o.filledQuantity : 0, state: STATE[o.status] ?? '확인 중', day, time: time.slice(0, 8), venue: o.venue, mine: !!o.orderId, lid: o.orderId ?? null, can: canCancel(o) }];
}
export async function state() {
  const [b, t] = await Promise.all([api(`/api/accounts/${acc}/balance`), api(`/api/accounts/${acc}/orders/today`)]); if (!b.ok || !t.ok) throw Error((b.ok ? t : b).why);
  if (doubt && !looking && !sending) void look();
  return { cash: b.data.d2EstimatedDepositKrw ?? b.data.depositKrw ?? 0, holdings: b.data.holdings.map(h => ({ code: h.symbol, name: h.name, qty: h.quantity, avg: h.averagePriceKrw, now: h.currentPriceKrw, prev: h.dayChangePct == null ? h.currentPriceKrw : Math.round(h.currentPriceKrw / (1 + h.dayChangePct / 100)) })), orders: t.data.history.orders.flatMap(toRow), doubt, told };
}

/* ───────── 주문할 수 있는 돈과 수량, 권한. 백엔드가 알려 준 값만 씀 ───────── */
const caps = new Map(); // 같은 조건은 15초 동안 다시 묻지 않음 (물을 때마다 백엔드가 한투를 부름)
export const forget = () => caps.clear();
export function capacity(code, price, venue, tell) {
  const id = `${code} ${price} ${venue}`, old = caps.get(id); if (old && Date.now() - old.at < 15000) return old.v;
  const c = { at: Date.now(), v: old?.v ?? { state: 'load' } }; caps.set(id, c); if (caps.size > 40) caps.delete(caps.keys().next().value);
  setTimeout(async () => { // 가격을 적는 중이면 멈춘 뒤의 것만 물음
    if ([...caps.values()].at(-1) !== c) return caps.get(id) === c && caps.delete(id);
    const [a, b] = await Promise.all([api(`/api/accounts/${acc}/order-capacity?symbol=${code}${price > 1 ? `&limitPriceKrw=${price}` : ''}`), api(`/api/trading/status?symbol=${code}&venue=${venue}`)]);
    if (!a.ok || !b.ok) { c.v = { state: 'fail', why: (a.ok ? b : a).why }; c.at = Date.now() - 10000 } else {
      const r = a.data.limitReference, i = b.data.instrument, same = i?.symbol === code && i.venue === venue;
      c.v = { state: 'ok', cash: r?.buyableAmountKrw ?? a.data.buyableAmountKrw, buy: r?.buyableQuantity ?? a.data.buyableQuantity, sell: a.data.sellableQuantity, permitted: same && i.permitted, most: same ? i.maxQuantity : 0 };
    } tell();
  }, old ? 0 : 350);
  return c.v;
}
/* 가격을 말하지 않은 주문의 지정가 후보. venue는 KRX, NXT, SESSION. 답이 부탁한 것과 다르면 쓰지 않음 */
const REF = { OUTSIDE_SESSION: '지금은 이 거래소에서 주문할 수 있는 시간이 아니에요.', NOT_PERMITTED: '오늘 이 종목의 주문 권한이 백엔드에 없어요.', QUANTITY_LIMIT: '한 번에 주문할 수 있는 수량을 넘어요.', QUOTE_UNAVAILABLE: '지금 호가를 확인할 수 없어요. 가격을 직접 적어 주세요.' };
export async function reference({ code, side, qty, venue }) {
  const want = side === 'buy' ? 'BUY' : 'SELL', r = await api(`/api/accounts/${acc}/limit-reference?${new URLSearchParams({ symbol: code, side: want, quantity: qty, venue })}`); if (!r.ok) return { ok: false, why: r.why }; const d = r.data;
  if (d.accountId !== acc || d.symbol !== code || d.side !== want || d.quantity !== qty || (venue !== 'SESSION' && d.venue !== venue)) return { ok: false, why: '백엔드가 돌려준 가격 정보가 달라서 쓰지 않았어요.' };
  if (d.reason !== 'READY') return { ok: false, reason: d.reason, venue: d.venue, why: REF[d.reason] ?? REF.QUOTE_UNAVAILABLE };
  return Date.parse(d.expiresAt) > Date.now() && d.limitPriceKrw > 1 ? { ok: true, venue: d.venue, price: d.limitPriceKrw } : { ok: false, reason: 'QUOTE_UNAVAILABLE', venue: d.venue, why: REF.QUOTE_UNAVAILABLE };
}

/* 만들어 둔 주문서를 버림. 거래소를 바꾸면 부름. 다음 주문서는 새 clientOrderId로 만듦 */
export const dropSlips = () => { slips.clear(); caps.clear() };

/* ───────── 주문: 초안을 만들어 확인하고(check), 사람이 누르면 그 초안을 그대로 보냄(send) ───────── */
const base = () => `/api/accounts/${acc}/live-orders`, slips = new Map();
const draft = t => api(`${base()}/drafts`, { clientOrderId: crypto.randomUUID(), tradingDay: today(), originalClientOrderId: null, ...t });
export async function check({ code, side, qty, price, venue }) {
  if (doubt) return { ok: false, why: '앞에 보낸 주문이 접수됐는지 확인하고 있어요. 끝난 뒤에 넣어 주세요.' };
  const ask = { clientOrderId: crypto.randomUUID(), kind: 'LIMIT', venue, symbol: code, side: side === 'buy' ? 'BUY' : 'SELL', quantity: qty, limitPrice: price }, r = await draft(ask); if (!r.ok) return { ok: false, why: r.why };
  const v = r.data?.review, t = v?.terms; // 부탁한 것과 한 글자라도 다르면 확인 단계를 열지 않음
  if (r.data?.state !== 'DRAFT' || v.accountId !== acc || !t || ['clientOrderId', 'kind', 'venue', 'symbol', 'side', 'quantity', 'limitPrice'].some(k => t[k] !== ask[k])) return { ok: false, why: '백엔드가 돌려준 주문 내용이 달라서 열지 않았어요.' };
  slips.clear(); slips.set(v.id, v); return { ok: true, id: v.id, code, side, qty, price, venue, until: Date.parse(v.expiresAt), account: '' };
}
const LIVE = ['OPEN', 'PARTIALLY_FILLED', 'FILLED', 'CANCELED'], CLEAR = e => ['ORDER_LOCKED', 'CSRF_INVALID'].includes(e.code) || /^(KRX|NXT)_/.test(e.code) || [400, 401, 404].includes(e.status); // CLEAR: 한투에 보내기 전에 막은 것이 분명한 오류
/* 접수됐으면 ok, 접수되지 않은 것이 분명하면 no, 나머지는 모두 unknown */
async function submit(v) {
  const r = await api(`${base()}/${v.id}/submit`, { review: v, confirmed: true }), of = s => LIVE.includes(s) ? { state: 'ok' } : s === 'REJECTED' ? { state: 'no', why: '한국투자증권이 주문을 받지 않았어요.' } : { state: 'unknown' };
  if (r.ok) return of(r.data?.state); if (r.code === 'OUTCOME_UNKNOWN' || r.status === 0 || r.status === 408 || r.status >= 500) return { state: 'unknown' }; if (CLEAR(r)) return { state: 'no', why: r.why };
  const f = await api(`${base()}/${v.id}`); return !f.ok ? { state: 'unknown' } : f.data.state === 'DRAFT' ? { state: 'no', why: r.why } : f.data.state === 'REJECTED' ? { state: 'no', why: r.why } : of(f.data.state);
}
export async function send(id) {
  const v = slips.get(id); if (!v) return { state: 'no', why: '이미 지난 주문서예요. 다시 확인해 주세요.' }; slips.delete(id); const t = v.terms;
  const z = { id, code: t.symbol, side: t.side === 'BUY' ? 'buy' : 'sell', qty: t.quantity, price: t.limitPrice }; setDoubt({ ...z, at: Date.now() }); sending = true; // 답이 올 때까지 다른 주문을 막음. 새로고침해도 남음
  const r = await submit(v); sending = false; if (r.state !== 'unknown') setDoubt(null); else void look();
  return r;
}
/* 결과를 모르는 주문. 백엔드에 적힌 상태를 읽고, 그래도 모르면 한투 내역과 맞춰 달라고 부탁함(recover). 주문을 보내지 않음 */
async function look() {
  if (looking || !doubt) return; looking = true;
  for (let i = 0; doubt && i < 12; i++) {
    await new Promise(k => setTimeout(k, Math.min(30, 2 ** i) * 1500)); const id = doubt.id, f = await api(`${base()}/${id}`); if (!f.ok) continue; let s = f.data.state;
    if (s === 'SUBMITTING' || s === 'UNKNOWN') { const r = await api(`${base()}/${id}/recover`, undefined, true); if (r.ok) s = r.data.state }
    if (s === 'DRAFT' && i < 4) continue; // 늦게 닿은 제출을 백엔드가 이제 처리할 수도 있어서 20초 넘게 지켜본 뒤에 판단함
    if (LIVE.includes(s) || s === 'REJECTED' || s === 'DRAFT') { told = { id, state: LIVE.includes(s) ? 'ok' : 'none' }; setDoubt(null) }
  }
  looking = false;
}
/* 취소. 당일 주문을 새로 읽어서, 백엔드가 취소할 수 있다고 한 그 행의 번호와 남은 수량을 그대로 보냄. NXT 주문은 백엔드가 취소를 받지 않음 */
export async function cancel(no) {
  const L = await api(`/api/accounts/${acc}/orders/today`); if (!L.ok) return { state: 'no', why: L.why }; const M = L.data.history.orders.filter(o => o.orderNo === no), m = M[0];
  if (M.length !== 1) return { state: 'no', why: '오늘 주문 내역에서 이 주문을 하나로 정하지 못했어요. 한국투자증권 앱에서 확인해 주세요.' };
  if (!canCancel(m)) return { state: 'no', why: m.remainingQuantity ? stuck({ venue: m.venue, mine: !!m.orderId }) : '남은 수량이 없어서 취소할 것이 없어요.' };
  const ask = { kind: 'CANCEL', venue: m.venue, symbol: m.symbol, side: m.side, quantity: m.remainingQuantity, originalClientOrderId: m.clientOrderId, originalOrderNo: m.orderNo }, r = await draft({ ...ask, limitPrice: null });
  if (!r.ok) return { state: 'no', why: r.reason === 'REVIEW_MISMATCH' ? '그사이 주문 상태가 바뀌었어요. 주문 내역을 다시 확인해 주세요.' : r.why };
  const v = r.data?.review, t = v?.terms; if (r.data?.state !== 'DRAFT' || v.accountId !== acc || !t || Object.keys(ask).some(k => t[k] !== ask[k])) return { state: 'no', why: '백엔드가 돌려준 취소 내용이 달라서 보내지 않았어요.' }; return submit(v);
}
/* 아직 안 된 주문을 여기서 취소할 수 없는 까닭 */
export const stuck = o => o.venue === 'NXT' ? 'NXT 주문은 한국투자증권 앱에서 취소해 주세요.' : !o.mine ? '이 화면에서 넣은 주문이 아니라서 한국투자증권 앱에서 취소해 주세요.' : '지금은 취소할 수 없어요. 주문 상태를 확인하고 있어요.';
/* 주문 하나의 정산. 누를 때만 물음 (한 번에 한투를 두세 번 부름) */
export async function settlement(id) { const r = await api(`${base()}/${id}/settlement`); if (!r.ok) return { state: 'fail', why: r.status === 404 ? '이 주문의 정산 내역을 찾지 못했어요.' : r.why }; return r.data?.orderId === id ? { state: 'ok', data: r.data } : { state: 'fail', why: '백엔드가 다른 주문의 정산을 돌려줘서 쓰지 않았어요.' } }
/* 체결과 거부 알림. 처음에는 백엔드에 남은 최근 100건을 주고(fresh 거짓), 그 뒤로는 새로 생긴 것만 줌. 번호로 중복을 거름.
   체결가는 백엔드가 확인한 누적 평균만 씀. 잠깐 끊기면 브라우저가 마지막 번호부터 다시 잇고, 아주 끊기면 목록을 다시 읽어 빠진 것을 채움 */
const toNotice = n => ({ id: n.id, at: Date.parse(n.createdAt), read: !!n.readAt, kind: n.kind, code: n.symbol, venue: n.venue, side: { BUY: 'buy', SELL: 'sell' }[n.side] ?? null, qty: n.cumulative, left: n.remainingQuantity ?? null, avg: n.averageFillPriceKrw ?? null });
export async function onNotices(fn) {
  if (!acc) return; const path = `/api/accounts/${acc}/live-notifications`; let last = null, es = null;
  async function open() {
    const L = await api(path); if (!L.ok) { if (L.status !== 401 && L.status !== 403) setTimeout(open, 10000); return }
    const fresh = last != null, all = L.data.map(toNotice), add = all.filter(n => !fresh || n.id > last); last = Math.max(last ?? 0, ...all.map(n => n.id)); if (add.length) fn(add, fresh); if (fresh && add.length) forget();
    es = new EventSource(`${path}/stream?after=${last}`);
    es.addEventListener('live-notification', e => { const n = toNotice(JSON.parse(e.data)); if (n.id <= last) return; last = n.id; forget(); fn([n], true) });
    es.onerror = () => { if (es.readyState === 2) setTimeout(open, 5000) };
  }
  addEventListener('pagehide', () => es?.close()); await open();
}
/* 알림을 읽었다고 백엔드에 적음. 못 적었으면 다음에 알림함을 열 때 다시 읽지 않은 것으로 보임 */
export async function readNotices(ids) { for (const id of ids) if (!(await api(`/api/accounts/${acc}/live-notifications/${id}/read`, undefined, true)).ok) return }
