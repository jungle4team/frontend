import { esc } from './core.js';

// 계좌 화면을 다시 그려도 요청 도중인 상세 정보와 확인 단추는 한 번만 유지한다.
export function accountDialog(title) {
  const dialog = document.createElement('dialog');
  dialog.className = 'account-detail';
  dialog.dataset.agent = 'off-limits';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = `<header><strong>${esc(title)}</strong><button type="button" autofocus>닫기</button></header><section></section>`;
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.addEventListener('click', e => e.stopPropagation());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
export const detailRow = (label, value) => `<div class="detail-row"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
export const amount = n => n == null ? '미제공' : n.toLocaleString('ko-KR') + '원';
