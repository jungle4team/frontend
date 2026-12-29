// 주문 블록. 예시 계좌에서는 주문이 밖으로 나가지 않고, 실제 계좌(REAL)에서는 bank.js를 거쳐 증권사로 나감.
// 스크립트는 이 블록을 누를 수 없음 (main.js의 guard가 사람이 직접 한 입력만 통과시킴).
// AI가 할 수 있는 것은 orderByAI 하나로, 칸을 채우고 확인 단계를 여는 데까지임. 넣는 단추는 사람만 누름
import { sym, isUS, paper, tickOf, snap, nextOpen, whenText } from '../src/market/index.js';
import { S, A, M, josa, esc, won, pct, cls, ownFp as fp, ownMoney as money, mark, fx, worth, setAccount, go, ACCT, oldAt, REAL, BANK } from './core.js';
import { TEAM } from './real.js';
import { capacity, reference, forget } from './team.js';
import * as bank from './bank.js';

const moneyS = (c, v) => mark(v) + money(c, Math.abs(v)); // 주문은 미국 종목도 달러로 적음
const LIFE = 5 * 6e4; // 확인 화면은 5분 동안만 쓸 수 있음. 그 뒤에는 가격이 많이 달라져 있을 수 있어서
/* 서버의 답이 늦는 상황을 보려면 주소에 ?slow (접수돼 있었음)나 ?lost (접수되지 않았음)를 붙임.
   SEND는 '보내는 중'으로 기다리는 시간, ASK는 그 뒤 접수됐는지 확인하는 데 걸리는 시간 */
const NET = new URLSearchParams(location.search), SLOW = NET.has('slow') || NET.has('lost'), SEND = 2000, ASK = 6000;
const wd = z => z.side === 'buy' ? '매수' : '매도';
const SENDING = new Set(); // 고치기·취소를 보낸 지 얼마 안 된 주문. 이 동안은 '보내는 중'
const isLive = z => z.state === '대기' || z.state === '예약', unsure = z => z.state === '확인 중' || !!z.pending; // unsure: 답을 못 받은 것이 있음
const waits = z => z.state === '확인 중' ? (z.when ? '예약' : '주문') : z.pending && isLive(z) ? (z.pending.what === 'cancel' ? '취소' : '고치기') : ''; // 무엇의 답을 기다리는지
const DAYS = [['0', '오늘까지'], ['7', '1주 동안'], ['30', '1달 동안'], ['90', '3달 동안']];
const day = t => new Date(t + 9 * 36e5).toISOString().slice(0, 10), untilOf = (n, us) => day(Date.now() + (+n + (us && n === '0' ? 1 : 0)) * 864e5), dayText = s => `${+s.slice(5, 7)}월 ${+s.slice(8)}일`; // 미국 장은 자정을 넘겨 끝나서 '오늘까지'가 다음 날
const fresh = c => ({ code: c, side: sym(c).noBuy ? 'sell' : 'buy', kind: '지정가', tif: '없음', price: TEAM ? 0 : q(c).price, qty: 1, by: '수량', amt: 0, op: '이하', at: q(c).price, days: '30', step: 'edit', avg: false, target: null, memo: false, msg: '', amend: null, list: '대기', ack: '' });
export const F = { now: null };
export const form = () => { const o = F.now?.code === S.sym ? F.now : (F.now = fresh(S.sym)); if (!o.price && !o.touched && !o.said) { const b = TEAM && book(o.code); o.price = o.at = !TEAM ? q(o.code).price : b?.asks[0] && b.bids[0] ? (o.side === 'buy' ? b.asks : b.bids)[0].price : 0 } return o }; // 가격을 아직 못 받았으면 받는 대로 한 번 채움. 팀 백엔드에서는 양쪽 호가가 다 있을 때만 채우고, 없으면 비워 둠
export const resetForm = c => { F.now = fresh(c) };
const blank = c => ({ ...fresh(c), touched: false }); // touched: 사람이 직접 적거나 고른 것이 있음
/* 주문이 나가는 거래소. 애프터마켓이면 NXT, 아니면 KRX (서버의 account.mjs와 같음). 주문 칸의 가격과 호가는 그곳의 것을 씀.
   팀 백엔드는 보고 있는 시장으로 주문하므로 차트에서 고른 것을 따름 */
