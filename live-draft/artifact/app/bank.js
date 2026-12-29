// 실제 계좌와 이어 주는 곳. 잔고와 주문 내역을 받아 화면의 계좌(A.now)로 옮기고, 주문과 취소를 server/account.mjs로 보냄.
// 체결과 잔고는 증권사가 알려 준 것만 씀. 실제 계좌에서는 paper.js가 체결을 만들어 내지 않음
import { paper, known, learn, sym } from '../src/market/index.js';
import { A, M, go, hold, load, save, key } from './core.js';
import { REAL, BANK, TEAM } from './real.js';
import * as team from './team.js';

const SENT = key('draft4-sent'), LOST = '개발 서버에서 답을 받지 못했어요.';
let sent = load(SENT, []); // 이 화면에서 넣은 주문의 번호. 증권사 앱에서 넣은 것과 나눠 보여 주려고 적어 둠
export const LEAVING = new Set(); // 취소를 보낸 주문의 번호
async function call(path, body) {
  if (TEAM) return path === 'past' ? [] : path === 'send' ? team.send(body.id) : path === 'cancel' ? team.cancel(body.no) : team[path](body); // 팀 백엔드를 쓸 때
  const r = await fetch('/local/account/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined), v = await r.json();
  if (!r.ok) throw Error(v.why ?? LOST); return v;
}
const idOf = o => +(o.day.replaceAll('-', '').slice(2) + o.no.padStart(10, '0')); // 주문 번호는 날마다 다시 시작해서 날짜를 붙임
function toOrder(o) {
  if (!known(o.code)) learn(o.code, { name: o.name || o.code });
  return { id: idOf(o), no: o.no, code: o.code, side: o.side, kind: o.kind, tif: '없음', price: o.price || o.avg, qty: o.qty, left: o.left, state: o.state, day: o.day, time: o.time, from: o.mine || sent.includes(o.day + o.no) ? '앱' : '외부', ...(o.venue && { venue: o.venue }),
    fills: o.done ? [{ price: o.avg, qty: o.done, time: o.time, day: o.day }] : [], ...(o.done && { fee: paper.feeOf(o.code, o.avg * o.done, o.side) }), ...(o.state === '거절' && { why: '한국투자증권이 거절했어요.' }), ...(LEAVING.has(o.no) && o.state === '대기' && { pending: { what: 'cancel', state: '대기' } }) };
}
let past = [], told = null, seq = 0, timer = 0;
/* 증권사가 알려 준 그대로 계좌를 바꿈. 달라진 체결은 main.js의 settle이 알림으로 남김 */
function put(s) {
  const doubt = s.doubt && { id: -1, code: s.doubt.code, side: s.doubt.side, kind: '지정가', tif: '없음', price: s.doubt.price, qty: s.doubt.qty, left: s.doubt.qty, state: '확인 중', day: paper.today(), time: paper.nowTime(), fills: [] };
  for (const h of s.holdings) if (!known(h.code)) learn(h.code, { name: h.name || h.code });
  if (TEAM) for (const h of s.holdings) { const x = M.feed.quote(h.code); if (!x.price && h.now) Object.assign(x, { price: h.now, prev: h.prev }) } // 시세가 늦어도 잔고에 온 현재가로 먼저 보여 줌
  go.bank({ ...A.now, cash: s.cash, usd: 0, loss: 0, holdings: Object.fromEntries(s.holdings.map(h => [h.code, { qty: h.qty, avg: h.avg }])), orders: [...(doubt ? [doubt] : []), ...s.orders.map(toOrder), ...past] });
  if (s.told && told && s.told.id === told.id) { const z = told, who = `${z.name} ${z.side === 'buy' ? '매수' : '매도'} ${z.qty}주`; told = null; if (s.told.state === 'ok') { keep(s.told.no); go.note('주문 확인', `${who}가 접수된 것을 확인했어요`, z.code) } else go.note('접수 안 됨', `${who}는 접수된 기록이 없어요. 필요하면 다시 넣어 주세요`, z.code) }
}
const keep = no => { sent = [paper.today() + no, ...sent].slice(0, 200); save(SENT, sent) };
/* 잔고와 오늘 주문을 새로 받음. 장중에는 5초, 아니면 1분마다 */
export async function pull() {
  if (!BANK.ready) return; const me = ++seq; clearTimeout(timer);
  try { const s = await call('state'); if (me !== seq) return; if (s.why) throw Error(s.why); BANK.fail = ''; if (!hold.on) put(s) } catch (e) { if (me !== seq) return; BANK.fail = e.message || LOST }
  timer = setTimeout(pull, document.hidden ? 3e4 : M.feed.trading('005930') ? TEAM ? 15e3 : 5e3 : 6e4); // 백엔드는 물을 때마다 한투를 부르고, 체결은 알림으로 먼저 알려 줌
}
const soon = () => [0, 1500, 4000, 9000].forEach(ms => setTimeout(pull, ms)); // 막 보낸 뒤에는 자주 봄
/* 처음 한 번. 지난 석 달의 체결도 받아서 내역과 차트의 표시에 씀 */
export async function first() {
  if (!REAL || !BANK.ready) return; await pull();
  if (TEAM) team.onNotice(n => { const w = `${sym(n.code).name}${n.side ? (n.side === 'buy' ? ' 매수' : ' 매도') : ''}`; go.note(n.kind === 'FILL' ? '체결' : '주문 거절', n.kind === 'FILL' ? `${w} ${n.all && n.qty < n.all ? `${n.all}주 가운데 ` : ''}${n.qty}주 체결${n.venue ? ` (${n.venue})` : ''}` : `${w} 주문이 거부됐어요`, n.code); soon() });
  call('past').then(L => { past = L.map(toOrder); pull() }, () => { /* 지난 내역이 없어도 오늘 것은 보임 */ });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull() });
}
/* 넣기 전 확인. 되면 한 번만 쓰는 주문서({ ok, id, name, account … }), 안 되면 { ok: false, why } */
export const check = (o, venue) => call('check', { code: o.code, side: o.side, qty: o.qty, price: o.price, venue }).catch(e => ({ ok: false, why: e.message || LOST }));
/* 주문서를 보냄. 사람이 단추를 눌렀을 때만 부름 (order.js). 답을 못 받아도 다시 보내지 않음 */
export async function send(slip) {
  told = slip; const r = await call('send', { id: slip.id }).catch(() => ({ state: 'unknown' }));
  if (r.state !== 'unknown') told = null; if (r.state === 'ok' && r.no) keep(r.no); soon(); return r;
}
/* 계좌번호를 이 컴퓨터의 .env에 저장함. 잔고가 받아질 때만 저장됨 */
export const setup = account => call('setup', { account }).catch(e => ({ ok: false, why: e.message || LOST }));
export async function cancel(no) {
  LEAVING.add(no); const r = await call('cancel', { no }).catch(() => ({ state: 'unknown' }));
  setTimeout(() => LEAVING.delete(no), r.state === 'no' ? 0 : 3000); soon(); return r;
}
