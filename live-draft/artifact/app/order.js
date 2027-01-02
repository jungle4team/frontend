// 주문 블록. 주문은 bank.js를 거쳐 팀 백엔드로 나가고, 백엔드가 한국투자증권에 보냄. 진짜 돈으로 하는 주문.
// 스크립트는 이 블록을 누를 수 없음 (main.js의 guard가 사람이 직접 한 입력만 통과시킴).
// AI가 할 수 있는 것은 orderByAI와 orderByReference로 칸을 채우고 확인 단계를 여는 데까지임. 넣는 단추는 사람만 누름
import { sym, account, tickOf, snap, nextOpen, whenText } from '../src/market/index.js';
import { S, A, M, josa, esc, won, pct, cls, fp, money, moneyS, setAccount, go, ACCT, oldAt, BANK, venueOf } from './core.js';
import { capacity, reference, forget, dropSlips } from './team.js';
import * as bank from './bank.js';

const LIFE = 5 * 6e4; // 확인 화면은 5분 동안만 쓸 수 있음. 그 뒤에는 가격이 많이 달라져 있을 수 있어서
const wd = z => z.side === 'buy' ? '매수' : '매도';
const SENDING = new Set(); // 취소를 보낸 지 얼마 안 된 주문. 이 동안은 '보내는 중'
const waits = z => z.state === '확인 중' ? '주문' : z.pending && z.state === '대기' ? '취소' : ''; // 무엇의 답을 기다리는지
const fresh = c => ({ code: c, side: sym(c).noBuy ? 'sell' : 'buy', price: 0, qty: 1, by: '수량', amt: 0, step: 'edit', avg: false, target: null, memo: false, msg: '', list: '대기', ack: '' });
export const F = { now: null };
export const form = () => { const o = F.now?.code === S.sym ? F.now : (F.now = fresh(S.sym)); if (!o.price && !o.touched && !o.said) { const b = book(o.code); o.price = b?.asks[0] && b.bids[0] ? (o.side === 'buy' ? b.asks : b.bids)[0].price : 0 } return o }; // 가격을 아직 못 받았으면 받는 대로 한 번 채움. 양쪽 호가가 다 있을 때만 채우고, 없으면 비워 둠
export const resetForm = c => { F.now = fresh(c) };
/* 거래소를 바꾸면 앞 거래소에서 만든 가격 후보와 주문서를 버리고 확인 단계를 닫음. 산다·판다와 수량은 남기고, 가격은 새 거래소의 호가로 다시 채움.
   늦게 온 앞 거래소의 답은 F.now가 바뀌어서 쓰이지 않음. 이미 보낸 주문(sending)은 결과를 받아야 해서 그대로 둠 */