const spot = c => TEAM ? (S.venue === 'NXT' ? 'NXT' : 'KRX') : REAL && M.feed.phase(c) === '애프터마켓' ? 'NXT' : 'KRX', q = c => M.feed.quote(c, spot(c));
const book = c => { const b = M.feed.book(c, spot(c)); return b.state === 'ok' ? b.data : null };
const now = c => ({ open: TEAM ? M.feed.phase(c) === (spot(c) === 'NXT' ? '애프터마켓' : '장중') : M.feed.trading(c), next: whenText(nextOpen(isUS(c) ? 'US' : 'KR')) });
const spec = o => ({ code: o.code, side: o.side, kind: o.kind, tif: o.kind === '지정가' ? o.tif : '없음', price: o.price, qty: o.qty, ...(o.kind === '예약 주문' && { when: { op: o.op, price: o.at }, until: o.days === 'keep' ? o.until : untilOf(o.days, isUS(o.code)) }) });
const kv = (a, b, x = '') => `<div class="kv"${x}><span class="sub">${a}</span><span>${b}</span></div>`;
const lock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
/* 지금 적은 것으로 한 번에 계산. 금액으로 정하면 살 수 있는 만큼을 수량으로 바꿈 */
function calc(o) {
  const k = o.code, x = q(k), B = book(k), price = paper.priceFor(o, x, B); if (o.by === '금액' && o.step === 'edit') o.qty = price > 0 ? Math.floor((o.amt || 0) / price + 1e-9) : 0;
  const sp = spec(o), N = now(k), skip = o.step === 'sending' ? undefined : o.amend ?? undefined, few = o.by === '금액' && o.amt > 0 && !o.qty;
  if (TEAM) { const cap = isUS(k) ? null : capacity(k, price, spot(k), () => go.refresh(['order'])), max = cap?.state === 'ok' && cap.permitted ? Math.min(cap.most, (o.side === 'buy' ? cap.buy : cap.sell) ?? 0) : 0; return { k, x, B, price, sp, N, skip, few, cap, max, why: teamWhy(sp, x, price, N, cap) } }
  return { k, x, B, price, sp, N, skip, few, max: paper.maxQty(A.now, sp, price, fx(), skip), why: REAL && (notYet(sp) || !(x.price && x.prev) && '지금 가격을 받는 중이에요. 잠시 뒤에 다시 눌러 주세요.') || (few ? `한 주에 ${josa(money(k, price), '이라')} 그 금액으로는 ${o.side === 'buy' ? '살' : '팔'} 수 없어요.` : paper.check(A.now, sp, x, price, fx(), skip, N)) };
}
/* 팀 백엔드로 넣는 주문이 안 되는 까닭. 돈과 수량, 권한은 백엔드가 알려 준 값으로만 봄. 화면의 '내 기준'은 쓰지 않음 */
function teamWhy(z, x, price, N, c) {
  const y = sym(z.code), no = notYet(z); if (no) return no; if (y.lost) return '종목 목록에 없는 종목이에요.'; if (y.blocked) return y.blocked; if (!N.open) return `지금은 장이 닫혀 있어요. ${N.next}에 열려요.`;
  if (A.now.orders.some(o => o.state === '확인 중')) return '앞에 보낸 주문을 확인하고 있어요. 끝난 뒤에 넣어 주세요.';
  if (!(price > 1)) return '가격을 적어 주세요.'; if (Math.abs(snap(z.code, price) - price) > 1e-6) return `가격은 ${won(tickOf(z.code, price))}원 단위로 적어 주세요.`;
  if (!(z.qty > 0) || z.qty % 1) return '수량을 1주 이상 적어 주세요.'; if (!c || c.state === 'load') return '주문할 수 있는 수량을 확인하고 있어요.'; if (c.state === 'fail') return `주문할 수 있는 수량을 받지 못했어요. ${c.why}`;
  if (!c.permitted) return `오늘 이 종목을 ${spot(z.code)}에서 주문할 권한이 백엔드에 없어요.`; if (z.qty > c.most) return `한 번에 ${won(c.most)}주까지 주문할 수 있어요.`;
  return z.side === 'buy' ? z.qty > c.buy ? `이 가격에 살 수 있는 수량은 ${won(c.buy)}주예요.` : null : z.qty > c.sell ? `팔 수 있는 수량은 ${won(c.sell)}주예요.` : null;
}
/* 실제 계좌에서 아직 안 되는 주문의 까닭 */
const notYet = z => !BANK.order ? BANK.why : sym(z.code).demo ? '지어낸 종목이라 주문할 수 없어요.' : isUS(z.code) ? '미국 주식 주문은 아직 연결하지 않았어요.' : z.kind !== '지정가' || z.tif !== '없음' ? '실제 계좌에서는 조건 없는 지정가로만 주문할 수 있어요.' : TEAM ? wrongVenue(z.code) : '';
const wrongVenue = c => { const after = M.feed.phase(c) === '애프터마켓'; return S.venue === '통합' ? '차트에서 KRX나 NXT를 골라야 주문할 수 있어요.' : after && S.venue !== 'NXT' ? '지금은 애프터마켓이에요. 차트에서 NXT를 고르면 주문할 수 있어요.' : !after && S.venue === 'NXT' ? 'NXT 주문은 15시 40분부터 20시까지 돼요. 지금은 KRX를 골라 주세요.' : '' };
/* 실제 계좌: 서버가 한도와 잔고를 확인해서 한 번만 쓰는 주문서를 주면 확인 단계를 엶. 열었으면 '', 못 열었으면 까닭, 그사이 주문 칸이 바뀌었으면 null */
async function toConfirm(o) {
  o.step = 'checking'; go.redraw('order'); const r = await bank.check(o, spot(o.code)); if (F.now !== o || o.step !== 'checking') return null; // 그사이 종목이나 가격을 바꿈
  if (!r.ok) { Object.assign(o, { step: 'edit', msg: esc(r.why) }); go.redraw('order'); return r.why }
  Object.assign(o, { step: 'confirm', made: Date.now(), seen: q(o.code).price, ack: '', slip: r }); go.redraw('order'); re(); return '';
}
/* 확인한 주문서를 그대로 보냄. 사람이 '주문 넣기'를 눌렀을 때만 옴 */
async function submit(o) {
  const z = o.slip, who = `${z.name} ${o.side === 'buy' ? '매수' : '매도'} ${won(z.qty)}주`; o.slip = null;
  if (z.venue && z.venue !== spot(o.code)) { Object.assign(o, { step: 'edit', msg: '확인하는 사이에 거래소가 바뀌어서 보내지 않았어요.' }); return go.redraw('order') }
  if (z.code !== o.code || z.side !== o.side || z.qty !== o.qty || z.price !== o.price) { Object.assign(o, { step: 'edit', msg: '확인한 내용과 달라져서 보내지 않았어요.' }); return go.redraw('order') }
  o.step = 'sending'; go.redraw('order'); re(); const r = await bank.send(z), here = F.now === o;
  if (r.state === 'no') { if (here) Object.assign(o, { step: 'edit', msg: esc(r.why) }); go.note('주문 거절', `${who}가 접수되지 않았어요. ${r.why}`, z.code) }
  else { if (here) F.now = { ...fresh(z.code), side: z.side, msg: r.state === 'ok' ? '주문이 접수됐어요. 체결되면 알려 드려요' : '' }; go.note(r.state === 'ok' ? '주문 접수' : '주문 확인', r.state === 'ok' ? `${who}를 ${won(z.price)}원에 주문했어요` : `${who}의 답이 늦어요. 접수됐는지 확인하고 있어요. 다시 넣지 말고 기다려 주세요`, z.code) }
  go.redraw('order'); re();
}
const share = (k, qty, price) => qty * price * (isUS(k) ? fx() : 1) / worth() * 100; // 내 자산에서 차지하는 비중
/* AI가 알아들은 주문으로 칸을 채우고 확인 단계를 엶. 열었으면 '', 못 열었으면 까닭, 그사이 새로 말했으면 null.
   사람이 확인하던 주문이나 직접 적던 값은 덮어쓰지 않음. said는 말한 문장이고 확인 단계에 그대로 보여서, AI가 매수와 매도를 바꿔 들어도 알아볼 수 있음 */
export const BUSY = '확인하던 주문이 있어요.\n주문을 넣거나 돌아가기를 누른 뒤 다시 말해 주세요.', confirming = () => F.now?.code === S.sym && ['checking', 'confirm', 'sending'].includes(F.now.step);
export async function orderByAI({ code, side, qty, price }, said, live) {
  if (sym(code).code !== code) return '이 종목은 아직 주문할 수 없어요.'; const o = F.now?.code === S.sym ? F.now : null;
  if (confirming()) return BUSY;
  if (o?.touched) return '주문 칸에 직접 적던 것이 있어서 바꾸지 않았어요.\n그 주문을 마친 뒤 다시 말해 주세요.';
  await go.sym(code); if (!live()) return null; if (S.sym !== code) return '종목을 열지 못했어요. 다시 말해 주세요.';
  for (let i = 0; REAL && i < 30 && !(q(code).price && q(code).prev); i++) await new Promise(r => setTimeout(r, 200)); if (!live()) return null; // 막 연 종목은 주문할 거래소의 가격이 조금 뒤에 옴
  if (S.tab !== 'my' || !go.toggle('order', true)) { if (S.tab !== 'stock') go.tab('stock'); go.toggle('order', true) }
  const n = F.now = { ...blank(code), side, qty, price, said, tried: true }; for (let i = 0; TEAM && i < 30 && calc(n).cap?.state === 'load'; i++) await new Promise(r => setTimeout(r, 200)); if (!live() || F.now !== n) return null; let why = calc(n).why; if (!why) { if (REAL) { why = await toConfirm(n); if (why === null || !live()) return null } else Object.assign(n, { step: 'confirm', made: Date.now(), seen: q(code).price, ack: '' }) }
  go.redraw('order'); re(); return why ? `주문 칸은 채웠는데 넣을 수 없어요.\n${why}` : '';
}
/* 가격을 말하지 않은 주문("삼성중공업 1주 사 줘"). 백엔드가 준 지정가 후보를 한 번만 채우고 확인 단계를 엶. 후보가 없으면 가격은 비워 두고 직접 적게 함.
   venue는 말한 거래소이고 없으면 null. 돌려주는 값은 orderByAI와 같음 */
