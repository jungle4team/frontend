// 드롭다운 공통. 모양은 index.html에 있고, 여기서는 글쇠와 펼치는 움직임만 맡음
/* 펼친 목록의 항목은 화면의 진짜 요소라서, 그 안에서 누른 Esc 같은 글쇠가 화면의 단축키로 넘어가지 않게 막음 */
addEventListener('keydown', e => { if (e.target.closest?.('option')) e.stopPropagation() }, true);
/* 차트의 메뉴는 누를 때만 움직임. 칸을 다시 그릴 때마다 되풀이되지 않게 CSS 대신 여기서 */
const calm = matchMedia('(prefers-reduced-motion:reduce)');
addEventListener('click', e => {
  const d = e.target.closest?.('.dd>summary')?.parentNode;
  if (!d || d.open || calm.matches) return;
  requestAnimationFrame(() => d.open && d.querySelector('.pop')?.animate([{ opacity: 0, transform: 'translateY(-.25rem) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 140, easing: 'cubic-bezier(.23,1,.32,1)' }));
}, true);