let moving = null; // AI가 스스로 거래소를 옮기는 주문
export function orderVenue() {
  dropSlips(); const o = F.now; if (!o || o.step === 'sending' || o === moving) return; const shut = o.step === 'confirm' || o.step === 'checking';
  F.now = { ...fresh(o.code), side: o.side, qty: o.qty, by: o.by, amt: o.amt, memo: o.memo, list: o.list, msg: shut ? '거래소를 바꿔서 앞의 주문서를 닫았어요. 다시 확인해 주세요.' : '' };
}
const blank = c => ({ ...fresh(c), touched: false }); // touched: 사람이 직접 적거나 고른 것이 있음
/* 주문이 나가는 거래소는 차트에서 고른 것. 주문 칸의 가격과 호가도 그곳의 것을 씀 */
const spot = () => venueOf() === 'NXT' ? 'NXT' : 'KRX', q = c => M.feed.quote(c, spot());
const book = c => { const b = M.feed.book(c, spot()); return b.state === 'ok' ? b.data : null };
const now = () => ({ open: M.feed.phase() === (spot() === 'NXT' ? '애프터마켓' : '장중'), next: whenText(nextOpen('KR')) });
const kv = (a, b, x = '') => `<div class="kv"${x}><span class="sub">${a}</span><span>${b}</span></div>`;
const lock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
/* 지금 적은 것으로 한 번에 계산. 금액으로 정하면 살 수 있는 만큼을 수량으로 바꿈 */
function calc(o) {
  const k = o.code, x = q(k), B = book(k), price = o.price; if (o.by === '금액' && o.step === 'edit') o.qty = price > 0 ? Math.floor((o.amt || 0) / price + 1e-9) : 0;
  const N = now(), cap = capacity(k, price, spot(), () => go.refresh(['order'])), max = cap?.state === 'ok' && cap.permitted ? Math.min(cap.most, (o.side === 'buy' ? cap.buy : cap.sell) ?? 0) : 0;
  return { k, x, B, price, N, cap, max, why: whyNot(o, N, cap) };
}
/* 이 주문을 넣을 수 없는 까닭. 돈과 수량, 권한은 백엔드가 알려 준 값으로만 봄 */
function whyNot(z, N, c) {
  const y = sym(z.code), price = z.price; if (!BANK.order) return BANK.why; if (y.lost) return '종목 목록에 없는 종목이에요.'; if (y.blocked) return y.blocked; const w = wrongVenue(); if (w) return w; if (!N.open) return `지금은 장이 닫혀 있어요. ${N.next}에 열려요.`;
  const no = M.feed.orderLink(z.code, venueOf()).stop; if (no) return no;
  if (A.now.orders.some(o => o.state === '확인 중')) return '앞에 보낸 주문을 확인하고 있어요. 끝난 뒤에 넣어 주세요.';
  if (!(price > 1)) return '가격을 적어 주세요.'; if (Math.abs(snap(z.code, price) - price) > 1e-6) return `가격은 ${won(tickOf(z.code, price))}원 단위로 적어 주세요.`;
  if (!(z.qty > 0) || z.qty % 1) return '수량을 1주 이상 적어 주세요.'; if (!c || c.state === 'load') return '주문할 수 있는 수량을 확인하고 있어요.'; if (c.state === 'fail') return `주문할 수 있는 수량을 받지 못했어요. ${c.why}`;
  if (!c.permitted) return `오늘 이 종목을 ${spot()}에서 주문할 권한이 백엔드에 없어요.`; if (z.qty > c.most) return `한 번에 ${won(c.most)}주까지 주문할 수 있어요.`;
  return z.side === 'buy' ? z.qty > c.buy ? `이 가격에 살 수 있는 수량은 ${won(c.buy)}주예요.` : null : z.qty > c.sell ? `팔 수 있는 수량은 ${won(c.sell)}주예요.` : null;
}
const wrongVenue = () => { const after = M.feed.phase() === '애프터마켓', v = venueOf(); return v === '통합' ? '차트에서 KRX나 NXT를 골라야 주문할 수 있어요.' : after && v !== 'NXT' ? '지금은 애프터마켓이에요. 차트에서 NXT를 고르면 주문할 수 있어요.' : !after && v === 'NXT' ? 'NXT 주문은 15시 40분부터 20시까지 돼요. 지금은 KRX를 골라 주세요.' : '' };
/* 백엔드가 주문을 확인해서 한 번만 쓰는 주문서를 주면 확인 단계를 엶. 열었으면 '', 못 열었으면 까닭, 그사이 주문 칸이 바뀌었으면 null */
async function toConfirm(o, live = () => true) {
  o.step = 'checking'; go.redraw('order'); const v = spot(); await bank.recheck(); const no = !BANK.order && BANK.why, r = no ? { ok: false, why: no } : await bank.check(o, v); if (F.now !== o || o.step !== 'checking') return null; // 그사이 종목이나 가격, 거래소를 바꿈
  if (!live()) { o.step = 'edit'; go.redraw('order'); return null } // 말로 취소했으면 확인 단계를 열지 않음
  if (!r.ok) { Object.assign(o, { step: 'edit', msg: esc(r.why) }); go.redraw('order'); return r.why }
  Object.assign(o, { step: 'confirm', made: Date.now(), seen: q(o.code).price, ack: '', slip: r }); go.redraw('order'); re(); return '';
}
/* 확인한 주문서를 그대로 보냄. 사람이 '주문 넣기'를 눌렀을 때만 옴 */
async function submit(o) {
  const z = o.slip, who = `${z.name} ${o.side === 'buy' ? '매수' : '매도'} ${won(z.qty)}주`; o.slip = null;
  if (z.venue && z.venue !== spot()) { Object.assign(o, { step: 'edit', msg: '확인하는 사이에 거래소가 바뀌어서 보내지 않았어요.' }); return go.redraw('order') }
  if (z.code !== o.code || z.side !== o.side || z.qty !== o.qty || z.price !== o.price) { Object.assign(o, { step: 'edit', msg: '확인한 내용과 달라져서 보내지 않았어요.' }); return go.redraw('order') }
  o.step = 'sending'; go.redraw('order'); re(); const r = await bank.send(z), here = F.now === o;
  if (r.state === 'no') { if (here) Object.assign(o, { step: 'edit', msg: esc(r.why) }); go.note('주문 거절', `${who}가 접수되지 않았어요. ${r.why}`, z.code) }
  else { if (here) F.now = { ...fresh(z.code), side: z.side, msg: r.state === 'ok' ? '주문이 접수됐어요. 체결되면 알려 드려요' : '' }; go.note(r.state === 'ok' ? '주문 접수' : '주문 확인', r.state === 'ok' ? `${who}를 ${won(z.price)}원에 주문했어요` : `${who}의 답이 늦어요. 접수됐는지 확인하고 있어요. 다시 넣지 말고 기다려 주세요`, z.code) }
  go.redraw('order'); re();
}
/* AI가 알아들은 주문으로 칸을 채우고 확인 단계를 엶. 열었으면 '', 못 열었으면 까닭, 그사이 새로 말했으면 null.
   사람이 확인하던 주문이나 직접 적던 값은 덮어쓰지 않음. said는 말한 문장이고 확인 단계에 그대로 보여서, AI가 매수와 매도를 바꿔 들어도 알아볼 수 있음 */
