// 내 탭: 위 메뉴에 놓는 탭들과 새 탭 만들기 창. 블록을 놓고 고치는 것은 app/myedit.js
import { S, $, $$, esc, go, STOCK } from './core.js';
import { apply, stack, myTabs, myOpen, myAdd, myRemove, myRestore, PRESETS, presetBlocks, absOf, shown, MYMAX } from './layout.js';
import { userSets } from './mysets.js';

const NAV = $('#mtabs');
const gone = new Map(); // 지운 탭. 알림마다 자기 탭을 되살림
/* 블록이 하나도 없는 탭에서 무엇을 하면 되는지 알림. 글은 app/myedit.js가 넣음 */
const EMPTY = Object.assign(document.createElement('p'), { className: 'my-empty', hidden: true });
$('#cv').append(EMPTY);

/* 넘겨야 보이는 탭이 있는 쪽 끝을 흐리게 */
const fade = () => { const l = NAV.querySelector('.mlist'); if (!l) return; l.classList.toggle('cl', l.scrollLeft > 1); l.classList.toggle('cr', l.scrollLeft + l.clientWidth < l.scrollWidth - 1) };
NAV.addEventListener('scroll', fade, true); addEventListener('resize', fade); // 탭이 많으면 바퀴나 끌기로 넘김(app/slide.js)

let drawn = '';
function draw() {
  const on = (S.tab === 'stock' ? S.opener : S.tab) === 'my', L = S.linked ? myTabs() : [], full = L.length >= MYMAX;
  const html = !S.linked ? '<button class="mt locked" data-tab="내 탭" title="KIS API를 연결하면 쓸 수 있어요">내 탭</button>'
    : `<div class="mlist">${L.map(t => `<button class="mt" data-mt="open" data-v="${t.id}" aria-pressed="${on && t.on}" title="${esc(t.name)}">${esc(t.name)}</button>`).join('')}</div><button class="mt add" data-mt="new" aria-haspopup="dialog"${full ? ` disabled title="탭은 ${MYMAX}개까지 만들 수 있어요"` : ''}>+ 내 탭</button>`;
  if (html !== drawn) {
    const x = NAV.querySelector('.mlist')?.scrollLeft ?? 0; drawn = html; NAV.innerHTML = html;
    const l = NAV.querySelector('.mlist'), t = l?.querySelector('[aria-pressed=true]'); if (l) { l.scrollLeft = x; if (t) l.scrollLeft = Math.max(Math.min(l.scrollLeft, t.offsetLeft), t.offsetLeft + t.offsetWidth - l.clientWidth) }
  }
  fade();
}
/* 화면이 바뀔 때마다 부름 */
export function syncStrip() {
  NAV.hidden = !!$('#menu').hidden; // 마이페이지와 설정에서는 위 메뉴와 함께 숨김
  EMPTY.hidden = !(S.tab === 'my' && S.linked) || S.my.length > 0;
  draw();
}
/* 탭을 지움. 바로 지우고 알림에서 되돌릴 수 있게 함 */
export function removeTab(id) { const x = myRemove(id); if (!x) return; gone.set(String(id), x); if (myTabs().length) apply(); else go.tab('home'); /* 마지막 탭을 지우면 홈으로 */ go.toast('내 탭', `'${x.t.name}' 탭을 지웠어요`, undefined, [['mytabUndo', String(id), '되돌리기']], '') }
/* 알림의 되돌리기 */
export function restoreTab(v) { const x = gone.get(String(v)); if (!x || myTabs().length >= MYMAX) return; gone.delete(String(v)); myRestore(x); S.tab === 'my' ? apply() : go.tab('my') }

