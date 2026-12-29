/* 스크롤바를 숨긴 가로 줄(AI 추천 단추, 홈 지수 줄, 위 메뉴의 내 탭)을 마우스로도 넘김. 휠을 굴리거나 잡고 끌면 넘어가고, 더 있는 쪽 끝은 흐리게 보임.
   손가락으로 미는 것은 브라우저가 그대로 해 줌 */
const ROW = '.nqs,.hm-idx,.mlist';
const over = el => el.scrollWidth > el.clientWidth + 1;
const edges = el => { el.classList.toggle('cl', el.scrollLeft > 1); el.classList.toggle('cr', el.scrollLeft + el.clientWidth < el.scrollWidth - 1) };

/* 줄이 다시 채워지거나 너비가 바뀔 때마다 흐림을 다시 맞춤 */
export function watch(el) {
  const fit = () => edges(el);
  el.addEventListener('scroll', fit, { passive: true });
  new ResizeObserver(fit).observe(el);
  new MutationObserver(fit).observe(el, { childList: true });
}

addEventListener('wheel', e => {
  const row = e.target.closest?.(ROW); if (!row || e.ctrlKey || !over(row)) return;
  e.preventDefault(); row.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
}, { passive: false });

let drag = null;
addEventListener('pointerdown', e => {
  const row = e.target.closest?.(ROW);
  drag = row && e.button === 0 && e.pointerType === 'mouse' && over(row) ? { row, x: e.clientX, left: row.scrollLeft, moved: false } : null;
}, true);
addEventListener('pointermove', e => {
  if (!drag) return; const d = e.clientX - drag.x;
  if (!drag.moved && Math.abs(d) < 5) return; /* 누를 때 손이 조금 떨린 것은 누름으로 봄 */
  drag.moved = true; drag.row.classList.add('dragging'); drag.row.scrollLeft = drag.left - d;
});
/* 끌고 나서 따라오는 누름은 없앰. 끌었을 뿐인데 단추가 눌리면 안 됨 */
function drop() {
  if (!drag) return; const { row, moved } = drag; drag = null; row.classList.remove('dragging'); if (!moved) return;
  const stop = e => { e.stopPropagation(); e.preventDefault() };
  addEventListener('click', stop, true); setTimeout(() => removeEventListener('click', stop, true));
}
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
addEventListener('dragstart', e => { if (e.target.closest?.(ROW)) e.preventDefault() });