export const BUSY = '확인하던 주문이 있어요.\n주문을 넣거나 돌아가기를 누른 뒤 다시 말해 주세요.', confirming = () => F.now?.code === S.sym && ['checking', 'confirm', 'sending'].includes(F.now.step);
export async function orderByAI({ code, side, qty, price }, said, live) {
  if (sym(code).code !== code) return '이 종목은 아직 주문할 수 없어요.'; const o = F.now?.code === S.sym ? F.now : null;
  if (confirming()) return BUSY;
  if (o?.touched) return '주문 칸에 직접 적던 것이 있어서 바꾸지 않았어요.\n그 주문을 마친 뒤 다시 말해 주세요.';
  await go.sym(code); if (!live()) return null; if (S.sym !== code) return '종목을 열지 못했어요. 다시 말해 주세요.';
  for (let i = 0; i < 30 && !(q(code).price && q(code).prev); i++) await new Promise(r => setTimeout(r, 200)); if (!live()) return null; // 막 연 종목은 주문할 거래소의 가격이 조금 뒤에 옴
  if (S.tab !== 'my' || !go.toggle('order', true)) { if (S.tab !== 'stock') go.tab('stock'); go.toggle('order', true) }
  const n = F.now = { ...blank(code), side, qty, price, said, tried: true }; for (let i = 0; i < 30 && calc(n).cap?.state === 'load'; i++) await new Promise(r => setTimeout(r, 200)); if (!live() || F.now !== n) return null; let why = calc(n).why; if (!why) { why = await toConfirm(n, live); if (why === null || !live()) return null }
  go.redraw('order'); re(); return why ? `주문 칸은 채웠는데 넣을 수 없어요.\n${why}` : '';
}
/* 가격을 말하지 않은 주문("삼성중공업 1주 사 줘"). 백엔드가 준 지정가 후보를 한 번만 채우고 확인 단계를 엶. 후보가 없으면 가격은 비워 두고 직접 적게 함.
   venue는 말한 거래소이고 없으면 null. 돌려주는 값은 orderByAI와 같음 */
