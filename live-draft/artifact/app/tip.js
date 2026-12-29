// 툴팁: 화면의 모든 단추·탭·아이콘이 같은 모양을 씀.
// title은 읽어서 data-tip으로 옮겨 브라우저 기본 말풍선이 뜨지 않게 함. 글자가 없는 단추는 title이 없어도 aria-label을 보여 줌
const T = Object.assign(document.createElement('div'), { className: 'tt', popover: 'manual' });
T.setAttribute('role', 'tooltip'); document.body.append(T);

const SEL = '[title],[data-tip],button,summary,[role=button],[role=tab]';
const wordless = el => !/[\p{L}\p{N}]/u.test(el.textContent);
const take = el => {
  const v = el.getAttribute('title'); if (v == null) return;
  el.removeAttribute('title');
  if (!v) { delete el.dataset.tip; return }
  el.dataset.tip = v;
  if (!el.hasAttribute('aria-label') && wordless(el)) el.setAttribute('aria-label', v);
};
const textOf = el => el.dataset.tip || (wordless(el) && el.getAttribute('aria-label')) || '';

let cur = null, timer = 0, warm = -1e9;
const changed = new MutationObserver(() => { if (!cur?.hasAttribute('title')) return; take(cur); if (T.classList.contains('on')) show(cur) });
function hide() {
  clearTimeout(timer);
  if (T.classList.contains('on')) warm = performance.now();
  T.classList.remove('on'); if (T.matches(':popover-open')) T.hidePopover();
}
function leave() { hide(); changed.disconnect(); cur = null }
function show(el) {
  const s = textOf(el); if (!s || !el.isConnected || el.matches('select') && el.querySelector('option:focus')) return hide();
  /* "되돌리기 (Ctrl+Z)"의 글쇠 이름은 따로 흐리게 */
  const m = s.match(/^(.*?)\s*\(((?:Ctrl|Shift|Alt|Esc|Delete)[^)]*)\)(.*)$/s);
  T.textContent = m ? m[1] + m[3] : s;
  if (m) T.append(Object.assign(document.createElement('kbd'), { textContent: m[2] }));
  if (!T.matches(':popover-open')) T.showPopover();
  T.style.left = T.style.top = '0px';
  const r = el.getBoundingClientRect(), w = T.offsetWidth, h = T.offsetHeight, up = r.bottom + 8 + h > innerHeight;
  const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), y = up ? r.top - 8 - h : r.bottom + 8;
  T.style.left = x + 'px'; T.style.top = y + 'px'; T.style.transformOrigin = `${r.left + r.width / 2 - x}px ${up ? '100%' : '0'}`;
  /* 하나를 보고 옆 단추로 옮겨 갈 때는 기다리지도 움직이지도 않음 */
  T.classList.toggle('now', performance.now() - warm < 400);
  void T.offsetWidth; T.classList.add('on');
}
function enter(el) {
  if (el === cur) return;
  leave(); if (!el) return;
  cur = el; take(el); changed.observe(el, { attributes: true, attributeFilter: ['title'] });
  if (performance.now() - warm < 400) show(el); else timer = setTimeout(() => show(el), 350);
}

document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') enter(e.target.closest?.('option') ? null : e.target.closest?.(SEL)) }, true);
document.addEventListener('pointerout', e => { if (cur && !cur.contains(e.relatedTarget)) leave() }, true);
document.addEventListener('focusin', e => { if (e.target.matches?.(':focus-visible:not(option)')) enter(e.target.closest(SEL)) });
document.addEventListener('focusout', leave);
/* 누르거나 글쇠를 치거나 화면이 넘어가면 접음. 마우스가 같은 것 위에 있는 동안에는 다시 뜨지 않음 */
for (const n of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(n, hide, { capture: true, passive: true });
addEventListener('blur', leave);
