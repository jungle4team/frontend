// 글, 구분선, 탭 나누기를 누르면 블록 옆에 뜨는 도구 줄. 글 내용은 여기가 아니라 글 블록에 바로 적음(app/myedit.js)
import { typ } from './multi.js';
import { esc } from './core.js';
import { FONTS, family, loadFonts } from './fonts.js';
import { openPop, closePop, colorPop } from './pop.js';
import { sure } from './ask.js';

const SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 80, 96], ZMIN = 10, ZMAX = 96;
const INK = [['', '기본 색'], ['sub', '회색'], ['teal', '초록'], ['up', '빨강'], ['dn', '파랑']];
const AREA = [['', '영역 회색'], ['blue', '영역 파랑'], ['green', '영역 초록'], ['yellow', '영역 노랑'], ['pink', '영역 분홍']];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const btn = (k, v, name, body, on, off) => `<button data-k="${k}" data-v="${v}" aria-label="${name}" title="${name}"${on == null ? '' : ` aria-pressed="${on}"`}${off ? ' disabled' : ''}>${body}</button>`;
/* 작은 판을 여는 단추 */
const opener = (k, name, body, tip = name, on) => `<button data-k="${k}" data-pop="${k}" aria-label="${name}" title="${tip}" aria-haspopup="dialog"${on == null ? '' : ` aria-pressed="${on}"`}>${body}</button>`;
/* 정해 둔 색과 직접 고르는 색 */
const colors = (L, cur = '') => L.map(([v, n]) => btn('c', v, n, `<i class="sw" data-c="${v}"></i>`, cur === v)).join('')
  + opener('color', '색 직접 고르기', `<i class="sw any"${cur[0] === '#' ? ` style="background:${cur}"` : ''}></i>`, '색 직접 고르기', cur[0] === '#');
const CUT = '<i class="cut" aria-hidden="true"></i>';
const TAIL = CUT + btn('copy', '', '하나 더 놓기', ic('M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5 15a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h7a2 2 0 0 1 2 2'))
  + btn('rm', '', '빼기', ic('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5'));
const font = v => family(v) || 'inherit';
/* 적는 칸의 값은 여기 넣지 않음. 그래야 적는 동안 도구 줄을 새로 그리지 않음 */
const VIEW = {
  txt: o => `<select data-s="f" class="my-font" aria-label="글꼴" title="글꼴" style="font-family:${font(o.f)}">${FONTS.map(([v, n]) => `<option value="${v}" style="font-family:${font(v)}">${n}</option>`).join('')}</select>`
    + `<span class="my-size"><input data-z inputmode="numeric" maxlength="3" autocomplete="off" aria-label="글자 크기" title="글자 크기 (${ZMIN}~${ZMAX})">${opener('size', '크기 목록', ic('m6 9 6 6 6-6'))}</span>`
    + btn('b', '', '굵게', '<b>B</b>', !!o.b) + CUT
    + btn('al', 'l', '왼쪽 정렬', ic('M4 6h16M4 12h10M4 18h13'), o.al === 'l') + btn('al', 'c', '가운데 정렬', ic('M4 6h16M7 12h10M5.5 18h13'), !o.al) + btn('al', 'r', '오른쪽 정렬', ic('M4 6h16M10 12h10M7 18h13'), o.al === 'r') + CUT
    + colors(INK, o.c) + TAIL,
  line: o => btn('d', 'h', '가로선', ic('M4 12h16'), o.d !== 'v') + btn('d', 'v', '세로선', ic('M12 4v16'), o.d === 'v') + CUT
    + btn('ls', 'solid', '실선', ic('M3 12h18'), !o.ls) + btn('ls', 'dashed', '파선', ic('M3 12h4M10 12h4M17 12h4'), o.ls === 'dashed') + btn('ls', 'dotted', '점선', ic('M4 12h.01M9 12h.01M14 12h.01M19 12h.01'), o.ls === 'dotted') + CUT
    + btn('lw', -1, '가늘게', '−') + `<span class="num">${o.w ?? 2}px</span>` + btn('lw', 1, '굵게', '+') + CUT + colors(INK, o.c) + TAIL,
  tabs: o => '<input data-t="n" maxlength="10" aria-label="지금 연 탭의 이름" title="지금 연 탭의 이름" autocomplete="off">'
    + btn('tadd', '', '탭 더하기', ic('M12 5v14M5 12h14'), null, o.n.length >= 6) + btn('tdel', '', '이 탭과 안의 블록 빼기', ic('M5 12h14'), null, o.n.length < 2) + CUT
    + opener('take', '있는 블록 넣기', ic('M12 3v11m0 0-4-4m4 4 4-4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3'), '화면에 있는 블록을 이 탭에 넣기')
    + btn('tpl', '', '내 템플릿으로 저장', ic('M6 4h12v17l-6-4-6 4z')) + CUT + colors(AREA, o.c) + TAIL,
};

