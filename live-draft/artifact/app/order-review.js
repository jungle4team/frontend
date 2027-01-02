import { sym, snap } from '../src/market/index.js';
import { A, S, M, BANK, venueOf, esc, won } from './core.js';
import { accountDialog, amount, detailRow } from './account-dialog.js';
import { cancelDraft, sellPlan, sellDraft, canCancel, discard, orderStatus } from './team.js';
import { recheck, send, pull } from './bank.js';

const steps = {
  REVIEW_CANCEL: '남은 매도 주문부터 한 건씩 검토해 주세요. 취소가 확인된 뒤에 매도를 검토할 수 있어요.',
  WAIT_FOR_CANCEL: '취소 결과를 기다리고 있어요. 주문 내역에서 사라져도 취소가 확정된 것은 아니에요.',
  REVIEW_SELL: '거래소는 현재 차트와 같아요. 주문 방식을 고르고 전량 매도 내용을 확인해 주세요.',
  WAIT_FOR_SELL: '이미 전량 매도를 요청했어요. 체결 결과를 확인해 주세요.',
  CHECK_REQUIRED: '주문 상태와 매도 가능 수량을 한국투자증권에서 확인해 주세요.',
  NO_POSITION: '지금은 보유 수량이 없어요.',
  LOCKED: '주문이 잠겼어요. 다시 로그인해 주세요.'
};
const states = { OPEN: '접수됨', PARTIALLY_FILLED: '일부 체결', FILLED: '체결', CANCELED: '취소 확인', REJECTED: '거절', SUBMITTING: '접수 확인 중', UNKNOWN: '한투에서 별도 확인 필요' };
const button = (action, text) => `<button type="button" data-action="${action}">${text}</button>`;
const refresh = button('refresh', '상태 다시 조회');
const summary = code => detailRow('종목', sym(code).name + ' (' + code + ')');

// 여러 건을 골라도 사용자가 각 원주문을 따로 검토한다. 취소 직후 후속 매도를 생성하지 않는다.
export function reviewCancels(ids) {
  const rows = ids.map(id => A.now.orders.find(o => o.id === id && o.can && !o.pending && o.state === '대기')).filter(Boolean);
  if (rows.length) review(null, rows);
}
export function reviewAll(symbol) { review(symbol, []) }

