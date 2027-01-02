// 내 계좌와 이어 주는 곳. 백엔드(team.js)에서 잔고와 오늘 주문을 받아 화면의 계좌(A.now)로 옮기고, 주문과 취소를 백엔드로 보냄.
// 체결과 잔고는 백엔드가 알려 준 것만 씀. 화면이 만들어 내지 않음
import { account, known, learn, sym } from '../src/market/index.js';
import { A, M, go, BANK } from './core.js';
import * as team from './team.js';

const LOST = '백엔드에서 답을 받지 못했어요.';
const idOf = o => `${o.day}-${o.venue}-${o.no}`;
function toOrder(o) {
  if (!known(o.code)) learn(o.code, { name: o.name || o.code });
  return { id: idOf(o), no: o.no, code: o.code, side: o.side, kind: o.kind, price: o.price || o.avg, qty: o.qty, left: o.left, state: o.state, day: o.day, time: o.time, from: o.mine ? '앱' : '외부', venue: o.venue, lid: o.lid, client: o.client, can: o.can, mine: o.mine,
    fills: o.done ? [{ price: o.avg, qty: o.done, time: o.time, day: o.day }] : [], ...(o.state === '거절' && { why: '한국투자증권이 거절했어요.' }) };
}
let told = null, seq = 0, timer = 0;
/* 백엔드가 알려 준 그대로 계좌를 바꿈 */
function put(s) {
  const d = s.doubt, doubt = d && { id: -1, code: d.code, side: d.side, kind: d.kind === 'CANCEL' ? '취소' : d.kind === 'MARKET' ? '시장가' : '지정가',
    price: d.price, qty: d.qty, left: d.qty, state: '확인 중', day: account.today(), time: new Date(d.at + 9 * 3600000).toISOString().slice(11, 19), fills: [],
    manual: d.manual, why: d.manual ? '주문 결과를 한투에서 직접 확인해 주세요. 자동으로 다시 보내지 않아요.' : '' };
  for (const h of s.holdings) if (!known(h.code)) learn(h.code, { name: h.name || h.code });
  for (const h of s.holdings) { const x = M.feed.quote(h.code); if (!x.price && h.now) Object.assign(x, { price: h.now, prev: h.prev }) } // 시세가 늦어도 잔고에 온 현재가로 먼저 보여 줌
  go.bank({ ...A.now, cash: s.cash, holdings: Object.fromEntries(s.holdings.map(h => [h.code, { qty: h.qty, avg: h.avg }])), orders: [...(doubt ? [doubt] : []), ...s.orders.map(toOrder)] });
  if (s.told && told && s.told.id === told.id) { const z = told, who = `${z.name} ${z.side === 'buy' ? '매수' : '매도'} ${z.qty}주${z.kind === 'CANCEL' ? ' 취소' : ''}`; told = null; if (s.told.state === 'ok') go.note('주문 확인', `${who}가 접수된 것을 확인했어요`, z.code); else go.note('접수 안 됨', `${who}는 접수된 기록이 없어요. 필요하면 다시 넣어 주세요`, z.code) }
}
/* 잔고와 오늘 주문을 새로 받음. 장중에는 15초, 아니면 1분마다. 백엔드는 물을 때마다 한투를 부르고, 체결은 알림으로 먼저 알려 줌 */
export async function pull() {
  if (!BANK.ready) return; const me = ++seq; clearTimeout(timer);
  try { const s = await team.state(); if (me !== seq) return; BANK.fail = ''; BANK.loaded = true; put(s) } catch (e) { if (me !== seq) return; BANK.fail = e.message || LOST; go.refresh(['order']); go.state() }
  timer = setTimeout(pull, document.hidden ? 3e4 : M.feed.trading() ? 15e3 : 6e4);
}
const soon = () => [0, 1500, 4000, 9000].forEach(ms => setTimeout(pull, ms)); // 막 보낸 뒤에는 자주 봄
/* 체결 알림의 글. 체결가는 누적 평균이고, 백엔드가 확인하지 못했으면 지정가로 대신하지 않고 미확인이라고 적음 */
export function noticeText(n) {
  const w = `${sym(n.code).name}${n.side ? (n.side === 'buy' ? ' 매수' : ' 매도') : ''}`; if (n.kind !== 'FILL') return `${w} 주문이 거부됐어요`;
  return `${w} ${n.qty}주 체결${n.left ? `, ${n.left}주 남음` : ''}. ${n.avg == null ? '체결가 미확인' : `평균 ${n.avg.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원`}${n.venue ? ` (${n.venue})` : ''}`;
}
/* 여기서 취소할 수 있는지, 없으면 그 까닭 */
export const stuck = o => !o.can ? team.stuck(o) : '';
/* 주문의 정산. 받는 동안 { state: 'load' }. 1분 안에는 다시 묻지 않음 */
const SETTLE = new Map();
export function settlement(o, tell) {
  const c = SETTLE.get(o.lid); if (c && (c.v.state === 'load' || Date.now() - c.at < 60000)) return c.v; const z = { at: Date.now(), v: { state: 'load' } }; SETTLE.set(o.lid, z);
  team.settlement(o.lid).then(v => { z.v = v; z.at = v.state === 'ok' ? Date.now() : 0; tell() }); return z.v;
}
/* 처음 한 번 */
export async function first() {
  if (!BANK.ready) return; await pull();
  void team.onNotices((L, fresh) => { go.notices(L, fresh); if (fresh) soon() }, updateStatus);
  async function resume() {
    const me = await team.api('/api/auth/me');
    if (me.status === 401 || (me.ok && (me.data?.userId !== BANK.userId || !me.data?.registered))) {
      BANK.order = false; team.dropSlips(); location.reload(); return;
    }
    if (me.ok && !document.hidden) { void pull(); void recheck() }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void resume() });
  addEventListener('pageshow', e => { if (e.persisted) location.reload() });
  setInterval(() => { if (!document.hidden) void recheck() }, 30000);
}
/* 주문할 수 있는지와 체결통보 상태를 다시 물음. 처음, 30초마다, 탭으로 돌아왔을 때, 주문을 확인하기 직전 */
function updateStatus(t) {
  const changed = Object.keys(t).some(k => BANK[k] !== t[k]);
  Object.assign(BANK, t);
  if (changed) { go.state(); go.refresh(['order']) }
}
export async function recheck() {
  const { moved, ...t } = await team.recheck();
  if (moved) { BANK.order = false; team.dropSlips(); location.reload(); return }
  updateStatus(t);
}
export function feedText() {
  const info = BANK.executionFeed;
  const phase = { IDLE: '구독 대기', CONNECTING: '연결 중', SUBSCRIBED: '연결됨', DISCONNECTED: '미연결' }[info?.phase];
  const rest = { NOT_CHECKED: '대조 전', COMPLETE: '대조 완료', INCOMPLETE: '일부 대조 미완료', FAILED: '주문 대조 실패' }[info?.reconciliation];
  const at = info?.lastNoticeAt && new Date(info.lastNoticeAt).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' });
  return ['개인 체결통보 ' + (phase || (BANK.feed ? '연결됨' : '미연결')), rest, at && '마지막 통보 ' + at,
    BANK.stream === false && '브라우저 알림 연결 끊김'].filter(Boolean).join(' · ');
}
/* 넣기 전 확인. 되면 한 번만 쓰는 주문서({ ok, id, name, … }), 안 되면 { ok: false, why } */
export const check = (o, venue) => team.check({ code: o.code, side: o.side, qty: o.qty, price: o.price, venue }).then(r => r.ok ? { ...r, name: sym(o.code).name } : r).catch(e => ({ ok: false, why: e.message || LOST }));
/* 주문서를 보냄. 사람이 단추를 눌렀을 때만 부름 (order.js). 답을 못 받아도 다시 보내지 않음 */
export async function send(slip) {
  told = slip; const r = await team.send(slip.id).catch(() => ({ state: 'unknown' }));
  if (r.state !== 'unknown') told = null; soon(); return r;
}
export async function checkPending() {
  await team.checkPending();
  await pull();
}