export async function orderByReference({ code, side, qty, venue }, said, live) {
  if (confirming()) return BUSY; if (F.now?.code === S.sym && F.now.touched) return '주문 칸에 직접 적던 것이 있어서 바꾸지 않았어요.\n그 주문을 마친 뒤 다시 말해 주세요.'; if (!BANK.order) return BANK.why;
  await go.sym(code); if (!live()) return null; if (S.sym !== code || sym(code).lost) return '종목을 열지 못했어요. 다시 말해 주세요.';
  if (S.tab !== 'my' || !go.toggle('order', true)) { if (S.tab !== 'stock') go.tab('stock'); go.toggle('order', true) }
  const n = F.now = { ...blank(code), side, qty, price: 0, said, tried: true }, mine = () => live() && F.now === n && !n.touched; n.msg = '지정가로 쓸 호가를 확인하고 있어요'; go.redraw('order');
  const see = async v => { if (S.venue !== v) { moving = n; go.venue(v); moving = null } for (let i = 0; i < 40 && !M.feed.bookReady(code, v); i++) await new Promise(r => setTimeout(r, 200)) }; // 보고 있는 차트의 호가를 받아야 후보가 나옴
  if (venue) await see(venue); else if (venueOf() !== '통합') await see(venueOf());
  let r = null, ask = venue ?? (venueOf() === '통합' ? 'SESSION' : venueOf());
  for (let i = 0; i < 6 && mine(); i++) {
    r = await reference({ code, side, qty, venue: ask }); if (!mine()) break;
    if (r.ok && r.venue !== venueOf()) { ask = r.venue; await see(r.venue); r = null; continue } // 서버가 고른 거래소의 차트로 옮긴 뒤에 다시 물음
    if (r.ok || r.reason !== 'QUOTE_UNAVAILABLE') break; await new Promise(k => setTimeout(k, 700));
  }
  if (!live() || F.now !== n) return null; n.msg = ''; if (n.touched) return '가격을 직접 적으셔서 그대로 뒀어요.';
  if (!r?.ok) { n.msg = esc(r?.why ?? '지금 호가를 확인할 수 없어요. 가격을 직접 적어 주세요.'); go.redraw('order'); return `주문 칸에 종목과 수량을 채웠어요.\n${r?.why ?? '지금 호가를 확인할 수 없어요. 가격을 직접 적어 주세요.'}` }
  n.price = r.price; n.ref = `${r.venue} 최우선 ${side === 'buy' ? '매도' : '매수'}호가 기준`; for (let i = 0; i < 30 && mine() && calc(n).cap?.state === 'load'; i++) await new Promise(k => setTimeout(k, 200)); if (!mine()) return null;
  const why = calc(n).why; if (why) { go.redraw('order'); return `주문 칸은 채웠는데 넣을 수 없어요.\n${why}` } const bad = await toConfirm(n, live); return bad === null || !live() ? null : bad ? `주문 칸은 채웠는데 넣을 수 없어요.\n${bad}` : '';
}
/* 넣기 전에 한 번 더 물어볼 것: 가격이 크게 다르거나, 수량이 너무 많거나, 확인하는 사이에 가격이 움직였을 때. [종류, 글] */
function odd(o, { k, x, B, price }) {
  const L = [], buy = o.side === 'buy', gap = x.price ? (price / x.price - 1) * 100 : 0, all = (buy ? B?.asks : B?.bids)?.reduce((s, r) => s + r.qty, 0);
  if (buy && gap >= 3) L.push(['비쌈', `지금 가격보다 ${gap.toFixed(1)}% 비싸게 사는 주문이에요.`]); else if (!buy && gap <= -3) L.push(['쌈', `지금 가격보다 ${(-gap).toFixed(1)}% 싸게 파는 주문이에요.`]); else if (buy ? gap <= -10 : gap >= 10) L.push(['멂', `지금 가격과 ${Math.abs(gap).toFixed(0)}% 떨어져 있어서 오늘 체결되기 어려워요.`]);
  if (all && o.qty > all) L.push(['많음', `지금 걸려 있는 ${won(all)}주보다 많아요. 여러 가격에 나뉘어 체결되거나 남을 수 있어요.`]);
  if (o.seen && x.price && Math.abs(x.price / o.seen - 1) >= .015) L.push(['움직임', `확인하는 사이에 가격이 ${fp(k, o.seen)}에서 ${josa(fp(k, x.price), '으로')} 움직였어요.`]);
  return L;
}
const keyOf = L => L.map(x => x[0]).join('|');

/* 계좌를 연결하기 전에는 주문 칸의 모양만 흐리게 두고 글만 띄움. inert라 누를 수도, 키보드로 들어갈 수도 없음 */
const veil = html => `<h2><b>주문</b></h2><div class="veil"><div class="veiled" inert>${html.slice(html.indexOf('</h2>') + 5)}</div><div class="veil-msg"><p>KIS API를 연결하면 주문할 수 있어요</p><button data-act="tab" data-v="mypage">연결하기</button></div></div>`;
export function orderView(s) { const html = formView(s); return S.linked ? html : veil(html) }