function review(symbol, rows) {
  const dialog = accountDialog(symbol ? '전량 매도 검토' : '주문 취소 검토');
  const area = dialog.querySelector('section');
  let plan, slip, submitted, confirmAt;
  dialog.addEventListener('close', () => { if (slip) discard(slip.id) });
  const message = (text, buttons = '') => { area.innerHTML = `<p role="status">${esc(text)}</p>${buttons}` };
  function checkVenue(code, venue) {
    if (S.sym !== code || venue !== venueOf() || !['KRX', 'NXT'].includes(venue)) return '종목 상세에서 해당 종목의 KRX 또는 NXT 차트를 열어 주세요.';
    return M.feed.orderLink(code, venue).stop;
  }
  function showPlan(p) {
    const v = venueOf(), stop = checkVenue(p.symbol, v);
    const items = p.pendingSells.map((o, i) => detailRow(`${o.venue ?? '거래소 미확인'} · ${o.orderNo}`, `잔량 ${won(o.remainingQuantity)}주`)
      + (p.step === 'REVIEW_CANCEL' && canCancel(o) ? button('cancel-' + i, '이 주문 취소 검토') : '')).join('');
    const input = p.step !== 'REVIEW_SELL' ? '' : stop ? `<p>${esc(stop)}</p>` :
      `<div class="sell-input"><label>${v} 지정가<input type="number" step="1" min="2" inputmode="numeric" aria-label="한 주 가격" placeholder="한 주 가격(원)"></label>
      ${button('limit', '지정가 매도 검토')}${v === 'KRX' ? button('market', '시장가 매도 검토') : ''}</div>`;
    area.innerHTML = summary(p.symbol) + detailRow('보유 수량', won(p.heldQuantity) + '주')
      + detailRow('매도 가능 수량', won(p.sellableQuantity) + '주')
      + `<p>${steps[p.step] ?? steps.CHECK_REQUIRED}</p>` + items + input + refresh;
  }
  async function load() {
    if (slip) discard(slip.id);
    slip = plan = null;
    message('주문 상태를 확인하고 있어요.');
    await recheck();
    if (!dialog.open) return;
    if (!BANK.order) return message(BANK.why, refresh);
    if (symbol) {
      const r = await sellPlan(symbol);
      if (!dialog.open) return;
      if (!r.ok) return message(r.why, refresh);
      plan = r.data; showPlan(plan);
    } else {
      area.innerHTML = '<p>취소할 원주문을 골라 주세요. 남은 수량을 다시 조회해요.</p>' + rows.map((o, i) =>
        summary(o.code) + detailRow(o.venue + ' · ' + o.no, (o.side === 'buy' ? '매수 ' : '매도 ') + won(o.left) + '주')
        + button('cancel-' + i, '취소 내용 확인')).join('');
    }
  }
  async function draft(action) {
    const index = Number(action.split('-')[1]), row = (plan ? plan.pendingSells : rows)[index];
    let input;
    if (action === 'market' || action === 'limit') {
      const venue = venueOf(), stop = checkVenue(symbol, venue);
      if (stop) return message(stop, refresh);
      const limitPrice = action === 'limit' ? area.querySelector('input').valueAsNumber : null;
      if (action === 'limit' && (!Number.isSafeInteger(limitPrice) || limitPrice <= 1 || snap(symbol, limitPrice) !== limitPrice))
        return message('호가 단위에 맞는 지정가를 입력해 주세요.', refresh);
      input = { kind: action === 'limit' ? 'LIMIT' : 'MARKET', venue, limitPrice };
    } else if (row) input = { kind: 'CANCEL', venue: row.venue, row };
    else return;
    message('주문서를 확인하고 있어요.');
    await recheck();
    if (!dialog.open) return;
    if (!BANK.order) return message(BANK.why, refresh);
    const r = await (plan ? sellDraft(plan, input) : cancelDraft(row));
    if (!dialog.open) { if (r.ok) discard(r.id); return }
    if (!r.ok) return message(r.why, refresh);
    slip = { ...r, name: sym(r.code).name };
    const cancel = r.kind === 'CANCEL', side = r.side === 'buy' ? '매수' : '매도';
    area.innerHTML = summary(r.code) + detailRow('실계좌 · ' + r.venue, side + (cancel ? ' 주문 취소' : ' 주문'))
      + (cancel ? detailRow('원주문번호', r.originalOrderNo) : detailRow('주문 방식', r.kind === 'LIMIT' ? '지정가 ' + amount(r.price) : '시장가'))
      + detailRow(cancel ? '취소 수량' : '전량 매도 수량', won(r.qty) + '주')
      + (cancel ? '' : detailRow('예상 단가', amount(r.estimatedPrice)) + detailRow('예상 금액', amount(r.expectedAmount)))
      + detailRow('확인 기한', new Date(r.until).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' }))
      + `<p>${cancel ? '접수 후에도 취소되기 전에 체결될 수 있어요.' : '실제 체결 금액은 달라질 수 있어요.'}</p>`
      + button('refresh', '돌아가기') + `<button class="primary" data-action="confirm" disabled>${cancel ? '실제 취소 요청 보내기' : '실제 전량 매도 주문 넣기'}</button>`;
    const confirm = area.querySelector('[data-action="confirm"]');
    confirmAt = performance.now() + 600;
    setTimeout(() => { confirm.disabled = false }, 600);
  }
  async function inspect() {
    message('접수한 주문의 상태를 읽고 있어요.');
    const [r] = await Promise.all([orderStatus(submitted.id), pull()]);
    if (!dialog.open) return;
    const next = (symbol || rows.length) && r.ok && ['CANCELED', 'REJECTED', 'FILLED'].includes(r.data.state);
    message(r.ok ? '주문 상태 · ' + (states[r.data.state] ?? '확인 중') : r.why,
      button('status', '주문 상태 확인') + (next ? button('refresh', symbol ? '전량 매도 조건 다시 조회' : '다음 취소 검토') : ''));
  }
  async function confirm() {
    if (!slip || performance.now() < confirmAt) return;
    if (slip.kind !== 'CANCEL' && checkVenue(slip.code, slip.venue)) return message('시세 연결 또는 거래소가 바뀌었어요. 다시 검토해 주세요.', refresh);
    submitted = slip; slip = null;
    message('실계좌 요청을 보내고 있어요.');
    const result = await send(submitted);
    if (result.state === 'ok') {
      rows = rows.filter(o => o.no !== submitted.originalOrderNo || o.venue !== submitted.venue);
      await inspect();
    } else if (result.state === 'unknown') {
      message('접수 결과를 확인하고 있어요. 다시 보내지 마세요.', button('status', '주문 상태 확인'));
    } else message(result.why, refresh);
  }
  area.onclick = e => {
    const b = e.target.closest('button[data-action]');
    if (!e.isTrusted || !b || b.disabled) return;
    const a = b.dataset.action;
    if (a === 'refresh') return void load();
    if (a === 'status') return void inspect();
    if (a === 'confirm') return void confirm();
    void draft(a);
  };
  void load();
}
