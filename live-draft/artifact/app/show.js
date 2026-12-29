// 로그인 화면의 미리 보기. 따로 그린 그림이 아니라 진짜 앱을 줄여서 띄우고(onboard.js), 진짜 노치에 말을 걸어 기능을 차례로 보여 줌.
// 장면 순서는 첫 문장(먼저 알려주고, 말로 확인하고, 내가 직접 주문합니다)을 따름. 이름은 onboard.js의 SHOW
import './main.js';
import { $, go, movesOf, pct, span } from './core.js';
import { say, hear } from './ai.js';

/* 장면마다 시작할 때 처음 모습으로 되돌린 뒤 run을 부름. ms는 다음 장면까지 */
const SCENES = [
  { ms: 4600, run() { const m = movesOf().at(-1); if (m) say({ t: `삼성전자가 ${span(m.from, m.to)}에 ${pct(m.pct, 1)} 움직였어요.\n${m.title}`, acts: [['ev', m.id, '이유 보기']] }) } },
  { ms: 7200, run: () => hear('가장 많이 오른 때는 왜 올랐어?') },
  { ms: 7000, run: () => hear('20일선이랑 볼린저밴드 그려 줘') },
  { ms: 6400, run: () => hear('업종 비교 보여 줘') },
  { ms: 8600, run() { hear('삼성전자 열 주 사 줘'); at(4300, press) } },
];
const still = matchMedia('(prefers-reduced-motion: reduce)');
let timers = [], box = null, ptr = null, now = 0, halted = false, turn = () => {};
const at = (ms, f) => timers.push(setTimeout(f, ms)), stop = () => { timers.forEach(clearTimeout); timers = []; ptr?.getAnimations().forEach(a => a.cancel()) };

/* 마지막 장면: 매수는 사람이 직접 누름. 화살표 그림만 움직이고 진짜로 누르지는 않음 */
function press() {
  const find = () => $('.block[data-b=order] .bd:not(.zz):not(.gh) .main[data-o=review]'), b = find(); if (!b) return;
  const f = box.getBoundingClientRect(), r = b.getBoundingClientRect(); ptr.style.left = `${r.left - f.left + r.width * .58}px`; ptr.style.top = `${r.top - f.top + r.height * .45}px`;
  ptr.animate([{ opacity: 0, translate: '-7rem 5rem' }, { opacity: 1, offset: .2 }, { opacity: 1, translate: '0 0' }], { duration: 950, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
  at(1050, () => find()?.animate([{ scale: 1 }, { scale: .97, filter: 'brightness(.86)' }, { scale: 1 }], { duration: 300, easing: 'ease-out' }));
  at(3000, () => ptr.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }));
}
export function play(i) {
  stop(); now = i; turn(i); go.stage(true);
  at(700, SCENES[i].run); at(700 + SCENES[i].ms, () => { if (!halted) play((i + 1) % SCENES.length) });
}
/* 멈추면 지금 장면을 끝까지 보여 주고 거기서 기다림 */
export const halt = on => { halted = on; if (!on) play((now + 1) % SCENES.length) };
export function start(frame, onTurn) {
  box = frame; turn = onTurn; halted = still.matches; ptr = document.createElement('div'); ptr.className = 'g-ptr';
  ptr.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 2.500v17l4.600-4.300 2.900 6.500 2.900-1.300-2.900-6.300h6.300z" fill="#fff" stroke="#111" stroke-width="1.400" stroke-linejoin="round"/></svg>'; box.append(ptr);
  if (still.matches) { turn(-1); go.stage(true) } else play(0); // 움직임을 줄이도록 해 둔 컴퓨터에서는 저절로 넘기지 않음
}
export function finish() { stop(); ptr = null; go.stage(false) }