export async function orderByReference({ code, side, qty, venue }, said, live) {
  if (confirming()) return BUSY; if (F.now?.code === S.sym && F.now.touched) return '주문 칸에 직접 적던 것이 있어서 바꾸지 않았어요.\n그 주문을 마친 뒤 다시 말해 주세요.'; if (!BANK.order) return BANK.why;
  await go.sym(code); if (!live()) return null; if (S.sym !== code || sym(code).lost) return '종목을 열지 못했어요. 다시 말해 주세요.';
  if (S.tab !== 'my' || !go.toggle('order', true)) { if (S.tab !== 'stock') go.tab('stock'); go.toggle('order', true) }
  const n = F.now = { ...blank(code), side, qty, price: 0, said, tried: true }, mine = () => live() && F.now === n && !n.touched; n.msg = '지정가로 쓸 호가를 확인하고 있어요'; go.redraw('order');
  const see = async v => { if (S.venue !== v) go.venue(v); for (let i = 0; i < 40 && !M.feed.team.ready(code, v); i++) await new Promise(r => setTimeout(r, 200)) }; // 보고 있는 차트의 호가를 받아야 후보가 나옴
  if (venue) await see(venue); else if (S.venue !== '통합') await see(S.venue);
  let r = null, ask = venue ?? (S.venue === '통합' ? 'SESSION' : S.venue);
  for (let i = 0; i < 6 && mine(); i++) {
    r = await reference({ code, side, qty, venue: ask }); if (!mine()) break;
    if (r.ok && r.venue !== S.venue) { ask = r.venue; await see(r.venue); r = null; continue } // 서버가 고른 거래소의 차트로 옮긴 뒤에 다시 물음
    if (r.ok || r.reason !== 'QUOTE_UNAVAILABLE') break; await new Promise(k => setTimeout(k, 700));
  }
  if (!live() || F.now !== n) return null; n.msg = ''; if (n.touched) return '가격을 직접 적으셔서 그대로 뒀어요.';
  if (!r?.ok) { n.msg = esc(r?.why ?? '지금 호가를 확인할 수 없어요. 가격을 직접 적어 주세요.'); go.redraw('order'); return `주문 칸에 종목과 수량을 채웠어요.\n${r?.why ?? '지금 호가를 확인할 수 없어요. 가격을 직접 적어 주세요.'}` }
  n.price = r.price; n.ref = `${r.venue} 최우선 ${side === 'buy' ? '매도' : '매수'}호가 기준`; for (let i = 0; i < 30 && mine() && calc(n).cap?.state === 'load'; i++) await new Promise(k => setTimeout(k, 200)); if (!mine()) return null;
  const why = calc(n).why; if (why) { go.redraw('order'); return `주문 칸은 채웠는데 넣을 수 없어요.\n${why}` } const bad = await toConfirm(n); return bad === null || !live() ? null : bad ? `주문 칸은 채웠는데 넣을 수 없어요.\n${bad}` : '';
}
/* 넣기 전에 한 번 더 물어볼 것: 가격이 크게 다르거나, 수량이 너무 많거나, 확인하는 사이에 가격이 움직였을 때. [종류, 글] */
function odd(o, { k, x, B, price }) {
  const L = [], buy = o.side === 'buy', rsv = o.kind === '예약 주문', base = rsv ? o.at : x.price, gap = base ? (price / base - 1) * 100 : 0, than = rsv ? '조건 가격' : '지금 가격', all = (buy ? B?.asks : B?.bids)?.reduce((s, r) => s + r.qty, 0), sh = buy ? share(k, (A.now.holdings[k]?.qty ?? 0) + o.qty, price) : 0;
  if (o.kind !== '시장가') { if (buy && gap >= 3) L.push(['비쌈', `${than}보다 ${gap.toFixed(1)}% 비싸게 사는 주문이에요.`]); else if (!buy && gap <= -3) L.push(['쌈', `${than}보다 ${(-gap).toFixed(1)}% 싸게 파는 주문이에요.`]); else if (!rsv && (buy ? gap <= -10 : gap >= 10)) L.push(['멂', `지금 가격과 ${Math.abs(gap).toFixed(0)}% 떨어져 있어서 오늘 체결되기 어려워요.`]) }
  if (!rsv && all && o.qty > all) L.push(['많음', `지금 걸려 있는 ${won(all)}주보다 많아요. 여러 가격에 나뉘어 체결되거나 남을 수 있어요.`]);
  if (sh > A.now.limits.weight) L.push(['비중', `사고 나면 이 종목이 내 자산의 ${sh.toFixed(0)}%가 돼요. 내 기준은 ${A.now.limits.weight}%예요.`]);
  if (!rsv && o.seen && x.price && Math.abs(x.price / o.seen - 1) >= .015) L.push(['움직임', `확인하는 사이에 가격이 ${fp(k, o.seen)}에서 ${josa(fp(k, x.price), '으로')} 움직였어요.`]);
  return L;
}
const keyOf = L => L.map(x => x[0]).join('|');

/* KIS API를 연결하기 전에는 주문 칸의 모양만 흐리게 두고 글만 띄움. inert라 누를 수도, 키보드로 들어갈 수도 없음 */
const veil = html => `<h2><b>주문</b></h2><div class="veil"><div class="veiled" inert>${html.slice(html.indexOf('</h2>') + 5)}</div><div class="veil-msg"><p>KIS API를 연결하면 주문할 수 있어요</p><button data-act="tab" data-v="mypage">연결하기</button></div></div>`;
export function orderView(s) { const html = formView(s); return S.linked ? html : veil(html) }

