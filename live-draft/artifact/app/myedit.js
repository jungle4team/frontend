// 내 탭의 배치 바꾸기: [배치 바꾸기]를 누르면 점 격자와 블록 목록이 나타남. 블록을 끌어 옮기고 테두리의 손잡이로 크기를 바꿈.
// 줄이면 빈칸이 남고, 늘리면 이웃이 자리를 내주거나 아래로 밀림. 밀려 내려간 만큼 화면이 아래로 길어짐.
// 자리는 [id, 왼쪽, 위, 너비, 높이, 덧붙임?]이고 가로 48칸, 세로 24칸. 영역(탭 나누기) 안의 블록은 영역의 왼쪽 위부터 셈
import { S, cv, $, $$, NAME, SHORT, STOCK, HANDS, go, josa, esc } from './core.js';
import { GX, GY, MIN, BK, box, absOf, shown, apply, cells, snapshot, record, histSize, stepHistory, endEdit, stack, myTabs, myAdd, myRename, myStart, glideNext, calm, thin, MYMAX } from './layout.js';
import { typ, MULTI, DECO, STOCKED } from './multi.js';
import { SYMS } from '../src/market/index.js';
import { removeTab, openNew } from './mytab.js';
import { GROUPS } from './extra.js';
import { SETS, userSets, saveSet, dropSet } from './mysets.js';
import { tools } from './mytools.js';
import { ask, sure } from './ask.js';

const app = $('#app');
const mine = () => S.tab === 'my' && S.linked && !stack(); // 내 탭 화면. 탭이 하나도 없어도 참
const editable = () => mine() && myTabs().length > 0;
const el = (tag, cls, html = '', parent) => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; parent?.append(e); return e };
const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const COPY = 'M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5 15a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h7a2 2 0 0 1 2 2';

/* ───────── 블록 목록 ───────── */
const ABOUT = { chart: '봉 차트, 지표, 그리기', acct: '총자산과 오늘 손익 한 줄', watch: '관심·보유·최근·순위', book: '팔려는 값과 사려는 값', why: '크게 움직인 날의 이유', flow: '투자자별 순매수', info: 'AI 분석, 뉴스·공시, 재무', cmp: '같은 업종과 견주기', trades: '방금 체결된 거래', order: '사고파는 주문',
  brIdx: '코스피, 환율, 금리', brFlow: '개인·외국인·기관', brSum: '오늘 장을 몇 줄로', brIssue: '시장 이슈와 내 종목', brNews: '기사와 공시 찾기', brCal: '실적과 공시 일정', acSum: '총자산, 주문 가능 금액', acHold: '종목별 수량과 손익', acRsv: '조건이 맞으면 나가는 주문', acOrd: '대기와 체결 내역', anSum: '수익률과 지수 비교', anCurve: '기간별 누적 수익률', anFirst: '점검이 필요한 것', anMix: '종목과 업종 비중',
  txt: '제목과 메모. 크기, 색, 글꼴', line: '가로·세로 선으로 나누기', tabs: '탭을 누르면 안의 블록이 바뀜' };
const CATS = [['꾸미기', DECO], ['종목 상세', STOCK], ...GROUPS];
const SETCAT = '블록 모음';
/* 처음 넣을 때 좋은 크기 [너비, 높이] */
const SIZE = { chart: [24, 14], acct: [48, 1], watch: [10, 12], book: [11, 11], why: [12, 8], flow: [11, 12], info: [14, 11], cmp: [12, 9], trades: [9, 9], order: [12, 16], brIdx: [48, 4], brFlow: [16, 11], brSum: [16, 9], brIssue: [16, 14], brNews: [18, 14], brCal: [12, 14], acSum: [24, 4], acHold: [24, 11], acRsv: [18, 10], acOrd: [24, 10], anSum: [24, 5], anCurve: [24, 11], anFirst: [18, 10], anMix: [24, 9], txt: [16, 2], line: [24, 1], tabs: [24, 14] };
/* 처음 놓을 때의 덧붙임 */
const FIRST = { txt: () => ({ z: 18 }), line: () => ({ d: 'h' }), tabs: () => ({ n: ['탭 1', '탭 2'] }) };

