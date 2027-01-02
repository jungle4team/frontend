// 로그인 화면의 미리 보기. 앱을 줄여 그린 그림이고, 시세나 종목 자료를 쓰지 않음 (값과 이름은 적지 않음).
// 말 한마디에 화면이 어떻게 바뀌는지 네 장면을 차례로 보여 줌. 모양은 index.html의 '로그인 화면의 미리 보기' 부분
const SCENES = [
  ['차트 바꾸기', '주봉으로 바꿔 줘', '주봉으로 바꿨어요'],
  ['지표 넣기', '20일선 넣어 줘', '20일선을 넣었어요'],
  ['화면 꾸미기', '호가 블록 추가해 줘', '호가 블록을 넣었어요'],
  ['직접 주문', '이 종목 한 주 사 줘', '채웠어요. 직접 눌러 주세요'],
];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/* 정해진 식으로 그린 봉. 열 때마다 같은 모양 */
function bars(n, k) {
  let v = 50; const L = Array.from({ length: n }, (_, i) => { const o = v; v = o + Math.sin(i * 1.7 + k) * 6 + Math.cos(i * .5 + k) * 4 + (i > n * .6 ? 1.8 : -.4); return { o, c: v, h: Math.max(o, v) + 2 + i % 3 * 2, l: Math.min(o, v) - 2 - i % 2 * 3 } });
  const top = Math.max(...L.map(d => d.h)), low = Math.min(...L.map(d => d.l)), y = p => (6 + (top - p) / (top - low) * 88).toFixed(1), w = 300 / n, x = i => i * w + w / 2;
  const draw = L.map((d, i) => { const c = `var(--${d.c >= d.o ? 'up' : 'dn'})`; return `<path d="M${x(i).toFixed(1)} ${y(d.h)}V${y(d.l)}" stroke="${c}" vector-effect="non-scaling-stroke"/><rect x="${(x(i) - w * .34).toFixed(1)}" y="${y(Math.max(d.o, d.c))}" width="${(w * .68).toFixed(1)}" height="${Math.max(.8, y(Math.min(d.o, d.c)) - y(Math.max(d.o, d.c))).toFixed(1)}" fill="${c}"/>` }).join('');
  const line = L.map((_, i) => { const S = L.slice(Math.max(0, i - 5), i + 1); return `${x(i).toFixed(1)},${y(S.reduce((a, d) => a + d.c, 0) / S.length)}` }).join(' ');
  return { draw, line };
}
const D = bars(56, 0), W = bars(26, 2.2), row = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const svg = (cls, b) => `<svg class="${cls}" viewBox="0 0 300 100" preserveAspectRatio="none" fill="none">${b.draw}</svg>`, ma = b => `<svg class="ma" viewBox="0 0 300 100" preserveAspectRatio="none" fill="none"><polyline points="${b.line}" stroke="var(--warn)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
export const preview = () => `<figure class="pv" aria-label="말로 화면을 바꾸는 모습을 그린 그림"><div class="pv-app" data-scene="-1" aria-hidden="true">
  <div class="pv-top"><b>Jay</b><i></i><i></i></div><div class="pv-notch"><span class="pv-wave"><i></i><i></i><i></i></span><span class="pv-say">AI에게 말하기</span></div>
  <div class="pv-list">${row(7, i => `<p><i style="width:${[52, 40, 60, 46, 56, 38, 50][i]}%"></i><i class="${i % 3 ? 'up' : 'dn'}"></i></p>`)}</div>
  <div class="pv-chart"><span class="pv-tf"><em>일</em><em>주</em></span>${svg('d', D)}${svg('w', W)}${ma(W)}</div>
  <div class="pv-low">${row(3, i => `<i style="width:${[80, 62, 71][i]}%"></i>`)}</div>
  <div class="pv-book">${row(8, i => `<i class="${i < 4 ? 'dn' : 'up'}" style="width:${[46, 70, 58, 84, 76, 52, 64, 40][i]}%"></i>`)}</div>
  <div class="pv-order"><p><em>팔기</em><em>사기</em></p><p class="f"><span>가격</span><i></i></p><p class="f"><span>수량</span><b>1주</b></p><strong>매수</strong></div>
</div><figcaption><span role="group" aria-label="장면 고르기">${SCENES.map(([t], i) => `<button type="button" data-g="scene" data-v="${i}">${t}</button>`).join('')}</span><button type="button" data-g="halt" aria-pressed="false">멈추기</button></figcaption></figure>`;

let el = null, T = [], at = -1, halt = false;
const later = (ms, f) => T.push(setTimeout(f, ms)), clear = () => { T.forEach(clearTimeout); T = [] };
export function play(i) {
  if (!el) return; clear(); at = i; const app = el.querySelector('.pv-app'), say = el.querySelector('.pv-say'), [, ask, done] = SCENES[i]; el.querySelectorAll('[data-g=scene]').forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  const end = () => { say.textContent = done; app.classList.remove('hear'); app.dataset.scene = i; if (!halt && !still()) later(3200, () => play((i + 1) % SCENES.length)) };
  app.dataset.scene = i ? i - 1 : -1; if (still()) return end(); app.classList.add('hear'); say.textContent = '듣고 있어요';
  [...ask].forEach((_, k) => later(700 + k * 60, () => { say.textContent = ask.slice(0, k + 1) })); later(1200 + ask.length * 60, end);
}
export function pause(b) { halt = !halt; b.textContent = halt ? '이어 보기' : '멈추기'; b.setAttribute('aria-pressed', halt); if (!halt) play((at + 1) % SCENES.length) }
export function start(root) { el = root.querySelector('.pv'); halt = false; if (el) play(0) }
export function finish() { clear(); el = null }
