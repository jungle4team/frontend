// 로그인 화면의 미리 보기. 종목 상세 창을 줄여 그린 그림이고, 칸의 자리와 문구는 실제 화면과 같게 둠 (실제 화면을 바꾸면 여기도 맞출 것).
// 그림 속 회사는 없는 회사이고 값도 예시. 시세나 계좌 자료를 쓰지 않음. 모양은 index.html의 '로그인 화면의 미리 보기' 부분
const SCENES = [ // 단추 이름, 하는 말, 노치의 답, 그 아래 작은 글
  ['차트 바꾸기', '주봉으로 바꿔 줘', '주봉으로 바꿨어요.', ''],
  ['지표 넣기', 'RSI 켜 줘', 'RSI를 켰어요.', ''],
  ['화면 꾸미기', '호가도 보여 줘', '호가를 켰어요.', ''],
  ['직접 주문', '이 종목 한 주 사 줘', '바다중공업 1주 매수를 지금 호가로 채웠어요.', '가격과 금액을 확인한 뒤 직접 눌러 주세요.'],
];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const won = n => Math.round(n).toLocaleString('ko-KR'), row = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(''), up = v => v < 0 ? 'dn' : 'up';

/* ───────── 차트: 정해진 식으로 만든 봉이라 열 때마다 같은 모양. 마지막 봉은 늘 24,150원 ───────── */
const NOW = 24150, SHOW = 64;
function series(seed, wild, last, jump) {
  let x = seed; const R = () => (x = x * 16807 % 2147483647) / 2147483647, L = []; let c = NOW;
  for (let i = 0; i < SHOW + 60; i++) { // 끝에서부터 거꾸로
    const d = i === 0 ? last : i === jump ? -.089 : (R() - .49) * wild + Math.sin(i / 9 + seed) * wild * .12 + Math.log(c / NOW) * .03, o = c / (1 + d) * (1 + (R() - .5) * wild * .25);
    L.unshift({ o, c, h: Math.max(o, c) * (1 + R() * wild * .3), l: Math.min(o, c) * (1 - R() * wild * .3), v: (.4 + R() * .5) * (i === jump ? 2.6 : 1) }); c /= 1 + d;
  }
  return L;
}
const mean = (L, i, n) => { const S = L.slice(i - n + 1, i + 1); return S.reduce((a, b) => a + b.c, 0) / n };
function rsi(L, i) { let u = 0, d = 0; for (let k = i - 13; k <= i; k++) { const v = L[k].c - L[k - 1].c; if (v > 0) u += v; else d -= v } return 100 * u / (u + d) }
const MA = [[5, 'var(--warn)'], [20, 'var(--ink)'], [60, '#8a4fc4']], svg = b => `<svg viewBox="0 0 300 100" preserveAspectRatio="none" fill="none">${b}</svg>`, path = (P, c) => `<polyline points="${P.join(' ')}" stroke="${c}" stroke-width="1.3" vector-effect="non-scaling-stroke"/>`;
function chart(cls, L, step, dates) {
  const V = L.slice(-SHOW), at = L.length - SHOW, top = Math.max(...V.map(b => b.h)) * 1.02, low = Math.min(...V.map(b => b.l)) * .985, y = p => ((top - p) / (top - low) * 100).toFixed(2), w = 300 / SHOW, x = i => (i * w + w / 2).toFixed(1), big = Math.max(...V.map(b => b.v)), col = b => `var(--${b.c >= b.o ? 'up' : 'dn'})`;
  const ticks = []; for (let p = Math.ceil(low / step) * step; p < top; p += step) if (Math.abs(p - NOW) > (top - low) * .06) ticks.push(p); // 지금 가격표와 겹치는 눈금은 뺌
  const cross = dates.map((_, i) => (i + .5) * 300 / dates.length);
  const grid = b => cross.map(v => `<path d="M${v} 0V100" stroke="var(--line)" vector-effect="non-scaling-stroke"/>`).join('') + b;
  return `<div class="pv-cv ${cls}"><p class="pv-ma">${MA.map(([n, c]) => `<span style="color:${c}">MA${n} ${won(mean(L, L.length - 1, n))}</span>`).join('')}</p>
    <div class="pv-pane">${svg(grid(ticks.map(p => `<path d="M0 ${y(p)}H300" stroke="var(--line)" vector-effect="non-scaling-stroke"/>`).join('')
      + V.map((b, i) => `<path d="M${x(i)} ${y(b.h)}V${y(b.l)}" stroke="${col(b)}" vector-effect="non-scaling-stroke"/><rect x="${(x(i) - w * .36).toFixed(1)}" y="${y(Math.max(b.o, b.c))}" width="${(w * .72).toFixed(1)}" height="${Math.max(.6, y(Math.min(b.o, b.c)) - y(Math.max(b.o, b.c))).toFixed(2)}" fill="${col(b)}"/>`).join('')
      + MA.map(([n, c]) => path(V.map((_, i) => `${x(i)},${y(mean(L, at + i, n))}`), c)).join('') + `<path d="M0 ${y(NOW)}H300" stroke="var(--up)" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>`))}
      ${ticks.map(p => `<em style="top:${y(p)}%">${won(p)}</em>`).join('')}<em class="now" style="top:${y(NOW)}%">${won(NOW)}</em></div>
    <div class="pv-vol">${svg(grid(V.map((b, i) => `<rect x="${(x(i) - w * .36).toFixed(1)}" y="${(100 - b.v / big * 78).toFixed(1)}" width="${(w * .72).toFixed(1)}" height="${(b.v / big * 78).toFixed(1)}" fill="${col(b)}" opacity=".5"/>`).join('')))}<span>거래량</span></div>
    <div class="pv-rsi">${svg(grid(`<path d="M0 30H300M0 70H300" stroke="var(--sub)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" opacity=".6"/>` + path(V.map((_, i) => `${x(i)},${(100 - rsi(L, at + i)).toFixed(1)}`), '#8a4fc4')))}<span style="color:#8a4fc4">RSI(14)</span><em style="top:30%">70</em><em style="top:70%">30</em></div>
    <p class="pv-days">${dates.map(d => `<span>${d}</span>`).join('')}</p></div>`;
}

