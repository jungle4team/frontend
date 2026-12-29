// 블록 도구 줄에서 여는 작은 판(크기 목록, 색 고르기, 블록 고르기). 화면 맨 위 층에 띄워서 어디서도 잘리지 않음
const P = Object.assign(document.createElement('div'), { className: 'my-pop', popover: 'manual' });
document.body.append(P);
const calm = matchMedia('(prefers-reduced-motion:reduce)');
let key = null, done = null;
export const popKey = () => key;
export function closePop() {
  if (!key) return;
  const f = done; key = done = null; if (P.matches(':popover-open')) P.hidePopover(); P.replaceChildren(); f?.();
}
/* name이 같은 판이 열려 있으면 닫음. 아니면 anchor 아래(자리가 없으면 위)에 열고 판의 요소를 돌려줌 */
export function openPop(name, anchor, html, onClose) {
  const same = key === name; closePop(); if (same) return null;
  key = name; done = onClose; P.innerHTML = html; P.dataset.kind = name; P.showPopover();
  const r = anchor.getBoundingClientRect(), w = P.offsetWidth, h = P.offsetHeight, up = r.bottom + 6 + h > innerHeight && r.top - 6 - h > 0;
  const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), y = up ? r.top - 6 - h : Math.min(r.bottom + 6, innerHeight - h - 8);
  P.style.left = x + 'px'; P.style.top = y + 'px';
  if (!calm.matches) P.animate([{ opacity: 0, transform: `translateY(${up ? '' : '-'}.3rem) scale(.97)` }, { opacity: 1, transform: 'none' }], { duration: 150, easing: 'cubic-bezier(.23,1,.32,1)' });
  return P;
}
export const popEl = P;
/* 판 밖을 누르거나 Esc를 누르면 닫음. 판을 연 단추는 단추 쪽에서 다시 눌러 닫음 */
addEventListener('pointerdown', e => { if (key && !P.contains(e.target) && !e.target.closest?.(`[data-pop="${key}"]`)) closePop() }, true);
addEventListener('keydown', e => { if (!key) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePop() } else if (P.contains(e.target)) e.stopPropagation() }, true);
P.addEventListener('pointerdown', e => e.stopPropagation());

/* ───────── 색 고르기: 자주 쓰는 색, 진하기와 밝기 칸, 색상 막대, 색 코드 ───────── */
const QUICK = ['#111111', '#5f6368', '#c62828', '#ef6c00', '#c99a2e', '#2e7d32', '#00897b', '#1565c0', '#3949ab', '#8e24aa', '#d81b60', '#8d6e63'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toHex = (h, s, v) => { const f = n => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0') }; return '#' + f(5) + f(3) + f(1) };
const toHsv = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b); const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, v ? d / v : 0, v] };
export function colorPop(anchor, value, onPick, onClose) {
  const root = openPop('color', anchor, `<div class="cpick"><div class="cp-quick">${QUICK.map(c => `<button data-c="${c}" style="--c:${c}" aria-label="색 ${c}"></button>`).join('')}</div>`
    + '<div class="cp-sv" tabindex="0" aria-label="진하기와 밝기. 방향키로 바꿈"><i></i></div><input class="cp-h" type="range" min="0" max="359" aria-label="색상">'
    + '<div class="cp-row"><i class="cp-now"></i><input class="cp-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="색 코드"></div></div>', onClose);
  if (!root) return;
  const sv = root.querySelector('.cp-sv'), hue = root.querySelector('.cp-h'), hex = root.querySelector('.cp-hex'), now = root.querySelector('.cp-now');
  let [h, s, v] = toHsv(/^#[0-9a-f]{6}$/i.test(value) ? value : '#00897b');
  const draw = () => {
    const c = toHex(h, s, v);
    sv.style.setProperty('--hue', `hsl(${h} 100% 50%)`); sv.firstChild.style.cssText = `left:${s * 100}%;top:${(1 - v) * 100}%;background:${c}`;
    hue.value = Math.round(h); now.style.background = c; if (document.activeElement !== hex) hex.value = c;
  };
  const pick = () => { draw(); onPick(toHex(h, s, v)) };
  const at = e => { const r = sv.getBoundingClientRect(); s = clamp((e.clientX - r.left) / r.width, 0, 1); v = 1 - clamp((e.clientY - r.top) / r.height, 0, 1); pick() };
  sv.addEventListener('pointerdown', e => { e.preventDefault(); sv.setPointerCapture(e.pointerId); at(e); sv.onpointermove = at; sv.onpointerup = sv.onpointercancel = () => { sv.onpointermove = null } });
  sv.addEventListener('keydown', e => { const d = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, .02], ArrowDown: [0, -.02] }[e.key]; if (!d) return; e.preventDefault(); s = clamp(s + d[0], 0, 1); v = clamp(v + d[1], 0, 1); pick() });
  hue.addEventListener('input', () => { h = +hue.value; if (s < .05) s = .8; if (v < .15) v = .7; pick() });
  hex.addEventListener('input', () => { const t = hex.value.trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{6}$/i.test(t)) { [h, s, v] = toHsv(t); pick() } });
  hex.addEventListener('change', draw);
  root.querySelector('.cp-quick').addEventListener('click', e => { const c = e.target.closest('[data-c]')?.dataset.c; if (!c) return; [h, s, v] = toHsv(c); pick() });
  draw();
}