/* 연결하기 전에는 백엔드에 묻지 않음 */
const IDLE = o => ({ k: o.code, x: q(o.code), B: null, price: o.price, N: { open: true }, cap: null, max: 0, why: BANK.why });
function formView(s) {
  const o = form(), C = S.linked ? calc(o) : IDLE(o), { k, x, B, price, N, max, cap, why } = C, y = sym(k), a = A.now, buy = o.side === 'buy', amt = price * o.qty, h = a.holdings[k], v = account.after(h, o, x.price), u = s.u, col = buy ? 'var(--up)' : 'var(--dn)';
  const ask = B?.asks[0]?.price ?? x.price, bid = B?.bids[0]?.price ?? x.price, live = a.orders.filter(z => z.state === '대기' || z.state === '확인 중'), done = a.orders.filter(z => z.day === account.today() && !live.includes(z));
  const head = `<h2><b>주문</b><span class="tagv${ACCT === '실계좌' ? ' real' : ''}">${ACCT}</span><span class="tagv">${venueOf()}</span><span class="meta">${cap?.state === 'ok' ? buy ? `살 수 있는 돈 <b>${won(cap.cash)}원</b>` : `팔 수 있는 수량 <b>${won(cap.sell)}주</b>` : cap?.state === 'fail' ? '<button data-o="cap" class="tlink">다시 확인</button>' : '확인 중'}</span></h2>`;
  const link = S.linked ? M.feed.orderLink(k, venueOf()) : {};
  if (y.blocked) return head + `<p class="none">${y.blocked}</p>` + lists();
  if (y.noBuy && !h) return head + `<p class="none">${y.noBuy.split('. ')[0].replace(/\.$/, '')}.</p>` + lists(); // 가진 것도 없으면 팔 것도 없음
  const side = `<div class="side"><button data-o="side" data-v="sell" aria-pressed="${!buy}" style="--c:var(--dn);--s:var(--dnS)">팔기<b>${fp(k, bid)}</b></button><button data-o="side" data-v="buy" aria-pressed="${buy}" ${y.noBuy ? `disabled title="${y.noBuy}"` : ''} style="--c:var(--up);--s:var(--upS)">사기<b>${fp(k, ask)}</b></button></div>`;
  const unk = a.orders.find(z => z.code === k && waits(z) && !SENDING.has(z.id)), w = unk ? waits(unk) : '';
  const asking = unk ? `<div class="asking" role="status"><b>${w} 확인 중</b><p>답이 늦어서 ${w === '취소' ? '취소가 ' : ''}접수됐는지 확인하고 있어요. ${w === '취소' ? '그사이 원래 주문이 체결될 수 있어요. ' : ''}끝날 때까지 이 종목 ${wd(unk)}는 막아 둘게요.</p></div>` : '';
  if (o.step === 'sending') return head + side.replaceAll('<button', '<button disabled') + `<div class="ask" role="status"><p class="lead">${y.name} ${won(o.qty)}주 ${buy ? '매수' : '매도'} 주문을 보내고 있어요</p><div class="go2"><button class="main" disabled style="--c:${col}">보내는 중…</button></div></div>` + lists();
  if (o.step === 'checking') return head + side.replaceAll('<button', '<button disabled') + '<div class="ask" role="status"><p class="lead">한도와 잔고를 확인하고 있어요</p></div>' + lists();
  if (o.step === 'confirm') {
    const L = odd(o, C), okd = !L.length || o.ack === keyOf(L), left = Math.max(0, Math.ceil((o.made + LIFE - Date.now()) / 1000));
    return head + side.replaceAll('<button', '<button disabled') + `<div class="ask"><p class="lead">${y.name} ${won(o.qty)}주를<br>${fp(k, price)}원에 ${buy ? '살까요?' : '팔까요?'}</p>`
      + (o.said ? `<blockquote class="said"><small>내가 말한 내용</small>${esc(o.said)}</blockquote>` : '') + kv('종목', `${esc(o.slip.name)} (${k})`)
      + (o.said ? `${kv('주문', `지정가 <b class="${buy ? 'up' : 'dn'}">${buy ? '매수' : '매도'}</b>`)}${kv('수량', won(o.qty) + '주')}${kv('한 주 가격', money(k, price))}${o.ref ? kv('가격 기준', o.ref) : ''}` : '')
      + `${kv('거래소', o.slip.venue === 'NXT' ? 'NXT 애프터마켓' : 'KRX')}${kv('계좌', '<b class="wn">실계좌</b>')}${kv('주문 금액', `<b>${money(k, amt)}</b>`)}`
      + (why || link.warn ? `<ul class="odd" role="alert"><li>${why || link.warn}</li></ul>` : '') + (L.length ? `<ul class="odd" role="alert">${L.map(z => `<li>${z[1]}</li>`).join('')}</ul>` : '')
      + `<div class="go2"><button data-o="back">돌아가기</button>${why ? '<button class="main" disabled>지금은 넣을 수 없어요</button>' : okd ? `<button class="main" data-o="send" style="--c:${col}">실제 ${buy ? '매수' : '매도'} 주문 넣기</button>` : `<button class="main ok" data-o="ack" data-v="${keyOf(L)}" style="--c:var(--ink)">확인했어요. 그래도 넣을게요</button>`}</div></div><div class="lock">${lock}${Math.floor(left / 60)}분 ${String(left % 60).padStart(2, '0')}초 안에 눌러 주세요. 누르면 내 돈으로 진짜 주문이 나가요</div>` + lists();
  }
  const step = (n, val, name) => `<div class="step"><button data-o="step" data-v="${n}-" aria-label="${name} 내리기">−</button><input data-o="${n}" id="${n}${u}" inputmode="decimal" autocomplete="off" aria-label="${name}" value="${val}"><button data-o="step" data-v="${n}+" aria-label="${name} 올리기">+</button></div>`;
  /* 주문 한 줄. 일부만 체결됐으면 된 수량과 남은 수량을 같이 보여 줌 */
  function row(z) {
    const got = z.fills.reduce((t, f) => t + f.qty, 0), at = got && z.state !== '대기' ? z.fills.reduce((t, f) => t + f.price * f.qty, 0) / got : z.price, rest = z.qty - got, w = waits(z), busy = SENDING.has(z.id);
    const num = got && rest ? `<b>${got}주 체결</b>, ${rest}주 ${z.state === '대기' ? '남음' : '취소'}` : `${won(z.qty)}주`, btn = !w && z.state === '대기' && !bank.stuck(z) ? `<button data-o="cancel" data-v="${z.id}">취소</button>` : '';
    const sub = busy ? '' : w === '주문' ? '접수됐는지 확인하고 있어요' : w === '취소' ? '취소가 접수됐는지 확인하고 있어요' : z.state === '대기' && bank.stuck(z) || z.why || '';
    const tag = w === '취소' ? busy ? '취소 보내는 중' : '취소 확인 중' : z.state;
    return `<li><span class="l1"><b class="${z.side === 'buy' ? 'up' : 'dn'}">${wd(z)}</b> <button data-act="sym" data-v="${z.code}">${sym(z.code).name}</button><small class="sub">${z.time.slice(0, 5)}</small></span><span class="l2">${z.kind === '시장가' && !got ? '시장가' : fp(z.code, at)} · ${num}${btn ? `<span class="bt">${btn}</span>` : `<em class="${w || z.state === '거절' ? 'w' : ''}">${tag}</em>`}</span>${sub ? `<small class="sub">${sub}</small>` : ''}</li>`;
  }
  function lists() {
    const wait = o.list === '대기', L = wait ? live : done;
    return `<div class="mine" data-x="9"><h3 class="tx"><button data-o="list" data-v="대기" aria-pressed="${wait}">대기 ${live.length}</button><button data-o="list" data-v="오늘" aria-pressed="${!wait}">오늘 내역 ${done.length}</button></h3><ul class="ords list">${L.map(row).join('') || `<li class="none">${wait ? '기다리는 주문이 없어요' : '오늘 주문이 없어요'}</li>`}</ul></div>`;
  }
  const can = h && buy && price < h.avg, need = o.avg && h && o.target ? account.toAverage(h, price, o.target) : null, byAmt = o.by === '금액';
  const shut = !S.linked ? '' : wrongVenue() ? `<div class="shut"><p>${wrongVenue()}</p></div>` : !N.open ? `<div class="shut"><p>지금은 장이 닫혀 있어요.<br>${N.next}에 열려요.</p></div>` : BANK.fail ? '<div class="shut"><p>잔고를 새로 받지 못했어요.<br>마지막으로 받은 값이에요.</p></div>' : link.stop ? `<div class="shut" role="alert"><p>${link.stop}</p></div>` : link.warn ? `<div class="shut"><p>${link.warn}</p></div>` : oldAt() ? `<div class="shut"><p>시세가 끊겨서 ${oldAt()} 가격이에요.<br>지금 가격과 다를 수 있어요.</p></div>` : '';
  return head + side + (y.noBuy ? `<p class="hint">${y.noBuy}</p>` : '') + asking + shut
    + `<div class="f"><label for="p${u}">지정가</label>${step('p', o.price ? won(o.price) : '', '가격')}</div><div class="f"><select data-o="by" aria-label="수량으로 정하기, 금액으로 정하기" class="by">${['수량', '금액'].map(z => `<option${z === o.by ? ' selected' : ''}>${z}</option>`).join('')}</select>${byAmt ? step('m', o.amt ? won(o.amt) : '', '금액') : step('q', won(o.qty), '수량')}</div>`
    + `<div class="pct" data-x="8">${[10, 25, 50, 100].map(z => `<button data-o="pct" data-v="${z}"${Math.floor(max * z / 100) < 1 ? ' disabled' : ''}>${z === 100 ? '최대' : z + '%'}</button>`).join('')}<span class="sub">${byAmt ? `<b>${won(o.qty)}주</b>` : `최대 ${won(max)}주`}</span></div>`
    + `<div class="sum">${kv('주문 금액', `<b>${money(k, amt)}</b>`)}${cap?.state === 'ok' && cap.permitted ? kv('한 번에 주문할 수 있는 수량', won(cap.most) + '주', ' data-x="11"') : ''}</div>`
    + (h && x.price ? `<div class="sum" data-x="6">${kv('내 평균 단가', `${fp(k, h.avg)}${buy ? ` → <b>${fp(k, v.avg)}</b>` : ''}`)}${kv('지금 손익', `<span class="${cls(v.now)}">${moneyS(k, v.now)} (${pct(v.nowPct)})</span>`)}${buy ? kv('산 뒤 손익', `<span class="${cls(v.then)}">${moneyS(k, v.then)} (${pct(v.thenPct)})</span>`) : kv('팔 때 차익(비용 빼기 전)', `<b class="${cls(v.got)}">${moneyS(k, v.got)}</b>`)}</div>` : '')
    + (h && buy ? `<div class="fold" data-x="13"><button data-o="avg" aria-expanded="${o.avg}">평균 단가 낮추기 계산</button>${o.avg ? (can ? `<div class="in"><div class="f"><label for="t${u}">목표</label>${step('t', o.target ? won(o.target) : '', '목표 평균 단가')}</div>${need ? `${kv('필요한 수량', `<b>${won(need)}주</b>`)}${kv('필요한 돈', money(k, need * price))}<button class="line" data-o="use" data-v="${need}">이 수량을 수량 칸에 넣기</button>` : `<p class="sub">${fp(k, price)}보다 높고 ${fp(k, h.avg)}보다 낮은 값을 적어 주세요.</p>`}</div>` : '<p class="in sub">주문 가격이 내 평균 단가보다 낮아야 평균이 내려가요.</p>') : ''}</div>` : '')
    + (buy ? `<div class="fold" data-x="12"><button data-o="memo" aria-expanded="${o.memo}">사는 이유 적어 두기${a.memos[k] ? '<em>적어 둠</em>' : ''}</button>${o.memo ? `<textarea data-o="memoText" rows="3" maxlength="300" placeholder="나중에 이유가 아직 맞는지 돌아볼 수 있어요">${esc(a.memos[k] ?? '')}</textarea>` : ''}</div>` : '')
    + `<button class="main" data-o="review" style="--c:${col}" ${why ? 'aria-disabled="true"' : ''}>${buy ? '매수' : '매도'}</button>`
    + `<div class="lock" role="status">${o.msg ? `<b>${o.msg}</b>` : why && o.tried ? `<b class="w">${why}</b>` : `${lock}AI는 채우기만 해요. 주문은 직접 눌러야 나가요`}</div>` + lists();
}