function formView(s) {
  const o = form(), C = calc(o), { k, x, B, price, sp, N, skip, why } = C, y = sym(k), a = A.now, mk = o.kind === '시장가', rsv = o.kind === '예약 주문', buy = o.side === 'buy', amt = price * o.qty, fee = paper.feeOf(k, amt, o.side), max = C.max, cap = C.cap, h = a.holdings[k], v = paper.after(a, sp, price, x), u = s.u, col = buy ? 'var(--up)' : 'var(--dn)', roomy = s.h >= 38;
  const ask = B?.asks[0]?.price ?? x.price, bid = B?.bids[0]?.price ?? x.price, live = a.orders.filter(z => z.state === '대기' || z.state === '예약' || z.state === '확인 중'), ended = a.orders.filter(z => z.state === '만료' && z.when && z.until >= day(Date.now() - 7 * 864e5)), done = a.orders.filter(z => z.day === paper.today() && !live.includes(z) && !ended.includes(z));
  const head = `<h2><b>주문</b><span class="tagv${ACCT === '실계좌' ? ' real' : ''}">${ACCT}</span>${REAL && !isUS(k) ? `<span class="tagv">${spot(k)}</span>` : ''}<span class="meta">${TEAM ? cap?.state === 'ok' ? buy ? `살 수 있는 돈 <b>${won(cap.cash)}원</b>` : `팔 수 있는 수량 <b>${won(cap.sell)}주</b>` : cap?.state === 'fail' ? '<button data-o="cap" class="tlink">다시 확인</button>' : '확인 중' : buy ? `쓸 수 있는 돈 <b>${money(k, Math.floor(paper.freeCash(a, k, skip) * 100) / 100)}</b>` : `팔 수 있는 수량 <b>${paper.sellable(a, k, skip)}주</b>`}</span></h2>`;
  if (y.blocked) return head + `<p class="none">${y.blocked}</p>` + lists();
  if (y.noBuy && !h) return head + `<p class="none">${y.noBuy.split('. ')[0].replace(/\.$/, '')}.</p>` + lists(); // 가진 것도 없으면 팔 것도 없음
  const side = `<div class="side"><button data-o="side" data-v="sell" aria-pressed="${!buy}" style="--c:var(--dn);--s:var(--dnS)">팔기<b>${fp(k, bid)}</b></button><button data-o="side" data-v="buy" aria-pressed="${buy}" ${y.noBuy ? `disabled title="${y.noBuy}"` : ''} style="--c:var(--up);--s:var(--upS)">사기<b>${fp(k, ask)}</b></button></div>`;
  const only = y.noBuy ? `<p class="hint">${y.noBuy}</p>` : '';
  const unk = a.orders.find(z => z.code === k && waits(z) && !SENDING.has(z.id)), w = unk ? waits(unk) : '', edit = w === '취소' || w === '고치기';
  const asking = unk ? `<div class="asking" role="status"><b>${w} 확인 중</b><p>답이 늦어서 ${edit ? w + '가 접수' : w === '예약' ? '저장' : '접수'}됐는지 확인하고 있어요. ${edit ? '그사이 원래 주문이 체결될 수 있어요. ' : ''}끝날 때까지 이 종목 ${wd(unk)}는 막아 둘게요.</p></div>` : '';
  if (o.step === 'sending') return head + side.replaceAll('<button', '<button disabled') + `<div class="ask" role="status"><p class="lead">${y.name} ${o.amend ? `${buy ? '매수' : '매도'} ${rsv ? '예약' : '주문'} 고치기를` : `${won(o.qty)}주 ${buy ? '매수' : '매도'} ${rsv ? '예약을' : '주문을'}`} 보내고 있어요</p><div class="go2"><button class="main" disabled style="--c:${col}">보내는 중…</button></div></div>` + lists();
  if (o.step === 'checking') return head + side.replaceAll('<button', '<button disabled') + '<div class="ask" role="status"><p class="lead">한도와 잔고를 확인하고 있어요</p></div>' + lists();
  if (o.step === 'confirm') {
    const L = odd(o, C), okd = !L.length || o.ack === keyOf(L), left = Math.max(0, Math.ceil((o.made + LIFE - Date.now()) / 1000)), sh = [h ? share(k, h.qty, x.price) : 0, share(k, v.qty, price)].map(z => z.toFixed(1) + '%');
    return head + side.replaceAll('<button', '<button disabled') + `<div class="ask"><p class="lead">${y.name} ${won(o.qty)}주를<br>${rsv ? `${fp(k, o.at)} ${josa(o.op, '이')} 되면 ` : ''}${mk ? '시장가로' : fp(k, price) + (isUS(k) ? '에' : '원에')} ${o.amend ? '고칠까요?' : buy ? '살까요?' : '팔까요?'}</p>`
      + (o.said ? `<blockquote class="said"><small>내가 말한 내용</small>${esc(o.said)}</blockquote>${kv('종목', `${y.name} (${k})`)}${kv('주문', `${o.kind} <b class="${buy ? 'up' : 'dn'}">${buy ? '매수' : '매도'}</b>`)}${kv('수량', won(o.qty) + '주')}${kv('한 주 가격', money(k, price))}${o.ref ? kv('가격 기준', o.ref) : ''}` : '')
      + `${REAL && !o.said ? kv('종목', `${esc(o.slip.name)} (${k})`) : ''}${REAL ? kv('거래소', o.slip.venue === 'NXT' ? 'NXT 애프터마켓' : 'KRX') : ''}${kv('계좌', REAL ? `<b class="wn">${BANK.fake ? '시험용' : '실계좌'} ${o.slip.account}</b>` : ACCT === '실계좌' ? '<b class="wn">실계좌</b>' : ACCT === '예시' ? '예시 계좌' : '모의 계좌')}${kv(mk ? '예상 금액' : '주문 금액', `<b>${money(k, amt)}</b>`)}${isUS(k) ? kv('원화로', won(amt * fx()) + '원') : ''}${kv(buy ? '예상 수수료' : '예상 수수료와 세금', `약 ${money(k, fee)}`)}${o.kind === '지정가' && o.tif !== '없음' ? kv('조건', o.tif === 'IOC' ? '남으면 취소' : '전부 아니면 취소') : ''}${rsv ? kv('유효기간', dayText(sp.until) + '까지') : ''}${kv(buy ? '산 뒤 보유' : '판 뒤 보유', v.qty + '주')}${kv('이 종목 비중', `${sh[0]} → <b>${sh[1]}</b>`)}`
      + (L.length ? `<ul class="odd" role="alert">${L.map(z => `<li>${z[1]}</li>`).join('')}</ul>` : '')
      + `<div class="go2"><button data-o="back">돌아가기</button>${okd ? `<button class="main" data-o="send" style="--c:${col}">${o.amend ? '이대로 고치기' : rsv ? '예약 저장' : (REAL ? '실제 ' : '') + (buy ? '매수 주문 넣기' : '매도 주문 넣기')}</button>` : `<button class="main ok" data-o="ack" data-v="${keyOf(L)}" style="--c:var(--ink)">확인했어요. 그래도 넣을게요</button>`}</div></div><div class="lock">${lock}${Math.floor(left / 60)}분 ${String(left % 60).padStart(2, '0')}초 안에 눌러 주세요. ${REAL ? '누르면 내 돈으로 진짜 주문이 나가요' : '시안이라 실제로는 나가지 않아요'}</div>` + lists();
  }
  const step = (n, val, dis, name) => `<div class="step"><button data-o="step" data-v="${n}-" aria-label="${name} 내리기" ${dis ? 'disabled' : ''}>−</button><input data-o="${n}" id="${n}${u}" inputmode="decimal" autocomplete="off" aria-label="${name}" value="${val}" ${dis ? 'disabled' : ''}><button data-o="step" data-v="${n}+" aria-label="${name} 올리기" ${dis ? 'disabled' : ''}>+</button></div>`;
  const pick = (n, L, cur, label, c = '') => `<select data-o="${n}" aria-label="${label}"${c && ` class="${c}"`}>${L.map(z => `<option value="${z[0]}"${z[0] === cur ? ' selected' : ''}${z[2] ? ' disabled' : ''}>${z[1]}</option>`).join('')}</select>`;
  /* 주문 한 줄. 일부만 체결됐으면 된 수량과 남은 수량을 같이 보여 줌 */
  function row(z) {
    const got = z.fills.reduce((t, f) => t + f.qty, 0), at = got && z.state !== '대기' ? z.fills.reduce((t, f) => t + f.price * f.qty, 0) / got : z.price, b = (n, t) => `<button data-o="${n}" data-v="${z.id}">${t}</button>`, rest = z.qty - got;
    const w = waits(z), busy = SENDING.has(z.id) || (o.step === 'sending' && o.sent === z.id), p = z.pending, cond = x => `${fp(z.code, x.price)} ${josa(x.op, '이')} 되면 `;
    const num = got && rest && z.state !== '예약' ? `<b>${got}주 체결</b>, ${rest}주 ${z.state === '대기' ? '남음' : '취소'}` : `${won(z.qty)}주`, btn = w ? '' : z.state === '대기' ? (REAL ? '' : b('amend', '고치기')) + (bank.stuck(z) ? '' : b('cancel', '취소')) : z.state === '예약' ? b(z.hold ? 'resume' : 'pause', z.hold ? '켜기' : '멈추기') + b('amend', '고치기') + b('cancel', '취소') : ended.includes(z) ? b('forget', '지우기') : '';
    const sub = busy ? '' : w === '주문' ? '접수됐는지 확인하고 있어요' : w === '예약' ? `${cond(z.when)}주문. 저장됐는지 확인하고 있어요` : w === '취소' ? `${z.state === '예약' ? cond(z.when) + '주문. ' : ''}취소가 접수됐는지 확인하고 있어요` : w === '고치기' ? `${p.when ? cond(p.when) : ''}${fp(z.code, p.price)}에 ${p.qty - got}주로 고치기가 접수됐는지 확인하고 있어요` : z.state === '예약' || ended.includes(z) ? `${cond(z.when)}주문${z.until ? `, ${dayText(z.until)}까지` : ''}${z.state === '만료' ? '였어요. 다시 켤 수 없어요' : a.stopped ? ' (자동 실행 멈춤)' : z.hold ? ' (멈춤)' : ''}` : z.state === '대기' && bank.stuck(z) ? bank.stuck(z) : got && z.fee != null ? `${z.why ? z.why + ' ' : ''}낸 ${z.side === 'buy' ? '수수료' : '수수료와 세금'} ${money(z.code, z.fee)}` : z.why ?? '';
    const tag = busy && w ? (w === '취소' || w === '고치기' ? w + ' 보내는 중' : '보내는 중') : w === '취소' || w === '고치기' ? w + ' 확인 중' : z.state;
    return `<li${z.hold || z.state === '만료' ? ' class="off"' : ''}><span class="l1"><b class="${z.side === 'buy' ? 'up' : 'dn'}">${z.side === 'buy' ? '매수' : '매도'}</b> <button data-act="sym" data-v="${z.code}">${sym(z.code).name}</button><small class="sub">${z.time.slice(0, 5)}</small></span><span class="l2">${z.kind === '시장가' && !got ? '시장가' : fp(z.code, at)} · ${num}${btn ? `<span class="bt">${btn}</span>` : `<em class="${w || ['거절', '접수 안 됨'].includes(z.state) ? 'w' : ''}">${tag}</em>`}</span>${sub ? `<small class="sub">${sub}</small>` : ''}</li>`;
  }
  function lists() {
    const wait = o.list === '대기', L = wait ? [...live, ...ended] : done, n = paper.usedCount(a), sh = h ? share(k, h.qty, x.price) : 0;
    return `<div class="mine" data-x="9"><h3 class="tx"><button data-o="list" data-v="대기" aria-pressed="${wait}">대기 ${live.length}</button><button data-o="list" data-v="오늘" aria-pressed="${!wait}">오늘 내역 ${done.length}</button></h3><ul class="ords list">${L.map(row).join('') || `<li class="none">${wait ? '기다리는 주문이 없어요' : '오늘 주문이 없어요'}</li>`}</ul></div>`
      + (roomy && !TEAM ? `<div class="mine" data-x="14"><h3>내 기준</h3>${kv('오늘 주문', `${n} / ${a.limits.count}번`)}${kv('오늘 확정한 손실', `${won(a.loss)} / ${won(a.limits.loss)}원`)}${kv('이 종목 비중', `<span class="${sh > a.limits.weight ? 'up' : ''}">${sh.toFixed(0)}% / ${a.limits.weight}%</span>`)}</div>` : '');
  }
  const can = h && buy && price < h.avg, need = o.avg && h && o.target ? paper.toAverage(h, price, o.target) : null, byAmt = o.by === '금액';
  const shut = !S.linked ? '' : !N.open && !rsv ? `<div class="shut"><p>지금은 장이 닫혀 있어요.<br>${N.next}에 열려요.</p>${REAL ? '' : '<button data-o="rsv">예약으로</button>'}</div>` : REAL && BANK.fail ? '<div class="shut"><p>잔고를 새로 받지 못했어요.<br>마지막으로 받은 값이에요.</p></div>' : oldAt() ? `<div class="shut"><p>시세가 끊겨서 ${oldAt()} 가격이에요.<br>지금 가격과 다를 수 있어요.</p></div>` : y.vi ? '<div class="shut"><p>VI가 발동했어요. 지금은 지정가로만 주문할 수 있어요.</p></div>' : '';
  return head + side + only + asking + shut
    +`<div class="f2">${pick('kind', (REAL ? ['지정가'] : paper.KINDS).map(z => [z, z, z === '시장가' && y.vi]), o.kind, '주문 종류')}${REAL ? '' : o.kind === '지정가' ? pick('tif', [['없음', '조건 없음'], ['IOC', 'IOC, 남으면 취소'], ['FOK', 'FOK, 전부 아니면 취소']], o.tif, '체결 조건') : rsv ? pick('days', o.until ? [['keep', dayText(o.until) + '까지'], ...DAYS] : DAYS, o.days, '예약 유효기간') : ''}</div>`
    + (rsv ? `<div class="f"><label for="w${u}">조건</label><div class="when">${step('w', isUS(k) ? o.at.toFixed(2) : won(o.at), false, '조건 가격')}${pick('op', [['이상', '이상이면'], ['이하', '이하면']], o.op, '조건 방향')}</div></div>` : '')
    + `<div class="f"><label for="p${u}">가격</label>${step('p', mk ? '시장가' : isUS(k) ? o.price.toFixed(2) : o.price ? won(o.price) : '', mk, '가격')}</div><div class="f">${pick('by', [['수량', '수량'], ['금액', '금액']], o.by, '수량으로 정하기, 금액으로 정하기', 'by')}${byAmt ? step('m', o.amt ? won(o.amt) : '', false, '금액') : step('q', won(o.qty), false, '수량')}</div>`
    + `<div class="pct" data-x="8">${[10, 25, 50, 100].map(z => `<button data-o="pct" data-v="${z}"${REAL && Math.floor(max * z / 100) < 1 ? ' disabled' : ''}>${z === 100 ? '최대' : z + '%'}</button>`).join('')}<span class="sub">${byAmt ? `<b>${won(o.qty)}주</b>` : `최대 ${won(max)}주`}</span></div>`
    + `<div class="sum">${kv(mk ? '예상 금액' : '주문 금액', `<b>${money(k, amt)}</b>`)}${isUS(k) ? kv('원화로', won(amt * fx()) + '원') : ''}${kv(buy ? '예상 수수료' : '예상 수수료와 세금', `약 ${money(k, fee)}`, ' data-x="7"')}${TEAM ? cap?.state === 'ok' && cap.permitted ? kv('한 번에 주문할 수 있는 수량', won(cap.most) + '주', ' data-x="11"') : '' : buy ? kv('한 번에 살 수 있는 돈', won(a.limits.per) + '원', ' data-x="11"') : ''}</div>`
    + (h ? `<div class="sum" data-x="6">${kv('내 평균 단가', `${fp(k, h.avg)}${buy ? ` → <b>${fp(k, v.avg)}</b>` : ''}`)}${kv('지금 손익', `<span class="${cls(v.now)}">${moneyS(k, v.now)} (${pct(v.nowPct)})</span>`)}${buy ? kv('산 뒤 손익', `<span class="${cls(v.then)}">${moneyS(k, v.then)} (${pct(v.thenPct)})</span>`) : kv('팔면 확정되는 손익', `<b class="${cls(v.got)}">${moneyS(k, v.got)}</b>`)}</div>` : '')
    + (h && buy ? `<div class="fold" data-x="13"><button data-o="avg" aria-expanded="${o.avg}">평균 단가 낮추기 계산</button>${o.avg ? (can ? `<div class="in"><div class="f"><label for="t${u}">목표</label>${step('t', o.target ? (isUS(k) ? o.target.toFixed(2) : won(o.target)) : '', false, '목표 평균 단가')}</div>${need ? `${kv('필요한 수량', `<b>${won(need)}주</b>`)}${kv('필요한 돈', money(k, need * price))}<button class="line" data-o="use" data-v="${need}">이 수량을 수량 칸에 넣기</button>` : `<p class="sub">${fp(k, price)}보다 높고 ${fp(k, h.avg)}보다 낮은 값을 적어 주세요.</p>`}</div>` : '<p class="in sub">주문 가격이 내 평균 단가보다 낮아야 평균이 내려가요.</p>') : ''}</div>` : '')
    + (buy ? `<div class="fold" data-x="12"><button data-o="memo" aria-expanded="${o.memo}">사는 이유 적어 두기${a.memos[k] ? '<em>적어 둠</em>' : ''}</button>${o.memo ? `<textarea data-o="memoText" rows="3" maxlength="300" placeholder="나중에 이유가 아직 맞는지 돌아볼 수 있어요">${esc(a.memos[k] ?? '')}</textarea>` : ''}</div>` : '')
    + `<button class="main" data-o="review" style="--c:${col}" ${why ? 'aria-disabled="true"' : ''}>${o.amend ? '주문 고치기' : rsv ? (buy ? '매수 예약' : '매도 예약') : buy ? '매수' : '매도'}</button>${o.amend ? '<button class="line" data-o="noamend">고치기 그만두기</button>' : ''}`
    + `<div class="lock" role="status">${o.msg ? `<b>${o.msg}</b>` : why && o.tried ? `<b class="w">${why}</b>` : `${lock}${REAL ? 'AI는 채우기만 해요. 주문은 직접 눌러야 나가요' : 'AI는 채우기만 해요. 시안이라 주문은 안 나가요'}`}</div>` + lists();
}

