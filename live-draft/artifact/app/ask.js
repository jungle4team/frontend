// 지우기 전에는 지우는 단추가 그 자리에서 되묻고, 이름을 적을 때는 창을 띄움. 창 모양은 내 탭 만들기 창(.my-dlg)과 같음
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let armed = null;

/* 처음 누르면 단추가 '정말 삭제할까요?'로 늘어나고, 한 번 더 누르면 run. 다른 곳을 누르거나 Esc, 4초가 지나면 그대로 둠.
   more는 함께 지워지는 것을 알려 주는 말(마우스를 올리면 뜸). fit은 늘어난 너비에 맞춰 자리를 다시 잡음 */
export function sure(btn, run, more = '', fit) {
  if (armed?.btn === btn) { if (performance.now() - armed.at < 350) return; armed.off(); return run() } // 두 번 이어 누른 것이 바로 지우지 않게
  armed?.off();
  const was = { tip: btn.getAttribute('title') ?? btn.dataset.tip ?? '', label: btn.getAttribute('aria-label') };
  const say = Object.assign(document.createElement('span'), { textContent: '정말 삭제할까요?' });
  const grow = from => { if (!calm.matches) btn.animate([{ width: from + 'px' }, { width: btn.offsetWidth + 'px' }], { duration: 200, easing: 'cubic-bezier(.23,1,.32,1)' }) };
  const narrow = btn.offsetWidth;
  btn.removeAttribute('title'); if (more) btn.dataset.tip = more; else delete btn.dataset.tip;
  btn.setAttribute('aria-label', `정말 삭제할까요? ${more ? more + '. ' : ''}한 번 더 누르면 지워요`);
  btn.classList.add('sure'); btn.append(say); fit?.(); grow(narrow);
  let timer = 0;
  const wait = () => { timer = setTimeout(() => btn.matches(':hover') ? wait() : off(), 4000) };
  const outside = e => { if (!btn.contains(e.target)) off() };
  const key = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); off() }
    else if (e.repeat && e.target === btn && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); // 누른 채로 두어도 지우지 않음
  };
  function off() {
    if (armed?.btn !== btn) return; armed = null; clearTimeout(timer);
    removeEventListener('pointerdown', outside, true); removeEventListener('keydown', key, true); btn.removeEventListener('focusout', off);
    const wide = btn.offsetWidth; say.remove(); btn.classList.remove('sure');
    if (was.tip) btn.dataset.tip = was.tip; else delete btn.dataset.tip;
    if (was.label == null) btn.removeAttribute('aria-label'); else btn.setAttribute('aria-label', was.label);
    fit?.(); grow(wide);
  }
  addEventListener('pointerdown', outside, true); addEventListener('keydown', key, true); btn.addEventListener('focusout', off);
  armed = { btn, off, at: performance.now() }; wait();
}

const D = document.createElement('dialog'); D.className = 'my-dlg my-ask'; document.body.append(D);
D.addEventListener('keydown', e => e.stopPropagation()); // 창에서 누른 글쇠가 화면의 단축키로 넘어가지 않게
D.addEventListener('click', e => { if (e.target === D || e.target.closest('[data-x]')) D.close() });

/* 이름을 적는 창. 취소하면 null, 아니면 적은 글 */
export function ask({ title, text = '', ok = '확인', name = '', placeholder = '' }) {
  if (D.open) return Promise.resolve(null);
  D.innerHTML = '<form novalidate><h2></h2><p></p><input maxlength="14" aria-label="이름" autocomplete="off" spellcheck="false"><footer><button type="button" class="pl" data-x>취소</button><button type="submit" class="pl ok"></button></footer></form>';
  D.setAttribute('aria-label', title);
  D.querySelector('h2').textContent = title; D.querySelector('p').textContent = text; D.querySelector('.ok').textContent = ok;
  const input = D.querySelector('input'); input.value = name; input.placeholder = placeholder;
  let out = null;
  D.querySelector('form').addEventListener('submit', e => { e.preventDefault(); out = input.value.trim(); D.close() });
  D.showModal(); input.focus(); input.select();
  return new Promise(res => D.addEventListener('close', () => res(out), { once: true }));
}