/* api: item, shown, editing, rect, set, redraw, apply, change, snapshot, record, flush, copy, remove, candidates, moveInto, count, saveTemplate, toast */
export function tools(cv, api) {
  const T = Object.assign(document.createElement('div'), { className: 'my-tl', hidden: true });
  T.setAttribute('role', 'toolbar'); T.setAttribute('aria-label', '블록 꾸미기'); cv.append(T);
  let id = null, html = '', before = null;
  const opt = () => api.item(id)?.[5] ?? {};
  function draw() {
    const i = id && api.item(id);
    if (!i || !api.editing() || !api.shown(id)) { T.hidden = true; closePop(); return }
    const o = opt(), h = VIEW[typ(id)](o);
    if (o.f) loadFonts();
    if (h !== html || T.dataset.id !== id) { html = h; T.dataset.id = id; T.innerHTML = h }
    const put = (sel, v) => { const n = T.querySelector(sel); if (n && n !== document.activeElement) n.value = v };
    put('[data-t=n]', o.n?.[o.cur ?? 0] ?? ''); put('[data-s=f]', o.f ?? ''); put('[data-z]', o.z ?? 18);
    T.hidden = false;
    /* 블록 위에 두고, 자리가 없으면 아래, 그것도 없으면 블록 안 아래쪽 */
    const [x, y, , bh] = api.rect(id), H = T.offsetHeight;
    let top = y - H - 8;
    if (top < cv.scrollTop) top = y + bh + 8;
    if (top + H > cv.scrollTop + cv.clientHeight) top = y + bh - H - 8;
    T.style.left = clamp(x, 0, cv.clientWidth - T.offsetWidth) + 'px'; T.style.top = top + 'px';
  }
  /* 글을 적는 중이면 거기까지를 먼저 되돌리기 기록에 남김 */
  const set = p => { api.flush(); api.set(id, p, true); api.apply() };
  const setSize = raw => {
    const n = parseInt(raw, 10), input = T.querySelector('[data-z]'); if (!n) { input.value = opt().z ?? 18; return }
    const z = clamp(n, ZMIN, ZMAX); input.value = z;
    if (z !== n) api.toast(`글자 크기는 ${ZMIN}부터 ${ZMAX}까지 정할 수 있어요`);
    if (z !== (opt().z ?? 18)) set({ z });
  };
  function sizeList(anchor) {
    const cur = opt().z ?? 18, root = openPop('size', anchor, `<div class="sz">${SIZES.map(z => `<button data-z="${z}" aria-pressed="${z === cur}">${z}</button>`).join('')}</div>`);
    root?.firstChild.addEventListener('click', e => { const z = e.target.closest('[data-z]')?.dataset.z; if (!z) return; closePop(); setSize(z) });
  }
  /* 화면에 놓인 블록을 골라 지금 연 탭 안으로 */
  function take(anchor, area) {
    const L = api.candidates(area);
    const root = openPop('take', anchor, '<div class="tk">' + (L.length
      ? `<b>이 탭에 넣을 블록</b><ul>${L.map(c => `<li><label><input type="checkbox" value="${c.id}"><span>${esc(c.name)}<small>${esc(c.sub)}</small></span></label></li>`).join('')}</ul><footer><button data-a="all">모두 고르기</button><button class="ok" data-a="put" disabled>넣기</button></footer>`
      : '<b>넣을 블록이 없어요</b><p>밖에 놓인 블록만 넣을 수 있어요. 주문·예약·내역 블록은 가려지지 않게 밖에 둬요.</p>') + '</div>');
    if (!root) return;
    const picked = () => [...root.querySelectorAll('input:checked')].map(x => x.value), ok = root.querySelector('[data-a=put]');
    const sync = () => { const n = picked().length; if (ok) { ok.disabled = !n; ok.textContent = n ? `${n}개 넣기` : '넣기' } };
    root.firstChild.addEventListener('change', sync);
    root.firstChild.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'all') { root.querySelectorAll('input').forEach(x => x.checked = true); sync() }
      else if (a === 'put') { const ids = picked(); closePop(); api.moveInto(area, ids) }
    });
  }
  /* 안에 블록이 있으면 단추가 그 자리에서 한 번 더 물음 */
  function delTab(b) {
    const o = opt(), cur = o.cur ?? 0, n = api.count(id, cur), target = id;
    const drop = () => api.change(target, (i, L) => {
      for (let j = L.length - 1; j >= 0; j--) { const c = L[j][5]; if (c?.p !== i[0]) continue; if ((c.g ?? 0) === cur) L.splice(j, 1); else if (c.g > cur) L[j][5] = { ...c, g: c.g - 1 } }
      i[5] = { ...i[5], n: i[5].n.filter((_, g) => g !== cur), cur: Math.max(0, cur - 1) };
    });
    if (!n) return drop();
    sure(b, drop, `'${o.n[cur]}' 탭과 안의 블록 ${n}개가 빠져요`, () => { T.style.left = clamp(parseFloat(T.style.left), 0, cv.clientWidth - T.offsetWidth) + 'px' });
  }
  T.addEventListener('pointerdown', e => {
    e.stopPropagation();
    if (e.target.closest('.my-font')) loadFonts();
    else if (e.target.closest('button')) e.preventDefault(); // 단추를 눌러도 글 블록의 커서를 그대로 둠
  });
  T.addEventListener('keydown', e => {
    e.stopPropagation(); if (e.key === 'Escape') return e.target.blur();
    if (e.target.matches('.my-font')) loadFonts();
    if (!e.target.matches('[data-z]')) return;
    const step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (e.key === 'Enter') { setSize(e.target.value); e.target.select() } else if (step) { e.preventDefault(); setSize((+e.target.value || 18) + step); e.target.select() }
  });
  T.addEventListener('focusin', e => { if (e.target.dataset.t) before = api.snapshot(); if (e.target.matches('[data-z]')) e.target.select() });
  T.addEventListener('focusout', e => { if (e.target.dataset.t && before) { api.record(before); before = null } });
  T.addEventListener('input', e => {
    if (e.target.matches('[data-z]')) { e.target.value = e.target.value.replace(/\D/g, ''); return }
    if (e.target.dataset.t !== 'n') return; const o = opt(), n = [...o.n]; n[o.cur ?? 0] = e.target.value; api.set(id, { n }); api.redraw(id);
  });
  T.addEventListener('change', e => { const k = e.target.dataset.s; if (k) set({ [k]: e.target.value }); else if (e.target.matches('[data-z]')) setSize(e.target.value) });
  T.addEventListener('click', e => {
    const b = e.target.closest('button[data-k]'); if (!b || b.disabled) return;
    const k = b.dataset.k, v = b.dataset.v, o = opt();
    if (k === 'copy') return api.copy(id);
    if (k === 'rm') return api.remove(id);
    if (k === 'size') return sizeList(b);
    if (k === 'take') return take(b, id);
    if (k === 'tpl') return api.saveTemplate(id);
    if (k === 'color') { api.flush(); const was = api.snapshot(), target = id; return colorPop(b, o.c ?? '', c => { api.set(target, { c }); api.redraw(target); draw() }, () => { api.record(was); api.apply() }) }
    if (k === 'b') set({ b: o.b ? null : 1 });
    else if (k === 'al') set({ al: v === 'c' ? '' : v });
    else if (k === 'c') set({ c: v });
    else if (k === 'ls') set({ ls: v === 'solid' ? '' : v });
    else if (k === 'lw') set({ w: clamp((o.w ?? 2) + +v, 1, 10) });
    else if (k === 'd') { if ((o.d ?? 'h') !== v) api.change(id, i => { const long = Math.max(i[3], i[4]); i[3] = v === 'v' ? 1 : Math.max(12, long); i[4] = v === 'v' ? Math.min(24, Math.max(6, long)) : 1; i[5] = { ...i[5], d: v } }) }
    else if (k === 'tadd') api.change(id, i => { const n = [...i[5].n, `탭 ${i[5].n.length + 1}`]; i[5] = { ...i[5], n, cur: n.length - 1 } });
    else if (k === 'tdel') delTab(b);
  });
  return { el: T, draw, take, get picked() { return id }, pick(next) { if (next === id) return draw(); closePop(); document.activeElement && T.contains(document.activeElement) && document.activeElement.blur(); id = next; draw() } };
}