/* 사는 이유를 적다가 Enter: 저장하고 접음 */
export function orderMemoDone(t) { form().memo = false; t.blur(); go.redraw('order') }

const num = (k, t) => isUS(k) ? +String(t).replace(/[^\d.]/g, '') || 0 : +String(t).replace(/\D/g, '') || 0;
const re = () => go.refresh(['order', 'book']);
/* 주문을 넣은 결과를 알림으로 */
function tell(z) {
  const got = z.fills.reduce((s, f) => s + f.qty, 0), who = `${sym(z.code).name} ${wd(z)}`;
  go.note(got ? '체결' : z.state === '거절' ? '주문 거절' : z.state === '예약' ? '예약' : z.state === '취소' ? '주문 취소' : '주문 접수', z.state === '거절' ? `${who} ${z.qty}주가 거절됐어요. ${z.why}` : z.state === '예약' ? `${who} ${z.qty}주를 예약했어요` : z.state === '취소' ? `${who} ${z.qty}주가 취소됐어요. ${z.why}` : `${who} ${got && z.left ? `${got}주 체결, ${z.left}주 남음` : `${z.qty}주${z.state === '체결' ? ' 체결' : '를 주문했어요'}`}`, z.code);
}
/* 답이 늦을 때: '보내는 중'으로 잠깐 기다린 뒤에도 답이 없으면 '확인 중'이라고 알리고, 접수됐는지 확인함.
   새 주문, 예약, 고치기, 취소가 모두 같음. 화면을 새로 열어도 확인하던 것은 이어서 확인함 (resume) */
