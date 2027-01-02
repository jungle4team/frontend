import { esc, won } from './core.js';
import { today, snapshots, snapshot } from './team.js';
import { accountDialog, amount, detailRow } from './account-dialog.js';

const dayMs = 86400000;
const status = s => ({ PENDING: '대조 대기', CONFIRMED: '합계 일치', MISMATCH: '합계 불일치' })[s] ?? '상태 미확인';
const time = at => at ? new Date(at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '미제공';

function detail({ summary: s, positions }) {
  const values = [['총자산', s.totalAssetsKrw], ['순자산', s.netAssetsKrw], ['예수금', s.depositKrw],
    ['D+2 추정 예수금', s.d2EstimatedDepositKrw], ['보유 평가금액', s.holdingsValueKrw],
    ['매입 금액', s.totalPurchaseAmountKrw], ['평가 손익', s.evaluationPnlKrw]];
  const header = `<h3>${esc(s.tradingDate)} · ${status(s.status)}</h3>`;
  const warning = s.status === 'MISMATCH' ? '<p class="warn">계좌 요약과 보유 종목의 합계가 달라요. 저장된 금액을 그대로 표시해요.</p>' : '';
  const rows = positions.map(p => `<tr><th>${esc(p.symbol)}</th><td>${won(p.quantity)}주</td><td>${amount(p.averagePriceKrw)}</td>
    <td>${amount(p.valuationPriceKrw)}</td><td>${amount(p.evaluationAmountKrw)}</td><td>${amount(p.evaluationPnlKrw)}</td></tr>`).join('');
  return header + warning + values.map(([label, n]) => detailRow(label, amount(n))).join('')
    + detailRow('평가 시각', time(s.valuationAt)) + detailRow('조회 시각', time(s.fetchedAt))
    + (positions.length ? `<div class="table-scroll"><table><caption>보유 종목</caption><thead><tr><th>종목</th><th>수량</th><th>평균가</th><th>평가 단가</th><th>평가 금액</th><th>평가 손익</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p>그날 보유한 종목이 없어요.</p>');
}

export function showSnapshots() {
  const dialog = accountDialog('장마감 기록'), end = today();
  const start = new Date(Date.parse(end) - 29 * dayMs).toISOString().slice(0, 10);
  const area = dialog.querySelector('section');
  area.innerHTML = `<form>
    <label>시작일<input name="from" type="date" required max="${end}" value="${start}"></label>
    <label>종료일<input name="to" type="date" required max="${end}" value="${end}"></label>
    <button class="primary">조회</button></form>
    <p>한국 시간 기준 최대 366일 동안 서버에 저장된 거래일만 표시해요.</p>
    <div class="dates" role="status"></div><div class="snapshot" aria-live="polite"></div>`;
  const form = area.querySelector('form'), list = area.querySelector('.dates'), pane = area.querySelector('.snapshot');
  let version = 0;
  form.oninput = () => { version++; list.replaceChildren(); pane.replaceChildren() };
  async function load() {
    const request = ++version, from = form.elements.from.value, to = form.elements.to.value;
    pane.replaceChildren();
    if (!from || !to || from > to || to > today() || Date.parse(to) - Date.parse(from) > 365 * dayMs) {
      list.textContent = '오늘까지 366일 이내의 기간을 골라 주세요.'; return;
    }
    list.textContent = '장마감 기록을 불러오고 있어요.';
    const r = await snapshots(from, to);
    if (!dialog.open || request !== version) return;
    if (!r.ok) { list.textContent = r.why; return }
    if (!r.data.snapshots.length) { list.textContent = '이 기간에 저장된 장마감 기록이 없어요.'; return }
    list.innerHTML = [...r.data.snapshots].reverse().map(s =>
      `<button data-day="${esc(s.tradingDate)}" aria-pressed="false"><span>${esc(s.tradingDate)} · ${status(s.status)}</span><b>${amount(s.totalAssetsKrw)}</b></button>`).join('');
  }
  form.onsubmit = e => { e.preventDefault(); void load() };
  list.onclick = async e => {
    const b = e.target.closest('button[data-day]');
    if (!b) return;
    list.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    const request = ++version;
    pane.textContent = '상세 기록을 불러오고 있어요.';
    const r = await snapshot(b.dataset.day);
    if (!dialog.open || request !== version) return;
    if (r.ok) pane.innerHTML = detail(r.data);
    else pane.textContent = r.status === 404 ? '그날의 장마감 기록을 찾을 수 없어요.' : r.why;
  };
  void load();
}