/* 사는 이유를 적다가 Enter: 저장하고 접음 */
export function orderMemoDone(t) { form().memo = false; t.blur(); go.redraw('order') }

const num = t => +String(t).replace(/\D/g, '') || 0;
const re = () => go.refresh(['order', 'book']);
/* 취소를 보냄. 자동 실행 멈춤 창에서도 씀. 결과는 백엔드의 답과 주문 내역으로만 알림 */
export const cancelOrders = ids => ids.forEach(takeBack);
async function takeBack(id) {
  const z = A.now.orders.find(v => v.id === id); if (!z?.no || z.pending || z.state !== '대기') return; const who = `${sym(z.code).name} ${wd(z)} ${won(z.left)}주`;
  setAccount(account.leaving(A.now, id)); SENDING.add(id); re(); const r = await bank.cancel(z.no); SENDING.delete(id);
  go.note(r.state === 'ok' ? '주문 취소' : r.state === 'no' ? '취소 안 됨' : '주문 확인', r.state === 'ok' ? `${who} 취소가 접수됐어요. 주문 내역에서 결과를 확인해 주세요` : r.state === 'no' ? `${who}를 취소하지 못했어요. ${r.why}` : `${who} 취소의 답이 늦어요. 주문 내역을 다시 받고 있어요`, z.code); go.redraw('order'); re();
}
/* 1초마다: 확인 화면의 남은 시간을 고치고, 5분이 지나면 주문서를 버림 */
const expire = o => { F.now = { ...fresh(o.code), side: o.side, list: o.list, msg: '5분이 지나서 주문서를 닫았어요. 지금 가격으로 다시 만들어 주세요.' }; go.redraw('order') };
export function orderTick() { const o = F.now; if (o?.step !== 'confirm' || o.code !== S.sym) return; if (Date.now() > o.made + LIFE) expire(o); else go.refresh(['order']) }
export function orderInput(e) { // 글자를 적는 중
  const o = form(), n = e.target.dataset.o, k = S.sym; if (n === 'memoText') return void setAccount({ ...A.now, memos: { ...A.now.memos, [k]: e.target.value } });
  o.touched = true; const v = num(e.target.value); if (n === 'p') o.price = v; else if (n === 'q') o.qty = v; else if (n === 'm') o.amt = v; else if (n === 't') o.target = v; else return;
  o.msg = ''; go.refresh(['order']);
}
export function orderChange(e) { // 다 적었거나 골랐을 때
  const o = form(), n = e.target.dataset.o, k = S.sym, put = v => { e.target.value = v ? won(v) : '' };
  if (n === 'p') put(o.price = snap(k, o.price)); else if (n === 't' && o.target) put(o.target = snap(k, o.target)); else if (n === 'm') put(o.amt); else if (n === 'q') e.target.value = won(o.qty);
  if (e.target.matches('input')) return go.refresh(['order', 'book'], false, true); // 다 적자마자 단추를 눌러도 그 클릭이 살아 있게
  if (n !== 'by') return;
  o.by = e.target.value; if (o.by === '금액') o.amt = Math.round(o.qty * o.price); else o.qty = Math.max(1, o.qty);
  o.touched = true; go.redraw('order');
}
const BYHAND = new Set(['side', 'step', 'pct', 'use']); // 사람이 주문을 직접 만지는 단추
export function orderClick(b) {
  const o = form(), k = S.sym, d = b.dataset, a = A.now, x = q(k), B = book(k); o.msg = ''; if (BYHAND.has(d.o)) o.touched = true;
  switch (d.o) {
    case 'side': { const s = d.v; if (o.side !== s) { o.side = s; o.step = 'edit'; o.tried = false } o.price = s === 'buy' ? B?.asks[0]?.price ?? x.price : B?.bids[0]?.price ?? x.price; break }
    case 'step': { const [n, dir] = d.v, s = dir === '+' ? 1 : -1, move = v => { const t = tickOf(k, v - (s < 0 ? tickOf(k, v) / 2 : 0)); return Math.max(tickOf(k, 1), snap(k, v + s * t)) }; if (n === 'q') o.qty = Math.max(1, o.qty + s); else if (n === 'm') o.amt = Math.max(0, o.amt + s * 1e4); else if (n === 'p') o.price = move(o.price); else o.target = move(o.target ?? Math.round((a.holdings[k].avg + o.price) / 2)); break }
    case 'cap': forget(); break;
    case 'pct': { const n = Math.floor(calc(o).max * d.v / 100); if (n < 1) break; if (o.by === '금액') o.amt = n * o.price; else o.qty = n; break }
    case 'avg': o.avg = !o.avg; if (o.avg && !o.target && a.holdings[k]) o.target = snap(k, (a.holdings[k].avg + o.price) / 2); break;
    case 'use': o.by = '수량'; o.qty = +d.v; o.avg = false; break;
    case 'memo': o.memo = !o.memo; break;
    case 'list': o.list = d.v; break;
    case 'review': { o.tried = true; if (!calc(o).why) return void toConfirm(o); break }
    case 'back': o.step = 'edit'; o.slip = null; break;
    case 'ack': o.ack = d.v; o.ackAt = Date.now(); break;
    case 'send': {
      if (o.step !== 'confirm') return; if (Date.now() > o.made + LIFE) return expire(o); if (Date.now() - (o.ackAt ?? 0) < 450) return; // 확인 단추를 두 번 누른 것이 주문이 되지 않게
      const C = calc(o), L = odd(o, C); if (L.length && o.ack !== keyOf(L)) break; // 그 사이에 달라진 것이 있으면 다시 물어봄
      if (C.why) { o.step = 'edit'; o.tried = true; break }
      return void (o.slip ? submit(o) : expire(o));
    }
    case 'cancel': return cancelOrders([+d.v]);
    default: return;
  }
  go.redraw('order'); re(); go.levels();
}
/* 호가를 누르면 그 값을 가격 칸에 넣음 */
export const pickPrice = v => { const o = form(); o.touched = true; o.price = v; o.step = 'edit'; o.msg = ''; go.redraw('order') };