function late(id) {
  SENDING.delete(id);
  const z = A.now.orders.find(v => v.id === id); if (!z || !unsure(z)) return;
  if (F.now?.step === 'sending' && F.now.sent === id) F.now = { ...fresh(z.code), side: z.side };
  const w = waits(z), who = `${sym(z.code).name} ${wd(z)}`;
  if (w) go.note('주문 확인', w === '취소' || w === '고치기' ? `${who} ${z.kind === '예약 주문' ? '예약' : '주문'} ${w}의 답이 늦어요. 접수됐는지 확인하고 있어요` : `${who} ${z.qty}주의 답이 늦어요. ${w === '예약' ? '저장' : '접수'}됐는지 확인하고 있어요`, z.code);
  go.redraw('order'); re(); askLater(id);
}
const askLater = id => setTimeout(() => answer(id), ASK);
export const resume = () => !REAL && A.now.orders.forEach(z => unsure(z) && askLater(z.id));
function answer(id) {
  const z = A.now.orders.find(v => v.id === id); if (!z || !unsure(z)) return;
  if (!q(z.code).price) return askLater(id); // 가격을 아직 못 받았으면 조금 뒤에 다시
  const got = !NET.has('lost');
  setAccount(paper.answer(A.now, id, got, q(z.code), book(z.code)));
  const o = A.now.orders.find(v => v.id === id);
  if (z.pending) replied(z, o, got); else placed(o);
  go.redraw('order'); re(); go.levels();
}
/* 늦던 새 주문의 답 */
function placed(o) {
  const who = `${sym(o.code).name} ${wd(o)} ${o.qty}주`;
  if (o.state === '접수 안 됨') go.note('접수 안 됨', `${who}는 ${o.when ? '저장' : '접수'}되지 않았어요. 필요하면 다시 넣어 주세요`, o.code);
  else if (!o.fills.length && (o.state === '대기' || o.state === '예약')) go.note('주문 확인', o.state === '예약' ? `${who} 예약이 저장된 것을 확인했어요` : `${who}가 접수된 것을 확인했어요. 가격이 닿으면 체결돼요`, o.code);
  else tell(o);
}
/* 늦던 고치기·취소의 답. was는 답이 오기 전의 주문 */
function replied(was, z, got) {
  const p = was.pending, w = p.what === 'cancel' ? '취소' : '고치기', who = `${sym(z.code).name} ${wd(z)} ${z.kind === '예약 주문' ? '예약' : '주문'}`;
  const why = z.state === '체결' ? '이미 체결돼서' : !isLive(z) ? '이미 끝나서' : z.state !== p.state ? '그사이 조건이 맞아 주문이 나가서' : '그사이 더 체결돼서'; // 적용하지 못한 까닭
  if (!got) return go.note('접수 안 됨', `${who} ${w}가 접수되지 않았어요. ${isLive(z) ? '원래대로 남아 있어요. 필요하면 다시 눌러 주세요' : `${why} 바뀐 것은 없어요`}`, z.code);
  if (p.what === 'cancel') {
    if (z.state !== '취소') return go.note('주문 확인', `${who}은 ${why} 취소되지 않았어요`, z.code);
    const done = z.qty - z.left;
    return go.note('주문 취소', done ? `${who}에서 ${done}주는 체결됐고, 남은 ${z.left}주가 취소됐어요` : `${who} ${z.qty}주가 취소된 것을 확인했어요`, z.code);
  }
  if (!paper.amendable(was)) return go.note('주문 확인', `${who}은 ${why} 고치지 않았어요`, z.code);
  if (z.fills.length > was.fills.length) return tell(z);
  go.note('주문 확인', `${who}을 ${fp(z.code, z.price)}에 ${z.left}주로 고친 것을 확인했어요`, z.code);
}
/* 고치기·취소를 보냄 (답이 늦는 상황일 때) */
function ask(id, change) { setAccount(paper.request(A.now, id, change)); SENDING.add(id); setTimeout(() => late(id), SEND) }
/* 취소. 답이 늦는 상황이면 바로 취소하지 않고 보내 두기만 하며, 그때는 true. 자동 실행 멈춤 창에서도 씀 */
export function cancelOrders(ids) {
  if (REAL) { ids.forEach(takeBack); return true }
  for (const id of ids) {
    if (SLOW) ask(id, { what: 'cancel' }); else setAccount(paper.cancel(A.now, id));
    if (F.now?.amend === id) F.now.amend = null;
  }
  return SLOW;
}
/* 실제 계좌의 취소. 결과는 증권사의 답과 주문 내역으로만 알림 */
async function takeBack(id) {
  const z = A.now.orders.find(v => v.id === id); if (!z?.no || z.pending || !isLive(z)) return; const who = `${sym(z.code).name} ${wd(z)} ${won(z.left)}주`;
  setAccount(paper.request(A.now, id, { what: 'cancel' })); SENDING.add(id); const r = await bank.cancel(z.no); SENDING.delete(id);
  go.note(r.state === 'ok' ? '주문 취소' : r.state === 'no' ? '취소 안 됨' : '주문 확인', r.state === 'ok' ? `${who} 취소가 접수됐어요. 주문 내역에서 결과를 확인해 주세요` : r.state === 'no' ? `${who}를 취소하지 못했어요. ${r.why}` : `${who} 취소의 답이 늦어요. 주문 내역을 다시 받고 있어요`, z.code); go.redraw('order'); re();
}
/* 1초마다: 확인 화면의 남은 시간을 고치고, 5분이 지나면 주문서를 버림 */
const expire = o => { F.now = { ...fresh(o.code), side: o.side, list: o.list, msg: '5분이 지나서 주문서를 닫았어요. 지금 가격으로 다시 만들어 주세요.' }; go.redraw('order') };
export function orderTick() { const o = F.now; if (o?.step !== 'confirm' || o.code !== S.sym) return; if (Date.now() > o.made + LIFE) expire(o); else go.refresh(['order']) }
export function orderInput(e) { // 글자를 적는 중
  const o = form(), n = e.target.dataset.o, k = S.sym; if (n !== 'memoText') o.touched = true; if (n === 'memoText') { setAccount({ ...A.now, memos: { ...A.now.memos, [k]: e.target.value } }); return }
  if (n === 'p') o.price = num(k, e.target.value); else if (n === 'q') o.qty = num('005930', e.target.value); else if (n === 'm') o.amt = num(k, e.target.value); else if (n === 'w') o.at = num(k, e.target.value); else if (n === 't') o.target = num(k, e.target.value); else return;
  o.msg = ''; go.refresh(['order']);
}
const toRsv = (o, k) => { o.kind = '예약 주문'; o.at = q(k).price; o.op = o.side === 'buy' ? '이하' : '이상' };
export function orderChange(e) { // 다 적었거나 골랐을 때
  const o = form(), n = e.target.dataset.o, k = S.sym, put = v => { e.target.value = v ? (isUS(k) ? v.toFixed(2) : won(v)) : '' };
  if (n === 'p') put(o.price = snap(k, o.price)); else if (n === 'w') put(o.at = snap(k, o.at)); else if (n === 't' && o.target) put(o.target = snap(k, o.target)); else if (n === 'm') put(o.amt); else if (n === 'q') e.target.value = won(o.qty);
  if (e.target.matches('input')) return go.refresh(['order', 'book'], false, true); // 다 적자마자 단추를 눌러도 그 클릭이 살아 있게
  if (n === 'kind') { o.kind = e.target.value; o.msg = ''; if (o.kind === '예약 주문') toRsv(o, k) }
  else if (n === 'tif') o.tif = e.target.value; else if (n === 'op') o.op = e.target.value; else if (n === 'days') o.days = e.target.value;
  else if (n === 'by') { const p = calc(o).price; o.by = e.target.value; if (o.by === '금액') o.amt = isUS(k) ? +(o.qty * p).toFixed(2) : Math.round(o.qty * p); else o.qty = Math.max(1, o.qty) }
  else return;
  o.touched = true; go.redraw('order');
}
const BYHAND = new Set(['side', 'rsv', 'step', 'pct', 'use', 'amend']); // 사람이 주문을 직접 만지는 단추
export function orderClick(b) {
  const o = form(), k = S.sym, d = b.dataset, a = A.now, x = q(k), B = book(k); o.msg = ''; if (BYHAND.has(d.o)) o.touched = true;
  switch (d.o) {
    case 'side': { const s = d.v; if (o.side !== s) { o.side = s; o.step = 'edit'; o.tried = false } o.price = s === 'buy' ? B?.asks[0]?.price ?? x.price : B?.bids[0]?.price ?? x.price; if (o.kind === '예약 주문') o.op = s === 'buy' ? '이하' : '이상'; break }
    case 'rsv': toRsv(o, k); o.tried = false; break;
    case 'step': { const [n, dir] = d.v, s = dir === '+' ? 1 : -1, move = v => { const t = tickOf(k, v - (s < 0 ? tickOf(k, v) / 2 : 0)); return Math.max(tickOf(k, 1), snap(k, v + s * t)) }; if (n === 'q') o.qty = Math.max(1, o.qty + s); else if (n === 'm') o.amt = Math.max(0, o.amt + s * (isUS(k) ? 10 : 1e4)); else if (n === 'p') o.price = move(o.price); else if (n === 'w') o.at = move(o.at); else o.target = move(o.target ?? Math.round((a.holdings[k].avg + o.price) / 2)); break }
    case 'cap': forget(); break;
    case 'pct': { const p = calc(o).price, m = calc(o).max, n = REAL ? Math.floor(m * d.v / 100) : Math.max(1, Math.floor(m * d.v / 100)); if (n < 1) break; if (o.by === '금액') o.amt = Math.ceil(n * p * 100) / 100; else o.qty = n; break }
    case 'avg': o.avg = !o.avg; if (o.avg && !o.target && a.holdings[k]) o.target = snap(k, (a.holdings[k].avg + o.price) / 2); break;
    case 'use': o.by = '수량'; o.qty = +d.v; o.avg = false; break;
    case 'memo': o.memo = !o.memo; break;
    case 'list': o.list = d.v; break;
    case 'review': { o.tried = true; if (!calc(o).why) { if (REAL) return void toConfirm(o); Object.assign(o, { step: 'confirm', made: Date.now(), seen: x.price, ack: '' }) } break }
    case 'back': o.step = 'edit'; o.slip = null; break;
    case 'ack': o.ack = d.v; o.ackAt = Date.now(); break;
    case 'send': {
      if (o.step !== 'confirm') return; if (Date.now() > o.made + LIFE) return expire(o); if (Date.now() - (o.ackAt ?? 0) < 450) return; // 확인 단추를 두 번 누른 것이 주문이 되지 않게
      const C = calc(o), L = odd(o, C); if (L.length && o.ack !== keyOf(L)) break; // 그 사이에 달라진 것이 있으면 다시 물어봄
      if (C.why) { o.step = 'edit'; o.tried = true; break }
      if (REAL) return void (o.slip ? submit(o) : expire(o));
      if (o.amend) {
        const z = a.orders.find(v => v.id === o.amend), more = { when: C.sp.when, until: C.sp.until };
        if (!z || !isLive(z) || z.pending) { F.now = { ...fresh(k), msg: '그사이 주문이 끝나서 고치지 않았어요' }; break }
        if (SLOW) { ask(z.id, { what: 'amend', price: o.price, qty: o.qty, ...more }); o.step = 'sending'; o.sent = z.id; break } // 답이 아직 없음
        setAccount(paper.amend(a, z.id, o.price, o.qty, x, B, more)); F.now = { ...fresh(k), msg: '주문을 고쳤어요' }; break
      }
      const r = paper.place(a, C.sp, x, B, fx(), C.N, SLOW); setAccount(r.account); const z = r.order, got = z.fills.reduce((s, f) => s + f.qty, 0);
      if (z.state === '확인 중') { o.step = 'sending'; o.sent = z.id; setTimeout(() => late(z.id), SEND); break; } // 답이 아직 없음
      F.now = { ...fresh(k), side: o.side, list: z.state === '체결' ? '오늘' : '대기', msg: z.state === '체결' ? `${got}주를 ${o.side === 'buy' ? '샀어요' : '팔았어요'}` : z.state === '거절' ? z.why : z.state === '취소' ? z.why : z.state === '예약' ? `예약했어요. ${a.stopped ? '지금은 자동 실행이 멈춰 있어요' : '조건이 맞으면 주문해요'}` : got ? `${got}주는 바로 됐고, ${z.left}주는 기다려요` : '주문했어요. 가격이 닿으면 체결돼요' };
      tell(z); break;
    }
    case 'cancel': o.msg = cancelOrders([+d.v]) ? '' : '주문을 취소했어요'; break;
    case 'pause': setAccount(paper.pause(a, +d.v, true)); o.msg = '예약을 멈춰 뒀어요'; break;
    case 'resume': setAccount(paper.pause(a, +d.v, false)); o.msg = a.stopped ? '예약을 켰어요. 자동 실행을 다시 켜면 움직여요' : '예약을 다시 켰어요'; break;
    case 'forget': setAccount(paper.forget(a, +d.v)); break;
    case 'amend': { const z = a.orders.find(v => v.id === +d.v); if (!z) break; if (z.code !== k) go.sym(z.code); F.now = { ...fresh(z.code), side: z.side, kind: z.kind, tif: z.tif, price: z.price, qty: z.left, op: z.when?.op ?? '이하', at: z.when?.price ?? z.price, days: z.until ? 'keep' : '30', until: z.until, amend: z.id, msg: `${z.when ? '조건, 가격, 수량을' : '가격과 수량을'} 고친 뒤 주문 고치기를 누르세요` }; break }
    case 'noamend': F.now = fresh(k); break;
    default: return;
  }
  go.redraw('order'); re(); go.levels();
}
export const pickPrice = v => { const o = form(); o.touched = true; o.price = v; if (o.kind === '시장가') o.kind = '지정가'; o.step = 'edit'; o.msg = ''; go.redraw('order') };