/* ───────── 나머지 칸 ───────── */
const WATCH = [['바다중공업', '20주', 31000, 24150, 2.33], ['하늘전자', '5주', 30500, 118400, .85], ['누리반도체', '1주', 13000, 561000, -1.42], ['별빛자동차', '6주', -19200, 121600, .91], ['한길해운', '운송', 0, 113700, 1.16], ['다온소프트', '인터넷', 0, 247500, 1.23]];
const pc = v => `${v < 0 ? '−' : '+'}${Math.abs(v)}%`, seg = (L, on) => `<span class="pv-seg">${L.map(t => `<em${on.includes(t) ? ` class="${t === '일' ? 'a' : t === '주' ? 'b' : 'on'}"` : ''}>${t}</em>`).join('')}</span>`, kv = L => L.map(([a, b]) => `<p class="pv-kv"><span>${a}</span><b>${b}</b></p>`).join('');
const ASK = [957, 1540, 1379, 2435, 1081, 1429], BID = [758, 1292, 1491, 2112, 1068, 1578];
export const preview = () => `<figure class="pv" aria-label="말로 화면을 바꾸는 모습을 그린 그림"><div class="pv-app" data-scene="-1" aria-hidden="true">
  <div class="pv-top"><b>Jay</b>${seg(['홈', '내 계좌'], ['홈'])}<span>기본</span><u></u><span><i></i>장중</span><span class="pv-pill">알림함</span></div>
  <div class="pv-notch"><span class="pv-wave"><i></i><i></i><i></i><i></i></span><span class="pv-say"><b>AI에게 말하기</b><small></small></span><em>되돌리기</em></div>
  <div class="pv-strip"><span>내 자산 <b>5,365,600원</b></span><span>오늘 손익 <b class="up">+14,500원 +0.27%</b></span><span>예수금 <b>3,000,000원</b></span></div>
  <div class="pv-b pv-watch"><p class="pv-tabs"><em class="on">관심</em><em>보유</em><em>최근</em></p><p class="pv-find">종목 이름이나 코드</p>${WATCH.map(([n, a, g, p, r], i) => `<p class="pv-li${i ? '' : ' on'}"><s>★</s><span><b>${n}</b><small>${a}${g ? ` <b class="${up(g)}">${g < 0 ? '−' : '+'}${won(Math.abs(g))}</b>` : ''}</small></span><span><b>${won(p)}</b><small class="${up(r)}">${pc(r)}</small></span></p>`).join('')}</div>
  <div class="pv-b pv-book"><p class="pv-h"><b>호가</b><span>체결강도 <b class="up">107%</b></span></p>${ASK.map((q, i) => `<p class="sl"><span><i style="width:${q / 26}%"></i>${won(q)}</span><b class="up">${won(24450 - i * 50)}</b><span></span></p>`).join('')}${BID.map((q, i) => `<p class="${i ? '' : 'at'}"><span></span><b class="up">${won(NOW - i * 50)}</b><span><i style="width:${q / 26}%"></i>${won(q)}</span></p>`).join('')}</div>
  <div class="pv-b pv-chart"><p class="pv-ch"><b>바다중공업</b><span>코스피</span><strong>24,150<small>원</small></strong><span class="up">+550 (+2.33%)</span><u></u>${seg(['KRX', 'NXT', '통합'], ['KRX'])}${seg(['1분', '5분', '일', '주', '월'], ['일', '주'])}</p>${chart('d', series(7919, .036, .0233, 19), 2000, ['10/7', '10/23', '11/9', '11/23', '12/8', '12/23'])}${chart('w', series(4241, .062, .031, -1), 2000, ['11월', '1월', '4월', '6월', '9월', '11월'])}</div>
  <div class="pv-b pv-why"><p class="pv-h"><b>크게 움직인 날</b><span>12월 2일</span></p><p class="pv-lead"><strong class="dn">−8.9%</strong> 거래일 1일</p><p class="pv-s">거래량은 평소의 3.7배였어요.</p>${[['12.02', -8.9], ['8.10', 10.7], ['6.12', -8.3], ['4.16', -6.9]].map(([d, v], i) => `<p class="pv-mv${i ? '' : ' on'}"><span>${d}</span><b class="${up(v)}">${pc(v)}</b></p>`).join('')}</div>
  <div class="pv-b pv-flow"><p class="pv-h"><b>누가 샀을까</b><span class="pv-tabs"><em>1일</em><em class="on">5일</em><em>20일</em></span></p><p class="pv-lead"><strong>외국인</strong> 가장 많이 샀어요</p>${[['외국인', 46, '+6만주'], ['기관', 4, '+4,286주'], ['개인', -46, '−6만주']].map(([n, v, t]) => `<p class="pv-fl"><span>${n}</span><u><i class="${up(v)}" style="${v < 0 ? 'right' : 'left'}:50%;width:${Math.abs(v)}%"></i></u><b class="${up(v)}">${t}</b></p>`).join('')}<p class="pv-s">12월 29일까지 거래일 5일의 수량이에요.</p></div>
  <div class="pv-b pv-info"><p class="pv-h"><b>종목 정보</b><span>코스피</span></p><p class="pv-3"><span>업종<b>조선</b></span><span>시가총액<b>21.3조원</b></span><span>거래량<b>141만주</b></span></p><p class="pv-s"><b>52주</b></p><p class="pv-52"><b>19,330</b><u><i></i></u><b>27,800</b></p><p class="pv-s">최고가보다 <b class="dn">−13.1%</b></p></div>
  <div class="pv-b pv-order"><p class="pv-h"><b>주문 <em>KRX</em></b><span>살 수 있는 돈 3,000,000원</span></p><p class="pv-side"><span>팔기<b class="dn">24,150</b></span><span class="on">사기<b class="up">24,200</b></span></p>
    <div class="pv-fill"><p class="pv-in"><span>지정가</span><b><i>−</i>24,200<i>+</i></b></p><p class="pv-in"><span>수량</span><b><i>−</i>1<i>+</i></b></p><p class="pv-pct"><em>10%</em><em>25%</em><em>50%</em><em>최대</em></p>${kv([['주문 금액', '24,200원'], ['내 평균 단가', '22,600 → 22,676']])}<p class="pv-go">매수</p><p class="pv-s">AI는 채우기만 해요. 주문은 직접 눌러야 나가요</p><p class="pv-tabs"><em class="on">대기 0</em><em>오늘 내역 1</em></p><p class="pv-s">기다리는 주문이 없어요</p></div>
    <div class="pv-ask"><strong>바다중공업 1주를<br>24,200원에 살까요?</strong>${kv([['주문', '지정가 <span class="up">매수</span>'], ['수량', '1주'], ['거래소', 'KRX'], ['주문 금액', '24,200원']])}<p class="pv-2"><em>돌아가기</em><em class="pv-go">실제 매수 주문 넣기</em></p></div></div>
  <div class="pv-dock">${['계좌', '관심', '호가', '움직임', '투자자', '정보', '비교', '체결', '주문'].map(t => `<span class="${t === '호가' ? 'bk' : t === '비교' || t === '체결' ? 'no' : ''}">${t}</span>`).join('')}</div>
</div><figcaption><span role="group" aria-label="장면 고르기">${SCENES.map(([t], i) => `<button type="button" data-g="scene" data-v="${i}">${t}</button>`).join('')}</span><span class="sub">예시 화면<button type="button" data-g="halt" aria-pressed="false">멈추기</button></span></figcaption></figure>`;