/* ───────── 새 탭 만들기 ───────── */
const GROUP = [['새로 꾸미기', ['blank', 'mix', 'trade', 'short', 'crash']], ['있는 화면 그대로', ['stock', 'account']]];
const ABOUT = { blank: '블록을 직접 골라 담기', mix: '관심종목, 차트, 주문, 내 주식', trade: '차트, 호가, 주문, 투자자', short: '1분봉, 체결, 호가, 주문, 관심종목', crash: '관심종목, 차트, 종목 정보, 움직임, 수급' };
/* 배치 그림. 가로 48칸 세로 24칸을 그대로 줄여 그림. 종목을 보는 블록은 초록 칸 */
const thumb = L => `<span class="my-th" aria-hidden="true">${L.length ? L.map(([k, x, y, w, h]) => `<b class="${STOCK.includes(k) ? 's' : ''}" style="left:${x / 48 * 100}%;top:${y / 24 * 100}%;width:${w / 48 * 100}%;height:${h / 24 * 100}%"></b>`).join('') : '<span>+</span>'}</span>`;
const card = k => `<button type="button" class="my-tp" data-tp="${k}" aria-pressed="false">${thumb(flat(PRESETS[k].my(false)))}<strong>${PRESETS[k].label.replace(' 그대로', '')}</strong>${ABOUT[k] ? `<small>${ABOUT[k]}</small>` : ''}</button>`;
/* 저장해 둔 템플릿과 모음으로도 탭을 만듦. 왼쪽 위에 붙여서 놓음 */
const placed = items => { const L = structuredClone(items), top = L.filter(i => !i[5]?.p), x0 = Math.min(...top.map(i => i[1])), y0 = Math.min(...top.map(i => i[2])); for (const i of top) { i[1] -= x0; i[2] -= y0 } return L };
const flat = L => L.filter(i => shown(L, i)).map(i => [i[0].split('~')[0], ...absOf(L, i)]);
const mineCard = s => `<button type="button" class="my-tp" data-tp="set:${s.id}" aria-pressed="false">${thumb(flat(placed(s.items)))}<strong>${esc(s.name)}</strong><small>블록 ${s.items.length}개</small></button>`;
const setOf = k => userSets().find(s => 'set:' + s.id === k);
const DLG = document.createElement('dialog');
DLG.className = 'my-dlg'; DLG.setAttribute('aria-label', '내 탭 만들기'); document.body.append(DLG);
let kind = 'blank';
const pickKind = k => { kind = k; $$('.my-tp', DLG).forEach(b => b.setAttribute('aria-pressed', b.dataset.tp === k)); DLG.querySelector('input').placeholder = `탭 이름 (비워 두면 '${(setOf(k) ?? PRESETS[k]).name}')` };
export function openNew() {
  const own = userSets();
  DLG.innerHTML = `<form novalidate><header><h2>내 탭 만들기</h2><button type="button" data-x aria-label="닫기">×</button></header><input name="name" maxlength="14" aria-label="탭 이름" autocomplete="off" spellcheck="false">${GROUP.map(([g, K]) => `<h3>${g}</h3><div class="my-tps">${K.map(card).join('')}</div>`).join('')}${own.length ? `<h3>내 템플릿</h3><div class="my-tps">${own.map(mineCard).join('')}</div>` : ''}<footer><button type="button" class="pl" data-x>취소</button><button type="submit" class="pl ok">만들기</button></footer></form>`;
  pickKind('blank'); DLG.showModal(); DLG.querySelector('input').focus();
}
function make() {
  const own = setOf(kind), name = DLG.querySelector('input').value.trim() || (own ?? PRESETS[kind]).name, id = myAdd(name, own ? placed(own.items) : presetBlocks(kind, false)); DLG.close(); if (id == null) return;
  if (S.tab === 'my') apply(); else go.tab('my');
  if (!stack()) go.myEdit?.(); // 만들자마자 옮기고 넣을 수 있게 편집으로 엶
}
DLG.addEventListener('click', e => { if (e.target === DLG || e.target.closest('[data-x]')) return DLG.close(); const b = e.target.closest('[data-tp]'); if (b) pickKind(b.dataset.tp) });
DLG.addEventListener('dblclick', e => { if (e.target.closest('[data-tp]')) make() });
DLG.addEventListener('submit', e => { e.preventDefault(); make() });
DLG.addEventListener('keydown', e => e.stopPropagation()); // 창에서 누른 글쇠가 화면의 단축키로 넘어가지 않게

NAV.addEventListener('click', e => {
  const b = e.target.closest('[data-mt]'); if (!b) return;
  if (b.dataset.mt === 'new') return openNew();
  const changed = myOpen(+b.dataset.v); if (S.tab === 'my') { if (changed) apply() } else go.tab('my');
});