/* 블록 목록 판. 배치를 바꾸는 동안 화면 오른쪽에 붙음. 묶음은 눌러서 펴고 접음 */
const opened = new Set(['꾸미기', '종목 상세']);
const EASE = 'cubic-bezier(.32,.72,0,1)';
function palette(onClose) {
  const P = el('aside', 'my-pal', '<header><b>블록 목록</b><button class="x" aria-label="블록 목록 닫기" title="블록 목록 닫기">×</button><span>잡아서 화면으로 끌어 놓으세요</span></header><input type="search" placeholder="블록 찾기" aria-label="블록 찾기" autocomplete="off">'
    + '<div class="pk-pick" hidden><p>화면의 블록을 눌러 골라 주세요<b></b></p><input maxlength="14" placeholder="모음 이름" aria-label="모음 이름" autocomplete="off"><div><button class="pl" data-v="pcancel">취소</button><button class="pl ok" data-v="psave">저장</button></div></div><div class="pk-list"></div>', app);
  P.hidden = true; P.setAttribute('aria-label', '블록 목록');
  const list = P.querySelector('.pk-list'), q = P.querySelector('input'), pickBox = P.querySelector('.pk-pick'), pickName = pickBox.querySelector('input');
  let last = '', on = false, exit = null;
  const count = k => S.my.filter(i => typ(i[0]) === k).length;
  const row = k => {
    const n = count(k), many = MULTI.includes(k), has = !many && n;
    return `<div class="pk${has ? ' in' : ''}" data-k="${k}"><i class="grip" aria-hidden="true"></i><span><b>${esc(NAME[k])}${many && n ? `<em>${n}개</em>` : ''}</b><small>${ABOUT[k]}</small></span><button data-v="${has ? 'rm' : 'add'}" aria-label="${NAME[k]} ${has ? '빼기' : '넣기'}">${has ? '빼기' : '+ 넣기'}</button></div>`;
  };
  const setRow = ([s, own]) => `<div class="pk set" data-set="${s.id}"><span><b>${esc(s.name)}</b><small>${esc(s.about ?? `${s.tpl ? '내 템플릿' : '내 모음'} · 블록 ${s.items.length}개`)}</small></span>${own ? `<button class="del" data-v="sdel" aria-label="${esc(s.name)} ${s.tpl ? '템플릿' : '모음'} 지우기" title="${s.tpl ? '템플릿' : '모음'} 지우기">${ic('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5')}</button>` : ''}<button data-v="ins" aria-label="${esc(s.name)} 모음 넣기">+ 넣기</button></div>`;
  const group = (name, right, open, body) => `<button class="pk-cat" data-cat="${name}" aria-expanded="${open}"><i aria-hidden="true"></i><b>${name}</b><span>${right}</span></button>${open ? `<div class="pk-body" data-body="${name}">${body()}</div>` : ''}`;
  const draw = () => {
    const s = q.value.trim().toLowerCase(), hit = text => !s || text.toLowerCase().includes(s);
    const sets = [...userSets().map(x => [x, true]), ...SETS.map(x => [x, false])].filter(([x]) => hit(x.name + (x.about ?? '') + SETCAT));
    const html = (sets.length ? group(SETCAT, `${sets.length}개`, !!s || opened.has(SETCAT), () => sets.map(setRow).join('') + (s ? '' : '<button class="pk-save" data-v="pick">+ 블록을 골라 내 모음 만들기</button>')) : '')
      + CATS.map(([g, K]) => {
        const L = K.filter(k => hit(NAME[k] + (SHORT[k] ?? '') + ABOUT[k] + g)); if (!L.length) return '';
        const n = K.filter(count).length;
        return group(g, `${n ? `<em>${n}개 사용</em> / ` : ''}${K.length}개`, !!s || opened.has(g), () => L.map(row).join(''));
      }).join('') || '<p>찾는 블록이 없어요</p>';
    if (html !== last) { last = html; const y = list.scrollTop; list.innerHTML = html; list.scrollTop = y }
  };
  q.addEventListener('input', draw);
  q.addEventListener('keydown', e => { if (e.key !== 'Escape' || !q.value) return; e.stopPropagation(); q.value = ''; draw() });
  /* 묶음은 높이가 늘고 줄며 펴지고 접힘 */
  const fold = (body, open) => body.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ height: '0px', opacity: 0 }, { height: body.offsetHeight + 'px', opacity: 1 }], { duration: open ? 260 : 200, easing: EASE, direction: open ? 'normal' : 'reverse', fill: open ? 'none' : 'forwards' });
  list.addEventListener('click', e => {
    const c = e.target.closest('[data-cat]'); if (!c || q.value) return;
    const g = c.dataset.cat, body = () => list.querySelector(`[data-body="${g}"]`), redo = () => { last = ''; draw(); list.querySelector(`[data-cat="${g}"]`)?.focus({ preventScroll: true }) };
    if (opened.has(g)) { opened.delete(g); c.setAttribute('aria-expanded', 'false'); const b = body(); b ? fold(b, false).onfinish = redo : redo() }
    else { opened.add(g); redo(); const b = body(); b && fold(b, true) }
  });
  P.querySelector('.x').addEventListener('click', onClose);
  return {
    P, list, q, draw, pickBox, pickName,
    /* 오른쪽에서 밀려 들어옴 */
    open() {
      if (on) return draw();
      on = true; exit?.cancel(); exit = null; P.style.cssText = ''; P.hidden = false; draw();
      P.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateX(2.5rem)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: EASE });
    },
    /* 닫을 때는 있던 자리에 띄운 채 밀려 나감. r이 없으면 바로 감춤(다른 화면으로 갈 때) */
    close(r) {
      if (!on) return; on = false;
      if (!r) { P.hidden = true; return }
      P.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;z-index:20;pointer-events:none`;
      exit = P.animate(calm.matches ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(2.5rem)' }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'forwards' });
      exit.onfinish = () => { P.hidden = true; P.style.cssText = ''; exit.cancel(); exit = null };
    },
  };
}

/* ───────── 자리 계산 ───────── */
const clone = L => structuredClone(L);
const at = (L, k) => L.find(i => i[0] === k);
const hit = (a, b) => a[1] < b[1] + b[3] && b[1] < a[1] + a[3] && a[2] < b[2] + b[4] && b[2] < a[2] + a[4];
const free = (L, r, skip) => !L.some(i => i[0] !== skip && hit(['', ...r], i));
const byPos = (a, b) => a[2] - b[2] || a[1] - b[1];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* 영역 안의 블록은 같은 영역, 같은 탭의 것끼리만 겹침을 따짐 */
const groupKey = i => i[5]?.p ? `${i[5].p}:${i[5].g || 0}` : '';
const sibs = (L, i) => L.filter(x => groupKey(x) === groupKey(i));
const areaOf = (L, i) => i[5]?.p ? at(L, i[5].p) : null;
const kids = (L, id) => L.filter(i => i[5]?.p === id);
const setArea = (i, a) => { const o = { ...i[5] }; if (a) { o.p = a[0]; o.g = a[5]?.cur || 0 } else { delete o.p; delete o.g } i.length = 5; if (Object.keys(o).length) i.push(o) };
/* 지금 계산하는 판의 너비, 맨 윗줄, 높이. 영역 안에서는 맨 윗줄이 탭 줄이라 한 칸 아래부터 */
let BW = GX, BY = 0, BH = GY;
const board = a => { BW = a ? a[3] : GX; BY = a ? 1 : 0; BH = a ? a[4] : GY };
/* 영역은 안의 블록보다 작아질 수 없음 */
const minW = k => typ(k) === 'tabs' ? Math.max(MIN.tabs[0], ...kids(S.my, k).map(c => c[1] + c[3])) : MIN[typ(k)][0];
const minH = k => typ(k) === 'tabs' ? Math.max(MIN.tabs[1], ...kids(S.my, k).map(c => c[2] + c[4])) : MIN[typ(k)][1];

/* Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y. 글자를 적는 칸이나 차트(그리기 되돌리기)에서는 그쪽이 받음. 한글 상태에서도 되게 자판 위치로 봄 */
addEventListener('keydown', e => {
  if (!editable() || !(e.ctrlKey || e.metaKey) || e.altKey || e.target.closest?.('input:not([type=checkbox]),textarea,canvas,[contenteditable],dialog')) return;
  const z = e.code === 'KeyZ', y = e.code === 'KeyY'; if (!z && !y) return; e.preventDefault(); e.stopImmediatePropagation(); stepHistory(y || e.shiftKey);
}, true);

/* 새로 놓인 블록을 잠깐 밝혀서 어디에 들어갔는지 보여 줌 */
function flash(k) { const b = BK[k]?.el; if (!b) return; b.classList.add('my-new'); setTimeout(() => b.classList.remove('my-new'), 1200) }
const toast = (text, undo) => go.toast('내 탭', text, undefined, undo ? [['myUndo', '', '되돌리기']] : [], '');
go.myUndo = () => stepHistory(false);
const emptyNote = () => $('.my-empty', cv);

const editing = () => editable() && S.edit, blockEl = k => BK[k].el;
let drag = false, sel = null /* 테두리를 두른 블록 */, hv = 0, showList = true, picking = null /* 모음으로 저장하려고 고른 블록 */;

/* ───────── 자리 규칙 ───────── */
/* 겹치는 블록만 아래로 밀고 빈 공간은 그대로 둠. act는 지금 옮기는 블록 */
function pack(L, act) { const out = act ? [act] : []; for (const i of L.filter(i => i !== act).sort(byPos)) { let c; while ((c = out.find(o => hit(i, o)))) i[2] = c[2] + c[4]; out.push(i) } return L }
/* 안의 블록이 넘치면 영역을 늘리고, 바깥 블록끼리 겹친 것을 아래로 밂 */
function settle(L, act) {
  thin(L);
  for (const a of L) if (typ(a[0]) === 'tabs') { const K = kids(L, a[0]); a[3] = Math.max(a[3], ...K.map(c => c[1] + c[3])); a[4] = Math.max(a[4], ...K.map(c => c[2] + c[4])); a[1] = Math.min(a[1], GX - a[3]) }
  const top = L.filter(i => !i[5]?.p), own = act?.[5]?.p ? at(L, act[5].p) : act;
  pack(top, top.includes(own) ? own : undefined);
  return L;
}
/* 다른 블록 위에 놓을 때: 좌우 가장자리는 반씩 나눠 나란히, 가운데는 자리 바꾸기, 위아래는 그 줄에 끼우기. st는 끌기 전 배치, o는 옮기는 블록의 원래 자리. 돌려주는 값은 안내 문구 */
function dock(L, st, i, o, isNew, gx, gy) {
  const B0 = st.find(k => k[0] !== i[0] && typ(k[0]) !== 'line' && gx >= k[1] && gx < k[1] + k[3] && gy >= k[2] && gy < k[2] + k[4]); if (!B0) return '';
  const B = at(L, B0[0]), u = (gx - B0[1]) / B0[3], v = (gy - B0[2]) / B0[4], mi = minW(i[0]), mb = minW(B[0]), n = NAME[typ(B[0])], h1 = Math.floor(B0[3] / 2), h2 = B0[3] - h1;
  if ((u < .25 || u > .75) && Math.min(h1, h2) >= Math.max(mi, mb)) {
    const left = u < .25; i.splice(1, 4, left ? B0[1] : B0[1] + h1, B0[2], left ? h1 : h2, Math.max(B0[4], minH(i[0]))); B[1] = left ? B0[1] + h1 : B0[1]; B[3] = left ? h2 : h1;
    pack(L); return `${n} ${left ? '왼쪽' : '오른쪽'}에 나란히`;
  }
  if (!isNew && v > .25 && v < .75 && B0[3] >= Math.min(mi, o[3]) && o[3] >= Math.min(mb, B0[3])) {
    const w1 = Math.max(B0[3], mi), w2 = Math.max(o[3], mb);
    i.splice(1, 4, Math.min(B0[1], BW - w1), B0[2], w1, Math.max(B0[4], minH(i[0]))); B.splice(1, 4, Math.min(o[1], BW - w2), o[2], w2, Math.max(o[4], minH(B[0])));
    pack(L); return `${josa(n, '과')} 자리 바꾸기`;
  }
  const up = v < .5, w = clamp(B0[3], mi, BW), h = Math.max(o[4], minH(i[0]));
  i.splice(1, 4, Math.min(B0[1], BW - w), up ? B0[2] : B0[2] + B0[4], w, h);
  if (up && B0[2] - h >= BY) { i[2] = B0[2] - h; if (L.some(a => a !== i && hit(i, a))) i[2] = B0[2] } // 위에 빈 공간이 있으면 밀지 않고 거기에 넣음
  pack(L, i); return `${n} ${up ? '위' : '아래'}에 끼우기`;
}
/* 늘어나는 변(d)이 v까지 갈 때 걸리는 블록: 줄일 수 있으면 줄이고, 최소 크기면 그대로 옆으로 밀어냄. 더 갈 수 없으면 갈 수 있는 데까지만. 돌려주는 값은 실제로 간 자리 */
function shove(O, o, d, v, bd) {
  const X = d !== 'n', s = d === 'e' ? 1 : -1, [p, q, u, w] = X ? [1, 3, 2, 4] : [2, 4, 1, 3];
  const lo = a => s > 0 ? a[p] : -(a[p] + a[q]), hi = a => s > 0 ? a[p] + a[q] : -a[p], cr = (a, b) => a[u] < b[u] + b[w] && b[u] < a[u] + a[w];
  const h0 = hi(o), B = s * bd, N = O.filter(a => lo(a) >= h0).sort((a, b) => lo(a) - lo(b));
  for (let e = s * v; e > h0; e--) {
    const M = [{ a: o, h0, to: e }], C = []; let ok = true;
    for (const a of N) {
      const l = Math.max(...M.filter(m => m.h0 <= lo(a) && cr(m.a, a)).map(m => m.to), lo(a)); if (l === lo(a)) continue;
      const mn = Math.min(a[q], X ? minW(a[0]) : minH(a[0])), z = Math.max(mn, hi(a) - l), to = l + z; if (to > B) { ok = false; break }
      C.push([a, l, z]); if (to > hi(a)) M.push({ a, h0: hi(a), to });
    }
    if (ok) { for (const [a, l, z] of C) { a[p] = s > 0 ? l : -(l + z); a[q] = z } return s * e }
  }
  return s * Math.min(s * v, h0);
}
/* 크기 조절: 줄이면 그 블록만 줄고 빈칸이 남음. 늘려서 다른 블록에 닿으면 좌우와 위는 그 블록이 자리를 내주고, 아래는 밀어냄. tx·ty는 끌고 있는 변이 갈 칸 */
function rsz(L, i, o, mode, tx, ty) {
  const O = L.filter(a => a !== i), k = i[0]; let lim = false;
  const cl = (v, a, b) => { if (v < a || v > b) lim = true; return clamp(v, a, b) }, push = (d, v, bd) => { const r = shove(O, o, d, v, bd); if (r !== v) lim = true; return r };
  if (mode.includes('e')) i[3] = push('e', cl(tx, o[1] + minW(k), BW), BW) - o[1];
  if (mode.includes('w')) { const l = push('w', cl(tx, 0, o[1] + o[3] - minW(k)), 0); i[1] = l; i[3] = o[1] + o[3] - l }
  if (mode.includes('s')) i[4] = cl(ty, o[2] + minH(k), o[2] + 2 * GY) - o[2];
  if (mode.includes('n')) { const y = push('n', cl(ty, BY, o[2] + o[4] - minH(k)), BY); i[2] = y; i[4] = o[2] + o[4] - y }
  pack(L, i); return lim;
}
/* 빈틈 채우기: 위로 붙이고, 옆 빈칸은 너비로, 아래 블록과의 틈과 바닥 높이 차이(12칸까지)는 높이로 메움. 글과 선은 늘리지 않음 */
function fillUp(L) {
  const up = [], open = i => !L.some(o => o !== i && hit(i, o)), flat = i => typ(i[0]) === 'txt' || typ(i[0]) === 'line';
  for (const i of [...L].sort(byPos)) { while (i[2] > BY) { i[2]--; if (up.some(o => hit(i, o))) { i[2]++; break } } up.push(i) }
  for (const i of [...L].sort(byPos)) { if (flat(i)) continue; while (i[1] + i[3] < BW) { i[3]++; if (!open(i)) { i[3]--; break } } while (i[1] > 0) { i[1]--; i[3]++; if (!open(i)) { i[1]++; i[3]--; break } } }
  const bot = Math.max(BH, ...L.map(i => i[2] + i[4]));
  for (const i of [...L].sort(byPos)) { if (typ(i[0]) === 'acct' || flat(i)) continue; const e = i[2] + i[4], dn = L.filter(o => o !== i && o[1] < i[1] + i[3] && i[1] < o[1] + o[3] && o[2] >= e).map(o => o[2]); i[4] += (dn.length ? Math.min(...dn) : bot - e <= 12 ? bot : e) - e }
  return pack(L);
}
function fillAll(L) {
  board(null); fillUp(L.filter(i => !i[5]?.p));
  for (const g of new Set(L.filter(i => i[5]?.p).map(groupKey))) { const G = L.filter(i => groupKey(i) === g); board(areaOf(L, G[0])); fillUp(G) }
  return settle(L);
}
/* 새 블록이 들어갈 첫 빈자리. 다른 블록은 밀지 않고, 없으면 맨 아래 */
function spot(L, k, w = SIZE[typ(k)][0], h = SIZE[typ(k)][1]) {
  w = clamp(w, minW(k), BW); h = Math.max(h, minH(k)); const end = Math.max(BY, ...L.map(i => i[2] + i[4]));
  for (let y = BY; y < end; y++) for (let x = 0; x + w <= BW; x++) if (free(L, [x, y, w, h])) return [k, x, y, w, h];
  return [k, 0, end, w, h];
}
const commit = (L, before = snapshot()) => { S.my = L; record(before); apply() };
/* 화면 아래에 가려진 블록이 보이게 내림 */
const reveal = i => { if (!i) return; const [, y, , h] = box(absOf(S.my, i)); if (y + h > cv.scrollTop + cv.clientHeight) cv.scrollTo({ top: y + h - cv.clientHeight + 8, behavior: 'smooth' }) };
/* 같은 블록을 더 놓을 때의 이름. 첫 차트만 그리기와 지표가 있고 늘 연동이라, 종목을 고른 차트는 '차트~2'부터 */
const nextId = (L, t, sub) => { let id = sub ? `${t}~2` : t; for (let n = sub ? 3 : 2; at(L, id); n++) id = `${t}~${n}`; return id };
/* 둘째부터는 아직 안 보고 있는 관심 종목을 먼저 보여 줌 */
const spare = t => { const used = new Set(S.my.filter(i => typ(i[0]) === t).map(i => i[5]?.s || S.sym)); return [...S.list.KR, ...S.list.US].find(c => !used.has(c)) };
const firstOpt = (t, id) => FIRST[t]?.() ?? (STOCKED.includes(t) && id !== t ? { s: spare(t) } : null);
function add(t) {
  if (!MULTI.includes(t) && S.my.some(i => typ(i[0]) === t)) return;
  const L = clone(S.my), id = nextId(L, t);
  /* 탭 나누기를 눌러 골라 두었으면 그 안에 넣음 */
  let a = TL.picked && typ(TL.picked) === 'tabs' && t !== 'tabs' && !HANDS.has(t) ? at(L, TL.picked) : null;
  if (a && MIN[t][0] > a[3]) a = null;
  board(a);
  const i = spot(a ? kids(L, a[0]).filter(c => (c[5].g || 0) === (a[5]?.cur || 0)) : L.filter(x => !x[5]?.p), id), o = firstOpt(t, id);
  if (o) i.push(o); if (a) setArea(i, a);
  L.push(i); settle(L, i); commit(L); flash(id); reveal(at(S.my, id));
  if (DECO.includes(t)) TL.pick(id);
  if (t === 'txt') typeIn(id);
}
function remove(k) {
  const inside = kids(S.my, k).length; frame(null); TL.pick(null);
  commit(clone(S.my).filter(i => i[0] !== k && i[5]?.p !== k));
  toast(inside ? '탭 나누기와 안의 블록을 뺐어요' : `${josa(NAME[typ(k)], '을')} 뺐어요`, true);
}
/* 같은 블록을 하나 더. 영역은 안의 블록까지 */
function copy(k) {
  const L = clone(S.my), src = at(L, k); if (!src) return;
  const nid = nextId(L, typ(k)); board(areaOf(L, src));
  const i = spot(sibs(L, src), nid, src[3], src[4]), o = structuredClone(src[5] ?? {});
  if (STOCKED.includes(typ(k)) && !o.s) { const s = spare(typ(k)); if (s) o.s = s } // 종목을 안 고른 블록을 하나 더 놓으면 다른 관심 종목을 먼저 보여 줌
  if (Object.keys(o).length) i.push(o);
  L.push(i);
  for (const c of kids(L, k)) L.push([nextId(L, typ(c[0])), ...c.slice(1, 5), { ...structuredClone(c[5]), p: nid }]);
  settle(L, i); commit(L); flash(nid); reveal(at(S.my, nid));
}
/* 블록 모음을 빈자리에 한 번에 넣음. 하나만 둘 수 있는 블록이 이미 있으면 그것은 빼고 넣음 */
function insert(set) {
  const L = clone(S.my), map = {}, got = [];
  for (const src of set.items) {
    const t = typ(src[0]); if (!MIN[t] || !MULTI.includes(t) && L.some(i => typ(i[0]) === t)) continue;
    const o = src[5] && structuredClone(src[5]); if (o?.p) { if (!map[o.p]) continue; o.p = map[o.p] }
    const id = nextId([...L, ...got], t, t === 'chart' && !!o?.s); map[src[0]] = id;
    const i = [id, ...src.slice(1, 5)]; if (o) i.push(o); got.push(i);
  }
  if (!got.length) return toast('이 모음의 블록이 이미 다 있어요');
  const top = got.filter(i => !i[5]?.p), x0 = Math.min(...top.map(i => i[1])), y0 = Math.min(...top.map(i => i[2])), w = Math.max(...top.map(i => i[1] + i[3])) - x0, h = Math.max(...top.map(i => i[2] + i[4])) - y0;
  const base = L.filter(i => !i[5]?.p), end = Math.max(0, ...base.map(i => i[2] + i[4]));
  let spotAt = null; for (let y = 0; y < end && !spotAt; y++) for (let x = 0; x + w <= GX; x++) if (free(base, [x, y, w, h])) { spotAt = [x, y]; break }
  const [X, Y] = spotAt ?? [0, end];
  for (const i of top) { i[1] += X - x0; i[2] += Y - y0 }
  L.push(...got); settle(L); commit(L); got.forEach(i => flash(i[0])); reveal(at(S.my, top[0][0]));
  toast(`'${set.name}' 모음을 넣었어요`, true);
}

/* ───────── 내 모음 만들기: 블록을 눌러 고르고 이름을 붙여 저장 ───────── */
function markPicked() {
  for (const b of $$('.block', cv)) b.classList.toggle('my-pick', !!picking?.has(b.dataset.i));
  pal.pickBox.querySelector('b').textContent = picking?.size ? ` ${picking.size}개` : '';
  pal.pickBox.querySelector('[data-v=psave]').disabled = !picking?.size;
}
function startPick() { picking = new Set(); TL.pick(null); frame(null); app.classList.add('my-picking'); pal.pickBox.hidden = false; pal.pickName.value = ''; markPicked() }
function endPick() { if (!picking) return; picking = null; app.classList.remove('my-picking'); pal.pickBox.hidden = true; markPicked() }
function togglePick(k) { picking.delete(k) || picking.add(k); markPicked() }
function savePick() {
  if (!picking?.size) return;
  const items = S.my.filter(i => picking.has(i[0]) || i[5]?.p && picking.has(i[5].p)).map(i => {
    if (!i[5]?.p || picking.has(i[5].p)) return structuredClone(i);
    const o = { ...i[5] }; delete o.p; delete o.g; const r = [i[0], ...absOf(S.my, i)]; if (Object.keys(o).length) r.push(o); return r; // 영역 없이 고른 안쪽 블록
  });
  const name = pal.pickName.value.trim() || `내 모음 ${userSets().length + 1}`;
  saveSet(name, items); endPick(); opened.add(SETCAT); pal.draw(); toast(`'${name}' 모음을 저장했어요`);
}

/* ───────── 테두리, 안내, 놓일 자리 ───────── */
const CORNERS = ['nw', 'ne', 'sw', 'se', 'n', 's', 'w', 'e'];
const FR = el('div', 'my-fr', CORNERS.map(c => `<i class="${c}"></i>`).join('') + CORNERS.map(c => `<u class="${c}" data-rz="${c}"></u>`).join(''), cv); FR.setAttribute('aria-hidden', 'true');
const PH = el('div', 'my-ph', '', cv), GH = el('div', 'my-gh', '', document.body), TIP = el('div', 'my-tip', '', document.body); PH.hidden = GH.hidden = TIP.hidden = true;
/* 블록 자리에 맞춰 테두리를 두름. r을 주면(크기를 바꾸는 중) 마우스를 따라감 */
function frame(k, r, mode, lim) {
  for (const b of cv.querySelectorAll('.block.my-on')) b.classList.remove('my-on');
  const i = k && at(S.my, k); if (!i || !shown(S.my, i)) { FR.className = 'my-fr'; sel = null; return }
  const jump = sel !== k; sel = k; blockEl(k).classList.add('my-on');
  const [x, y, w, h] = r ?? box(absOf(S.my, i));
  FR.className = ['my-fr on', typ(k) === 'line' && (i[5]?.d === 'v' ? 'ln-v' : 'ln-h'), (w < 90 || h < 90) && 'sm', r && 'go ' + mode, lim && 'lim', jump && !r && 'nw0'].filter(Boolean).join(' ');
  FR.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
  if (jump && !r) { void FR.offsetWidth; FR.classList.remove('nw0') }
}
const tipAt = (text, x, y) => { TIP.hidden = !text; if (!text) return; TIP.textContent = text; TIP.style.transform = `translate(${Math.min(innerWidth - TIP.offsetWidth - 8, x + 16)}px,${Math.min(innerHeight - 34, y + 20)}px)` };
/* 크기를 바꾸는 동안의 칸 수 표시. 낮은 블록은 한 줄로, 좁은 블록은 잘리지 않게 블록 밖(마우스 옆)에 띄울 글을 돌려줌 */
function sizeTag(i) {
  const z = blockEl(i[0]).querySelector('.my-z'), ln = typ(i[0]) === 'line', mw = i[3] <= minW(i[0]), mh = i[4] <= minH(i[0]);
  const big = ln ? `${i[5]?.d === 'v' ? i[4] : i[3]}칸` : `${i[3]} × ${i[4]}`, small = ln ? '길이' : mw && mh ? '가장 작은 크기' : mw ? '가로 최소' : mh ? '세로 최소' : '칸';
  const [, , w, h] = box(absOf(S.my, i)), fit = w < 130 ? 'out' : h < 72 ? 'row' : '';
  z.dataset.fit = fit; z.firstChild.textContent = big; z.lastChild.textContent = small;
  return fit === 'out' ? `${big} · ${small}` : '';
}
/* 구분선은 길이 쪽 변만 잡힘 */
const axes = i => typ(i[0]) !== 'line' ? 'nsew' : i[5]?.d === 'v' ? 'ns' : 'ew';
const only = (mode, i) => [...mode].filter(c => axes(i).includes(c)).join('');
/* 블록마다 이름 줄(하나 더, 빼기 단추)과 크기 표시를 붙여 둠. 편집할 때만 보임. 글·선·탭 나누기는 이름 줄이 없음 */
function head(s) {
  const t = s.dataset.b;
  if (!DECO.includes(t)) el('div', 'my-head', `<i class="grip" aria-hidden="true"></i><b>${NAME[t]}</b>${MULTI.includes(t) ? `<button class="cp" data-w="copy" aria-label="${NAME[t]} 하나 더 놓기" title="하나 더 놓기">${ic(COPY)}</button>` : ''}<button data-w="rm" aria-label="${NAME[t]} 빼기" title="빼기">×</button>`, s);
  el('div', 'my-z', '<b></b><small></small>', s);
}
for (const s of cv.querySelectorAll('.block')) head(s);
go.blockMade = head;

/* ───────── 끌기: 옮기기('move'), 크기 조절(변·모서리 이름), 목록에서 끌어 넣기(isNew) ───────── */
function startDrag(e, k, mode, isNew = false) {
  if (drag) return;
  const st = clone(S.my), before = snapshot(), t = typ(k), id = isNew ? nextId(st, t) : k;
  const o = isNew ? [id, 0, 0, clamp(SIZE[t][0], MIN[t][0], GX), Math.max(SIZE[t][1], MIN[t][1])] : at(st, k);
  if (isNew) { const x = firstOpt(t, id); if (x) o.push(x) }
  const s = isNew ? null : blockEl(k), rs = mode !== 'move';
  const point = (x, y) => { const r = cv.getBoundingClientRect(); return [x - r.left, y - r.top + cv.scrollTop] };
  const F0 = isNew ? null : box(absOf(st, o)), [p0x, p0y] = point(e.clientX, e.clientY);
  const off = isNew ? null : rs ? [p0x - (mode.includes('w') ? F0[0] : F0[0] + F0[2]), p0y - (mode.includes('n') ? F0[1] : F0[1] + F0[3])] : [p0x - F0[0], p0y - F0[1]];
  let cx = e.clientX, cy = e.clientY, live = false, raf = 0, key = '', ok = true, L = st;
  const place = (i, x, y) => { i[1] = clamp(Math.round(x), 0, Math.max(0, BW - i[3])); i[2] = Math.max(BY, Math.round(y)) };
  drag = true; clearTimeout(hv); TL.draw();
  const step = () => {
    raf = 0;
    const { cw, ch, gap } = cells(), [px, py] = point(cx, cy), gx = px / cw, gy = py / ch, r = cv.getBoundingClientRect();
    let i, tip = ''; L = clone(st);
    if (isNew) {
      ok = cx >= r.left && cx < r.right && cy >= r.top && cy < r.bottom;
      GH.style.transform = `translate(${cx + 14}px,${cy + 14}px)`;
      if (!ok) { PH.hidden = true; GH.lastChild.textContent = '점 격자 위에 놓아 주세요'; if (key !== 'out') { key = 'out'; S.my = clone(st); apply() } return }
      i = structuredClone(o); L.push(i);
    } else i = at(L, id);
    if (!rs) {
      /* 놓일 판: 영역의 탭 줄 아래를 가리키면 그 영역 안, 아니면 바깥. 영역 안에 영역은 넣지 않고, 주문 블록은 가려지지 않게 바깥에만 둠 */
      const A = t !== 'tabs' && !HANDS.has(t) ? L.find(a => a !== i && typ(a[0]) === 'tabs' && gx >= a[1] && gx < a[1] + a[3] && gy >= a[2] + 1 && gy < a[2] + a[4] && MIN[t][0] <= a[3]) : null;
      const was = groupKey(i); setArea(i, A); board(A);
      const moved = !isNew && groupKey(i) !== was, ox = A ? A[1] : 0, oy = A ? A[2] : 0;
      if (i[3] > BW) i[3] = BW;
      let lx = 0, ly = 0;
      if (!isNew) { lx = clamp(px - off[0], 0, GX * cw - F0[2]); ly = Math.max(0, py - off[1]); s.style.left = lx + 'px'; s.style.top = ly + 'px' }
      const G = sibs(L, i);
      tip = typ(i[0]) === 'line' ? '' : dock(G, sibs(st, i), i, o, isNew || moved, gx - ox, gy - oy);
      if (!tip) { isNew ? place(i, gx - ox - i[3] / 2, gy - oy - .5) : place(i, lx / cw - ox, ly / ch - oy); pack(G, i); if (A && (isNew || moved)) tip = '탭 나누기 안에 넣기'; else if (moved) tip = '영역 밖으로 빼기' }
      settle(L, i);
      if (!isNew) tipAt(tip, cx, cy); else GH.lastChild.textContent = tip || '놓으면 추가돼요';
    } else {
      const fx = px - off[0], fy = py - off[1], R = { l: F0[0], t: F0[1], r: F0[0] + F0[2], b: F0[1] + F0[3] }, mw = minW(k) * cw * .85, mh = minH(k) * ch * .85;
      if (mode.includes('e')) R.r = Math.max(R.l + mw, Math.min(cv.clientWidth + 4, fx));
      if (mode.includes('w')) R.l = Math.min(R.r - mw, Math.max(-4, fx));
      if (mode.includes('s')) R.b = Math.max(R.t + mh, fy);
      if (mode.includes('n')) R.t = Math.min(R.b - mh, Math.max(-4, fy));
      const a = areaOf(L, i), ox = a ? a[1] : 0, oy = a ? a[2] : 0; board(a);
      const lim = rsz(sibs(L, i), i, o, mode, Math.round((mode.includes('w') ? R.l : R.r + gap) / cw) - ox, Math.round((mode.includes('n') ? R.t : R.b + gap) / ch) - oy);
      settle(L, i);
      frame(k, [R.l, R.t, R.r - R.l, R.b - R.t], mode, lim); tipAt(sizeTag(i), cx, cy);
    }
    const nk = JSON.stringify(L);
    if (nk !== key) {
      key = nk; S.my = isNew ? L.filter(x => x !== i) : L; apply({ hold: rs ? null : id });
      if (!rs) { const [x, y, w, h] = box(absOf(L, i)); PH.hidden = false; PH.style.cssText = `transform:translate(${x}px,${y}px);width:${w}px;height:${h}px` }
    }
    /* 화면 끝에 가면 스크롤 */
    const v = cy > r.bottom - 40 && cy >= e.clientY ? 14 : cy < r.top + 40 && cy <= e.clientY ? -14 : 0;
    if (v && !isNew) { const y0 = cv.scrollTop; cv.scrollTop += v; if (cv.scrollTop !== y0) raf = requestAnimationFrame(step) }
  };
  const mv = ev => {
    cx = ev.clientX; cy = ev.clientY;
    if (!live) {
      if (Math.hypot(cx - e.clientX, cy - e.clientY) < 5) return; live = true; app.classList.add('my-dragging');
      if (isNew) { GH.innerHTML = `<b>${NAME[t]}</b><span></span>`; GH.hidden = false; frame(null) }
      else { BK[k].an.forEach(a => a.finish()); s.classList.add(rs ? 'my-rsz' : 'my-act'); if (!rs) frame(null) }
    }
    raf ||= requestAnimationFrame(step);
  };
  const end = ev => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); removeEventListener('keydown', esc, true);
    cancelAnimationFrame(raf); raf = 0;
    const done = live && ev.type === 'pointerup';
    if (done) { cx = ev.clientX; cy = ev.clientY; step(); cancelAnimationFrame(raf) }
    drag = false; PH.hidden = GH.hidden = TIP.hidden = true; app.classList.remove('my-dragging'); s?.classList.remove('my-act', 'my-rsz');
    if (!live) { if (!isNew) { TL.pick(DECO.includes(t) ? k : null); if (t === 'txt' && ev.type === 'pointerup') typeIn(k, ev.clientX, ev.clientY) } return }
    if (!done || isNew && !ok) { S.my = st; apply(); if (!isNew) frame(k); return }
    S.my = L; record(before); apply(); frame(id); if (DECO.includes(t)) TL.pick(id); if (isNew) { flash(id); reveal(at(S.my, id)); if (t === 'txt') typeIn(id) }
  };
  const esc = ev => { if (ev.key !== 'Escape') return; ev.preventDefault(); ev.stopImmediatePropagation(); end({ type: 'cancel' }) };
  addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('keydown', esc, true);
}
/* 누른 자리가 블록의 어느 변이나 모서리인지(손잡이가 나타나기 전에 눌렀을 때) */
function edgeOf(s, e) {
  const r = s.getBoundingClientRect(), l = e.clientX - r.left, g = r.right - e.clientX, a = e.clientY - r.top, b = r.bottom - e.clientY, sm = r.height < 90 || r.width < 90, N = a <= (sm ? 4 : 8), So = b <= (sm ? 5 : 18), W = l <= (sm ? 6 : 10), E = g <= (sm ? 6 : 8), c = sm ? 9 : 30;
  if (N && l <= c || W && a <= c) return 'nw'; if (N && g <= c || E && a <= c) return 'ne'; if (b <= c && l <= c) return 'sw'; if (b <= c && g <= c) return 'se';
  return N ? 'n' : So ? 's' : l <= (sm ? 8 : 16) ? 'w' : g <= (sm ? 8 : 16) ? 'e' : '';
}
cv.addEventListener('pointerdown', e => {
  if (!editing() || e.button || drag || e.target.closest('button,select,input,textarea,.my-tl')) return;
  if (writing(e.target) && writing(e.target) === document.activeElement) return; // 적는 중인 글 안에서는 커서를 옮기고 글자를 고름
  const rz = e.target.dataset.rz, s = rz ? sel && blockEl(sel) : e.target.closest('.block'); if (!s) { TL.pick(null); return frame(null) }
  e.preventDefault(); const k = s.dataset.i;
  if (picking) return togglePick(k);
  s.focus({ preventScroll: true });
  const mode = only(rz || edgeOf(s, e), at(S.my, k)); if (!rz && mode) frame(k);
  startDrag(e, k, mode || 'move');
});
/* 손잡이는 가리키는 블록을 따라감. 이웃으로 넘어갈 때는 잠깐 머물거나 안쪽으로 20px 넘게 들어가야 함 */
const skip = e => !editing() || drag || picking || FR.contains(e.target) || TL.el.contains(e.target);
cv.addEventListener('pointerover', e => { if (skip(e)) return; clearTimeout(hv); const s = e.target.closest('.block'); if (!s || sel === s.dataset.i) return; if (!sel) frame(s.dataset.i); else hv = setTimeout(() => { if (!drag && editing()) frame(s.dataset.i) }, 90) });
cv.addEventListener('pointermove', e => { if (skip(e)) return; const s = e.target.closest('.block'); if (!s || sel === s.dataset.i) return; const r = s.getBoundingClientRect(); if (Math.min(e.clientX - r.left, r.right - e.clientX, e.clientY - r.top, r.bottom - e.clientY) > 20) { clearTimeout(hv); frame(s.dataset.i) } });
cv.addEventListener('focusin', e => { const s = e.target.closest('.block'); if (editing() && !drag && !picking && s) frame(s.dataset.i) });
cv.addEventListener('pointerleave', () => { clearTimeout(hv); if (!drag && !cv.contains(document.activeElement)) frame(null) });
cv.addEventListener('click', e => {
  const tab = e.target.closest('[data-mg]');
  if (tab) { if (picking) return; go.setOpt(tab.dataset.mg, { cur: +tab.dataset.v }); frame(null); apply(); if (editing()) TL.pick(tab.dataset.mg); return }
  const b = e.target.closest('[data-w]'); if (!b || TL.el.contains(b)) return; const w = b.dataset.w, k = b.closest('.block')?.dataset.i;
  if (w === 'rm' && editing()) remove(k); else if (w === 'copy' && editing()) copy(k); else if (w === 'start') go.myEdit(); else if (w === 'new') openNew();
  else if (w === 'take' && editing()) { TL.pick(k); TL.take(b, k) }
});

/* ───────── 글 블록에 바로 적기 ───────── */
const writing = t => t?.closest?.('.my-tx[contenteditable]');
let typed = null; // 적기 직전의 배치. 칸을 떠날 때 되돌리기 기록에 한 번에 남김
function typeIn(id, x, y) {
  const n = BK[id]?.el.querySelector('.bd:not(.zz,.gh) .my-tx[contenteditable]'); if (!n) return;
  n.focus({ preventScroll: true });
  const r = x == null ? null : document.caretRangeFromPoint?.(x, y), s = getSelection();
  if (r && n.contains(r.startContainer)) { s.removeAllRanges(); s.addRange(r) } else { s.selectAllChildren(n); s.collapseToEnd() }
}
/* composing이면 한글을 합치는 중이라 저장만 하고 칸의 글은 건드리지 않음 */
function keepText(n, composing) {
  const id = n.closest('.block').dataset.i; let t = n.innerText.replace(/\n$/, '');
  if (!composing) {
    if (t.length > 200) { t = t.slice(0, 200); n.textContent = t; getSelection().selectAllChildren(n); getSelection().collapseToEnd(); toast('글은 200자까지 적을 수 있어요') }
    if (!t && n.firstChild) n.textContent = '';
  }
  go.setOpt(id, { t: t.slice(0, 200) });
}
/* 적은 것을 되돌리기 기록에 남김. 도구 줄에서 모양을 바꾸기 전에도 불러서 따로 남김. 다음 글자를 적기 직전에 다시 기억함 */
function flush() { if (typed) record(typed); typed = null }
cv.addEventListener('focusin', e => { const n = writing(e.target); if (n) TL.pick(n.closest('.block').dataset.i) });
cv.addEventListener('beforeinput', e => { if (writing(e.target)) typed ||= snapshot() });
cv.addEventListener('input', e => { const n = writing(e.target); if (n) keepText(n, e.isComposing) });
cv.addEventListener('compositionend', e => { const n = writing(e.target); if (n) keepText(n) });
cv.addEventListener('focusout', e => { const n = writing(e.target); if (!n) return; if (n.isConnected) keepText(n); flush() });
cv.addEventListener('keydown', e => { const n = writing(e.target); if (!n) return; e.stopPropagation(); if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); n.blur() } });

/* ───────── 탭 나누기: 화면에 놓인 블록을 안으로, 통째로 템플릿으로 ───────── */
const describe = i => { const o = i[5] ?? {}, t = typ(i[0]); return t === 'txt' ? o.t?.split('\n')[0].slice(0, 16) || '빈 글' : t === 'line' ? o.d === 'v' ? '세로선' : '가로선' : STOCKED.includes(t) ? SYMS.find(s => s.code === o.s)?.name ?? '연동 종목' : '' };
function candidates(areaId) {
  const a = at(S.my, areaId); if (!a) return [];
  return S.my.filter(i => !i[5]?.p && typ(i[0]) !== 'tabs' && !HANDS.has(typ(i[0])) && MIN[typ(i[0])][0] <= a[3]).sort(byPos).map(i => ({ id: i[0], name: NAME[typ(i[0])], sub: describe(i) }));
}
/* 빈 탭이면 놓여 있던 순서대로 줄을 맞춰 영역을 채우고, 블록이 있으면 빈자리에 넣음. 모자라면 영역이 늘어남 */
function moveInto(areaId, ids) {
  const L = clone(S.my), a = at(L, areaId); if (!a) return;
  const got = ids.map(id => at(L, id)).filter(Boolean).sort(byPos); if (!got.length) return;
  for (const i of got) L.splice(L.indexOf(i), 1);
  const here = kids(L, areaId).filter(c => (c[5].g || 0) === (a[5]?.cur || 0));
  board(a);
  const flat = i => typ(i[0]) === 'txt' || typ(i[0]) === 'line', main = here.length ? [] : got.filter(i => !flat(i)), rows = [];
  for (const i of main) { const row = rows.at(-1); if (row && row.reduce((s, k) => s + minW(k[0]), 0) + minW(i[0]) <= BW) row.push(i); else rows.push([i]) }
  let y = BY;
  rows.forEach((row, n) => {
    const h = Math.max(...row.map(i => minH(i[0])), Math.floor((BH - y) / (rows.length - n))), spare = BW - row.reduce((s, i) => s + minW(i[0]), 0), sum = row.reduce((s, i) => s + i[3], 0);
    let x = 0; row.forEach((i, k) => { const w = k === row.length - 1 ? BW - x : minW(i[0]) + Math.floor(spare * i[3] / sum); i.splice(1, 4, x, y, w, h); x += w }); y += h;
    here.push(...row);
  });
  for (const i of got) if (!main.includes(i)) { i.splice(1, 4, ...spot(here, i[0], Math.min(i[3], BW), Math.min(i[4], Math.max(minH(i[0]), BH - BY))).slice(1)); here.push(i) }
  for (const i of got) setArea(i, a);
  L.push(...got); settle(L); commit(L); got.forEach(i => flash(i[0]));
  toast(`블록 ${got.length}개를 '${a[5].n[a[5].cur || 0]}' 탭에 넣었어요`, true);
}
async function saveTemplate(areaId) {
  const a = at(S.my, areaId); if (!a) return;
  const K = kids(S.my, areaId), auto = a[5].n.join('·').slice(0, 14);
  const said = await ask({ title: '내 템플릿으로 저장', text: `탭 ${a[5].n.length}개와 안의 블록 ${K.length}개를 저장해요.`, name: '', placeholder: auto, ok: '저장' });
  if (said === null) return;
  const area = structuredClone(a); area[1] = 0; area[2] = 0; area[5] = { ...area[5], cur: 0 };
  const name = said || auto;
  saveSet(name, [area, ...structuredClone(K)], true); opened.add(SETCAT); if (editing()) pal.draw();
  toast(`'${name}' 템플릿을 저장했어요. 블록 모음과 새 탭 만들기에서 쓸 수 있어요`);
}

/* ───────── 편집 줄: 탭 이름, 되돌리기, 블록 목록, 탭 복제와 삭제, 완료 ───────── */
/* 도구 줄의 아이콘 단추. 이름은 마우스를 올리면 뜨고 화면 낭독기도 읽음. 가장 중요한 [완료]만 글자 */
const tool = (w, name, d, tip = name, more = '') => `<button class="pl ic${more}" data-w="${w}" aria-label="${name}" title="${tip}">${ic(d)}</button>`;
const BAR = el('div', 'my-bar', '<input maxlength="14" aria-label="탭 이름" autocomplete="off" spellcheck="false"><label class="my-start">시작 종목<select aria-label="시작 종목" title="이 탭을 열면 먼저 보여 줄 종목"></select></label><span class="sp"></span>'
  + tool('undo', '되돌리기', 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', '되돌리기 (Ctrl+Z)')
  + tool('redo', '다시 실행', 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13', '다시 실행 (Ctrl+Y)')
  + tool('fill', '빈틈 채우기', 'M14 10l6-6M15 4h5v5M10 14l-6 6M9 20H4v-5', '빈틈 채우기: 빈 공간을 없애고 블록을 늘려 채워요')
  + tool('list', '블록 목록', 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM14 4v16M17 9h1M17 13h1')
  + '<i class="cut" aria-hidden="true"></i>'
  + tool('dup', '탭 복제', COPY)
  + tool('del', '탭 삭제', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', '탭 삭제', ' del')
  + '<button class="pl ok" data-w="done">완료</button>');
BAR.hidden = true; BAR.setAttribute('role', 'toolbar'); BAR.setAttribute('aria-label', '배치 바꾸기');
cv.before(BAR);
const B = w => BAR.querySelector(`[data-w="${w}"]`), U = B('undo'), R = B('redo'), F = B('fill'), LIST = B('list'), DUP = B('dup'), NM = BAR.querySelector('input'), ST = BAR.querySelector('select');
const curTab = () => myTabs().find(t => t.on);
function duplicate() { const t = curTab(); if (myAdd(t.name, S.my) == null) return; myStart(t.start); S.edit = true; apply() }
BAR.addEventListener('click', e => {
  const w = e.target.closest('[data-w]')?.dataset.w;
  if (w === 'undo' || w === 'redo') stepHistory(w === 'redo'); else if (w === 'fill') commit(fillAll(clone(S.my))); else if (w === 'list') { showList = !showList; apply() }
  else if (w === 'dup') duplicate(); else if (w === 'del') askDelete(B('del')); else if (w === 'done') done();
});
function askDelete(b) {
  const t = curTab(); if (!t) return; const n = S.my.length;
  sure(b, () => removeTab(t.id), n ? `'${t.name}' 탭과 담은 블록 ${n}개가 지워져요` : `'${t.name}' 탭이 지워져요`);
}
/* 이름은 Enter를 누르거나 다른 곳을 누르면 저장. Esc는 고치기 전으로 */
const saveName = () => { const t = curTab(), v = NM.value.trim(); if (!t) return; if (v && v !== t.name) { myRename(t.id, v); go.bars() } else NM.value = t.name };
NM.addEventListener('change', saveName);
ST.addEventListener('change', () => { myStart(ST.value); if (ST.value) go.sym(ST.value) });
NM.addEventListener('keydown', e => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') { saveName(); NM.blur() } else if (e.key === 'Escape') { NM.value = curTab().name; NM.blur() } });

const pal = palette(() => { showList = false; apply() });
pal.list.addEventListener('pointerdown', e => { const row = e.target.closest('.pk'); if (!row || row.classList.contains('in') || row.classList.contains('set') || e.button || e.target.closest('button') || !editing()) return; if (e.pointerType !== 'touch') e.preventDefault(); endPick(); startDrag(e, row.dataset.k, 'move', true) });
pal.P.addEventListener('click', e => {
  const b = e.target.closest('button[data-v]'); if (!b || b.disabled) return;
  const v = b.dataset.v, row = b.closest('.pk'), k = row?.dataset.k, set = row?.dataset.set;
  if (v === 'add') add(k);
  else if (v === 'rm') { const i = S.my.find(x => typ(x[0]) === k); if (i) remove(i[0]) }
  else if (v === 'ins') insert([...userSets(), ...SETS].find(s => s.id === set));
  else if (v === 'sdel') { const s = userSets().find(x => x.id === set); sure(b, () => { dropSet(set); pal.draw() }, `'${s.name}' ${s.tpl ? '템플릿' : '모음'}이 지워져요`) }
  else if (v === 'pick') startPick();
  else if (v === 'pcancel') endPick();
  else if (v === 'psave') savePick();
});
pal.pickName.addEventListener('keydown', e => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') savePick(); else if (e.key === 'Escape') endPick() });

const TL = tools(cv, {
  item: id => at(S.my, id), shown: id => shown(S.my, at(S.my, id)), editing: () => editing() && !drag && !picking,
  rect: id => box(absOf(S.my, at(S.my, id))), set: (id, p, hist) => go.setOpt(id, p, hist), redraw: id => go.redraw(id), apply, snapshot, record, copy, remove,
  flush, candidates, moveInto, saveTemplate, toast, count: (areaId, g) => S.my.filter(i => i[5]?.p === areaId && (i[5].g || 0) === g).length,
  change(id, f) {
    const L = clone(S.my), i = at(L, id); f(i, L); board(areaOf(L, i));
    i[1] = clamp(i[1], 0, Math.max(0, BW - i[3])); pack(sibs(L, i), i); settle(L, i); commit(L);
  },
});

/* ───────── 편집 들어가고 나가기, 키보드 ───────── */
const done = () => { document.activeElement?.isContentEditable && document.activeElement.blur(); endEdit(); endPick(); frame(null); TL.pick(null); apply(); settleIn() };
/* 완료를 누르면 블록이 차례로 제자리에 가라앉음 */
function settleIn() {
  if (calm.matches) return;
  S.my.filter(i => shown(S.my, i)).sort(byPos).forEach((i, n) => {
    const b = BK[i[0]]; if (!b) return; const delay = Math.min(n * 40, 320);
    b.el.animate([{ scale: '.965' }, { scale: '1' }], { duration: 340, delay, easing: EASE, fill: 'backwards' });
    if (!DECO.includes(typ(i[0]))) b.shell.animate([{ boxShadow: '0 0 0 2px var(--edit)' }, { boxShadow: '0 0 0 2px transparent' }], { duration: 620, delay, easing: 'ease-out', fill: 'backwards' });
  });
}
/* 편집 줄은 위에서 내려오고 단추가 차례로 따라옴. 닫힐 때는 있던 자리에 띄운 채 올라가며 사라짐 */
let barExit = null;
function barIn() {
  barExit?.cancel(); barExit = null; BAR.style.cssText = ''; BAR.hidden = false;
  BAR.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(-.9rem)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE });
  if (!calm.matches) [...BAR.children].forEach((c, n) => c.animate([{ opacity: 0, transform: 'translateY(-.45rem)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: 70 + n * 26, easing: EASE, fill: 'backwards' }));
}
function barOut(r) {
  if (!r) { barExit?.cancel(); barExit = null; BAR.style.cssText = ''; BAR.hidden = true; return }
  BAR.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;margin:0;z-index:20;pointer-events:none`;
  barExit = BAR.animate(calm.matches ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-.9rem)' }], { duration: 240, easing: EASE, fill: 'forwards' });
  barExit.onfinish = () => { BAR.hidden = true; BAR.style.cssText = ''; barExit.cancel(); barExit = null };
}
go.myEdit = () => { if (!editable()) return false; if (S.edit) done(); else { S.edit = true; S.sel = null; apply() } return true };
/* 방향키로 옮기고, Shift+방향키로 크기를 바꾸고, Delete로 뺌. Esc는 고른 것을 풀고 편집 끝내기 */
go.myKey = e => {
  if (!editing() || drag || e.ctrlKey || e.metaKey) return false;
  if (e.key === 'Escape') { if (picking) endPick(); else if (TL.picked) TL.pick(null); else done(); return true }
  if (e.target.closest?.('select,input,textarea,[contenteditable]')) return false;
  const s = e.target.closest?.('.block'), k = s?.dataset.i; if (!k || !at(S.my, k)) return false;
  if (e.key === 'Delete') { remove(k); return true }
  const D = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!D) return false; e.preventDefault();
  const L = clone(S.my), i = at(L, k), o = [...i]; board(areaOf(L, i)); const G = sibs(L, i);
  if (e.shiftKey && !axes(i).includes(D[0] ? 'e' : 's')) return true;
  if (e.shiftKey) rsz(G, i, o, D[0] ? 'e' : 's', i[1] + i[3] + D[0], i[2] + i[4] + D[1]); else { i[1] = clamp(i[1] + D[0], 0, BW - i[3]); i[2] = Math.max(BY, i[2] + D[1]); pack(G, i) }
  settle(L, i); commit(L); s.focus({ preventScroll: true }); frame(k);
  if (e.shiftKey) { const t = sizeTag(at(S.my, k)), r = s.getBoundingClientRect(); tipAt(t, r.left + r.width / 2, r.top + r.height / 2); s.classList.add('my-rsz'); clearTimeout(s._rz); s._rz = setTimeout(() => { s.classList.remove('my-rsz'); TIP.hidden = true }, 700) }
  return true;
};
/* 화면을 다시 그릴 때마다 편집 도구를 지금 상태에 맞춤 */
function emptyText(edit) {
  const p = emptyNote(), state = myTabs().length ? String(edit) : 'none'; if (!p || p.dataset.t === state) return; p.dataset.t = state;
  p.innerHTML = state === 'none' ? '내 탭이 없어요<small>원하는 블록을 모아 나만의 화면을 만들 수 있어요</small><button class="pl" data-w="new">+ 내 탭 만들기</button>'
    : edit ? '블록을 여기로 끌어다 놓으세요<small>오른쪽 목록에서 잡아 끌거나 [+ 넣기]를 눌러요</small>' : '담은 블록이 없어요<button class="pl" data-w="start">블록 담기</button>';
}
go.syncEdit = () => {
  const edit = editing(), side = edit && showList, had = app.classList.contains('my-side'), was = app.classList.contains('my-editing');
  const barAt = was && !edit && mine() ? BAR.getBoundingClientRect() : null;
  const gone = had && !side && mine() ? pal.P.getBoundingClientRect() : null;
  if ((had !== side || was !== edit) && mine()) glideNext();
  app.classList.toggle('my-mine', mine());
  app.classList.toggle('my-editing', edit); app.classList.toggle('my-side', side);
  if (edit !== was) edit ? barIn() : barOut(barAt);
  if (edit) {
    if (ST.options.length !== SYMS.length + 1) ST.innerHTML = '<option value="">마지막에 보던 종목</option>' + SYMS.map(s => `<option value="${s.code}">${esc(s.name)}</option>`).join('');
    if (!document.activeElement?.matches('option')) ST.value = myTabs().find(t => t.on).start ?? '';
  }
  if (edit) { const L = myTabs(); if (document.activeElement !== NM) NM.value = L.find(t => t.on).name; DUP.disabled = L.length >= MYMAX; DUP.title = DUP.disabled ? `탭은 ${MYMAX}개까지 만들 수 있어요` : '탭 복제' }
  side ? pal.open() : pal.close(gone);
  const h = histSize(); U.disabled = !h.undo; R.disabled = !h.redo; F.disabled = !S.my.length; LIST.setAttribute('aria-pressed', showList);
  const rows = editable() ? Math.max(GY, ...S.my.filter(i => shown(S.my, i)).map(i => { const [, y, , n] = absOf(S.my, i); return y + n })) : GY;
  if (rows <= GY && !edit) cv.scrollTop = 0;
  cv.classList.toggle('my-tall', rows > GY); cv.style.setProperty('--rows', rows);
  for (const s of cv.querySelectorAll('.block')) edit && at(S.my, s.dataset.i) ? s.tabIndex = 0 : s.removeAttribute('tabindex');
  if (!edit) { endPick(); frame(null); TL.pick(null) } else { if (sel && !drag) frame(sel); if (picking) markPicked(); TL.draw() }
  emptyText(edit);
};