let el = null, T = [], at = -1, halt = false;
const later = (ms, f) => T.push(setTimeout(f, ms)), clear = () => { T.forEach(clearTimeout); T = [] };
export function play(i) {
  if (!el) return; clear(); at = i; const app = el.querySelector('.pv-app'), [say, note] = el.querySelector('.pv-say').children, [, ask, done, more] = SCENES[i]; el.querySelectorAll('[data-g=scene]').forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  const end = () => { say.textContent = done; note.textContent = more; app.classList.remove('hear'); app.classList.add('told'); app.dataset.scene = i; if (!halt && !still()) later(3600, () => play((i + 1) % SCENES.length)) };
  app.classList.remove('told'); note.textContent = ''; app.dataset.scene = i ? i - 1 : -1; if (still()) return end(); app.classList.add('hear'); say.textContent = '듣고 있어요';
  [...ask].forEach((_, k) => later(700 + k * 60, () => { say.textContent = ask.slice(0, k + 1) })); later(1200 + ask.length * 60, end);
}
export function pause(b) { halt = !halt; b.textContent = halt ? '이어 보기' : '멈추기'; b.setAttribute('aria-pressed', halt); if (!halt) play((at + 1) % SCENES.length) }
export function start(root) { el = root.querySelector('.pv'); halt = false; if (el) play(0) }
export function finish() { clear(); el = null }
