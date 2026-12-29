// 로그인과 가입. 팀의 온보딩 플로우를 따름: 랜딩 → Google 확인 → 가입한 사람은 메인, 처음인 사람은 약관 → 프로필 → 메인과 환영 안내.
// Google 클라이언트 ID가 있으면 localhost에서는 진짜 Google로 로그인하고(google.js), 없으면 흉내 창을 씀. 적은 것은 이 브라우저에만 둠. 가입과 로그아웃은 data-agent="off-limits"라 사람이 직접 눌러야 함
import { user, setUser, onUser, GOOGLE } from './user.js';
import { real, load, signIn } from './google.js';
import { TEAM, BANK } from './real.js';
import * as team from './team.js';

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $ = (s, n = document) => n.querySelector(s);
const DRAFT = 'draft4-signup'; // 가입을 하다가 나가면 그 단계부터 이어 감 (명세서의 '처음 설정 안내')
const MEMBERS = 'draft4-members'; // Google 계정마다의 가입 정보. 같은 계정으로 다시 들어오면 바로 메인으로 감
const remember = () => { if (user.sub) try { localStorage.setItem(MEMBERS, JSON.stringify({ ...read(MEMBERS, {}), [user.sub]: user })) } catch { } };
const root = document.documentElement;
const mode = read('draft4-look', {}).mode; if (mode === 'dark' || mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) root.className = 'dark'; // 앱이 켜지기 전에도 고른 밝기로

const TERMS = [
  ['svc', true, '서비스 이용약관', '계좌와 시세를 보여 주고, 본인이 누른 주문만 증권사에 보내요.'],
  ['risk', true, '투자 위험 안내', '주식 투자는 원금을 잃을 수 있어요. 이 서비스는 사거나 팔라는 의견을 드리지 않고, 주문은 본인이 확인하고 넣어요.'],
  ['views', false, '종목 열람 기록', '어떤 종목을 봤는지 기록해 투자 성향 분석에 써요.'],
  ['acts', false, '주문 관련 행동 기록', '주문 확인과 취소 같은 행동을 기록해 분석에 써요.'],
  ['asks', false, 'AI 질문 기록', 'AI에게 한 질문을 기록해 분석에 써요.'],
];
const INTERESTS = ['반도체', 'AI', '바이오', '이차전지', '자동차', '금융', '소비재', '콘텐츠'];
const STYLES = [['단타', '짧은 기간 보유'], ['스윙', '중간 기간 보유'], ['장투', '긴 기간 보유']];
const FEATURES = [
  ['뉴스 브리핑', '내 종목과 시장 이슈를 먼저 정리해서 보여줘요.'],
  ['음성 에이전트', '말로 화면을 바꾸고, 종목을 찾고, 이어서 질문해요.'],
  ['주식 거래', '차트와 호가를 보면서 주문해요. 제출은 항상 직접 눌러요.'],
];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const face = (u, cls = '') => `<span class="g-face ${cls}">${u.image ? `<img src="${esc(u.image)}" alt="">` : esc([...(u.nick || '')][0] ?? '?')}</span>`;

/* ───────── 그림 ───────── */
/* 고정된 값으로 그린 봉. 화면을 다시 열어도 같은 모양 (환영 안내의 작은 그림) */
function candles(n, w = 6, gap = 2) {
  let v = 54;
  const L = Array.from({ length: n }, (_, i) => { const o = v; v = o + Math.sin(i * 1.7) * 7 + Math.cos(i * .55) * 4 + (i > n * .62 ? 2.4 : -.3); return { o, c: v, hi: Math.max(o, v) + 3 + (i % 3) * 2, lo: Math.min(o, v) - 3 - (i % 2) * 3 } });
  const top = Math.max(...L.map(d => d.hi)), low = Math.min(...L.map(d => d.lo)), y = p => (4 + (top - p) / (top - low) * 92).toFixed(1); // 칸 높이를 다 쓰게
  const out = L.map((d, i) => { const x = i * (w + gap), col = d.c >= d.o ? 'var(--up)' : 'var(--dn)'; return `<path d="M${x + w / 2} ${y(d.hi)}V${y(d.lo)}" stroke="${col}" stroke-width="1" vector-effect="non-scaling-stroke"/><rect x="${x}" y="${y(Math.max(d.o, d.c))}" width="${w}" height="${Math.max(1, y(Math.min(d.o, d.c)) - y(Math.max(d.o, d.c))).toFixed(1)}" fill="${col}"/>` }).join('');
  return `<svg viewBox="0 0 ${n * (w + gap) - gap} 100" preserveAspectRatio="none" aria-hidden="true">${out}</svg>`;
}
const rows = L => `<ul class="g-rows">${L.map(([a, b, c = '']) => `<li><span>${a}</span><em class="${c}">${b}</em></li>`).join('')}</ul>`;
const wave = '<span class="g-wave"><i></i><i></i><i></i><i></i></span>';

/* ───────── 랜딩의 미리 보기 ───────── */
/* 그림이 아니라 진짜 앱(#app)을 이 창으로 옮겨 와 줄여서 보여 줌. 로그인하면 제자리로 돌려놓음. 장면은 show.js */
const SHOW = ['먼저 알림', '이유 찾기', '차트 그리기', '화면 바꾸기', '직접 주문'];
const HALT = [['M7 5h3.500v14H7zM13.500 5H17v14h-3.500z', '멈추기'], ['M8 5l11 7-11 7z', '이어 보기']].map(([d, t]) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>${t}`);
const demo = () => `<figure class="g-demo" aria-label="말로 화면을 바꾸는 예시"><div class="g-screen" aria-hidden="true"></div>
  <figcaption><span class="g-pick" role="group" aria-label="예시 고르기">${SHOW.map((t, i) => `<button type="button" data-g="scene" data-v="${i}">${t}</button>`).join('')}</span><span class="sub">예시 화면</span><button type="button" data-g="halt">${HALT[0]}</button></figcaption></figure>`;
const app = document.getElementById('app'); let show = null, sizer = null, halt = false;
/* 넓은 창에서는 노트북만 한 화면을 통째로 줄이고, 좁은 창에서는 그 너비의 화면을 위에서부터 보여 줌 */
function fit() {
  const f = app.parentElement, w = innerWidth <= 1180 ? innerWidth : Math.round(78 * parseFloat(getComputedStyle(root).fontSize)), k = f.clientWidth / w;
  app.style.cssText = `width:${w}px;height:${Math.ceil(f.clientHeight / k)}px;transform:scale(${k})`;
}
function mount() {
  const f = $('.g-screen', gate); if (!f) return; /* 팀 백엔드에서는 예시 화면을 두지 않음 */ f.append(app); fit(); sizer = new ResizeObserver(fit); sizer.observe(f); halt = false; $('[data-g=halt]', gate).hidden = still();
  import('./show.js').then(m => {
    if (app.parentElement !== f) return; show = m; f.classList.add('on');
    m.start(f, i => f.parentElement.querySelectorAll('.g-pick button').forEach((b, k) => b.setAttribute('aria-pressed', k === i)));
  }).catch(() => f.classList.add('on'));
}
function unmount() { if (!app.closest('.g-screen')) return; sizer.disconnect(); document.body.prepend(app); app.removeAttribute('style'); show?.finish(); show = null }

/* ───────── 화면: 랜딩, 약관, 프로필 ───────── */
let gate = null, draft = null;
const keep = () => { const step = gate && $('form', gate)?.dataset.step; if (draft && step) try { localStorage.setItem(DRAFT, JSON.stringify({ step, draft })) } catch { } };
const outside = () => [...document.body.children].filter(n => n !== gate && !/^(SCRIPT|DIALOG)$/.test(n.tagName));
function open(step) {
  if (!gate) {
    gate = document.createElement('div'); gate.className = 'gate'; gate.dataset.agent = 'off-limits'; gate.setAttribute('role', 'dialog'); gate.setAttribute('aria-modal', 'true');
    gate.addEventListener('click', onGate); gate.addEventListener('change', onChange); gate.addEventListener('input', onChange); gate.addEventListener('submit', onSubmit);
    document.body.append(gate);
  }
  unmount(); outside().forEach(n => n.inert = true);
  gate.setAttribute('aria-label', step === 'land' ? '로그인' : '가입');
  gate.innerHTML = step === 'land' ? land() : step === 'terms' ? terms() : profile();
  gate.scrollTop = 0;
  if (step === 'land') { mount(); $('.g-google', gate).focus({ preventScroll: true }); if (real() && !TEAM) load().catch(() => { }) } // 누를 때 창이 막히지 않게 미리 받음
  else { const f = $(step === 'terms' ? 'input' : '[name=nick]', gate); f.focus({ preventScroll: true }); if (step === 'profile') f.setSelectionRange(f.value.length, f.value.length) } // 이어서 적을 때 커서는 끝에
  if (step !== 'land') { check(); keep() }
}
function close() {
  unmount();
  outside().forEach(n => n.inert = false);
  gate?.remove(); gate = null;
  drawWho();
}
const land = () => `<div class="g-land">
  <header class="g-logo">Jay<span class="sub">Just Say</span></header>
  <div class="g-hero">
    <div>
      <h1>먼저 알려주고, 말로 확인하고,<br>내가 직접 주문합니다</h1>
      <p class="g-lead">뉴스와 차트, 계좌를 오가던 일을 한곳에서. 화면은 내 방식대로 만들고 말로 다룹니다.</p>
      <button class="g-google" data-g="auth"><i aria-hidden="true">G</i>Google로 시작하기</button>
      <p class="g-small" data-note role="status">처음이어도 같은 단추로 가입해요.</p>
    </div>
    ${TEAM ? '' : demo()}
  </div>
  <ul class="g-feats">${FEATURES.map(([a, b]) => `<li><h3>${a}</h3><p>${b}</p></li>`).join('')}</ul>
</div>`;
const stepHead = (n, back) => `<div class="g-head"><button type="button" data-g="${back}">이전</button><span class="sub">가입 ${n} / 2</span></div>`;
function terms() {
  const t = draft.terms, line = ([k, need, name, more]) => `<li>
    <label><input type="checkbox" name="${k}"${t[k] ? ' checked' : ''}${need ? ' data-need' : ''}><span><em>${need ? '필수' : '선택'}</em>${name}</span></label>
    <button type="button" data-g="more" data-v="${k}" aria-expanded="false" aria-controls="g-${k}">보기</button>
    ${need ? '' : `<p class="g-why">${more}</p>`}
    <p class="g-more" id="g-${k}" hidden>${need ? `${more}<br>` : ''}시안용 요약이에요. 전문은 정해지면 넣어요.</p>
  </li>`;
  return `<form class="g-step" data-step="terms">${stepHead(1, 'land')}
    <h2>약관에 동의해 주세요</h2>
    <p class="g-lead">필수 항목에 모두 동의하면 다음으로 갈 수 있어요. 선택 항목은 동의하지 않아도 가입돼요.</p>
    <ul class="g-agree g-all"><li><label><input type="checkbox" name="all"${TERMS.every(([k]) => t[k]) ? ' checked' : ''}><span><b>모두 동의</b><small class="sub">선택 항목까지 한 번에</small></span></label></li></ul>
    <ul class="g-agree">${TERMS.filter(x => x[1]).map(line).join('')}</ul>
    <ul class="g-agree">${TERMS.filter(x => !x[1]).map(line).join('')}</ul>
    <button class="g-main" disabled>다음</button>
  </form>`;
}
function profile() {
  const d = draft;
  return `<form class="g-step" data-step="profile" autocomplete="off">${stepHead(2, 'terms')}
    <h2>프로필을 설정해 주세요</h2>
    <div class="g-photo">${face(d, 'big')}<div><p>프로필 이미지 <span class="sub">(선택)</span></p><label class="g-file">이미지 고르기<input type="file" accept="image/*" name="photo"></label><button type="button" data-g="nophoto"${d.image ? '' : ' hidden'}>지우기</button></div></div>
    <label class="g-field">닉네임<input name="nick" maxlength="12" placeholder="닉네임을 입력해 주세요" value="${esc(d.nick ?? '')}"></label>
    <fieldset><legend>어떤 분야에 관심이 있나요? <span class="sub">(선택, 여러 개 가능)</span></legend><div class="g-chips">${INTERESTS.map(v => `<label><input type="checkbox" name="interest" value="${v}"${d.interests.includes(v) ? ' checked' : ''}><span>${v}</span></label>`).join('')}</div></fieldset>
    <fieldset><legend>어떤 투자 스타일을 선호하나요?</legend><div class="g-styles">${STYLES.map(([v, s]) => `<label><input type="radio" name="style" value="${v}"${d.style === v ? ' checked' : ''}><span><b>${v}</b><small>${s}</small></span></label>`).join('')}</div></fieldset>
    <button class="g-main" disabled>가입 완료</button>
  </form>`;
}
/* 다음 단추: 필수를 다 채웠을 때만 켬 */
function check() {
  const f = $('form', gate); if (!f) return;
  const all = $('[name=all]', f); if (all) { const n = TERMS.filter(([k]) => draft.terms[k]).length; all.checked = n === TERMS.length; all.indeterminate = n > 0 && n < TERMS.length } // 일부만 골랐으면 줄표
  const ok = f.dataset.step === 'terms' ? [...f.querySelectorAll('[data-need]')].every(x => x.checked) : !!draft.nick?.trim() && !!draft.style;
  $('.g-main', f).disabled = !ok;
}
function onChange(e) {
  const t = e.target; if (!draft) return;
  if (t.name === 'photo') { if (e.type === 'change' && t.files[0]) photo(t.files[0]); return }
  if (t.name === 'nick') { draft.nick = t.value; if (!draft.image) $('.g-face', gate).textContent = [...draft.nick.trim()][0] ?? '?' }
  else if (t.name === 'interest') draft.interests = [...gate.querySelectorAll('[name=interest]:checked')].map(x => x.value);
  else if (t.name === 'style') draft.style = t.value;
  else if (t.name === 'all') for (const [k] of TERMS) draft.terms[k] = $(`[name=${k}]`, gate).checked = t.checked;
  else if (t.type === 'checkbox') draft.terms[t.name] = t.checked;
  check(); keep();
}
/* 고른 그림은 128px 정사각형으로 줄여서 이 브라우저에만 둠 */
async function photo(file) {
  const img = await createImageBitmap(file).catch(() => null); if (!img || !draft || !gate) return;
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), s = Math.min(img.width, img.height);
  c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 128, 128);
  draft.image = c.toDataURL('image/jpeg', .86);
  const f = $('.g-face', gate); if (f) f.innerHTML = `<img src="${draft.image}" alt="">`;
  const x = $('[data-g=nophoto]', gate); if (x) x.hidden = false;
  keep();
}
function onSubmit(e) {
  e.preventDefault(); if ($('.g-main', e.target).disabled) return;
  if (e.target.dataset.step === 'terms') return open('profile');
  if (TEAM) return void join(e.target);
  const { account, ...filled } = draft;
  setUser({ ...filled, nick: draft.nick.trim(), sub: account?.sub, google: account?.email || GOOGLE, signedIn: true, welcomed: false }); remember(); draft = null; try { localStorage.removeItem(DRAFT) } catch { } history.replaceState(null, '', '#home'); dispatchEvent(new HashChangeEvent('hashchange')); close(); tour();
}
/* 팀 백엔드에 가입함. 고른 약관과 프로필을 그대로 보냄 */
async function join(form) {
  const b = $('.g-main', form); b.disabled = true; b.textContent = '가입하는 중…'; const r = await team.signup({ terms: draft.terms, nick: draft.nick.trim(), style: draft.style, interests: draft.interests });
  if (r.ok) { draft = null; try { localStorage.removeItem(DRAFT) } catch { } history.replaceState(null, '', '#mypage'); return location.reload() } // 다음은 계좌 연결
  b.disabled = false; b.textContent = '가입 완료'; let p = $('.g-err', form); if (!p) { p = document.createElement('p'); p.className = 'g-err sub'; p.setAttribute('role', 'alert'); b.before(p) } p.textContent = r.why;
}
function onGate(e) {
  e.stopPropagation(); // 뒤의 앱이 이 누르기를 받지 않게
  const b = e.target.closest('[data-g]'); if (!b) return; const g = b.dataset.g;
  if (g === 'auth') TEAM ? team.login() : real() ? googleAuth(b) : auth(); // 팀 백엔드는 백엔드의 Google 로그인으로 감
  else if (g === 'land' || g === 'terms') open(g);
  else if (g === 'scene') show?.play(+b.dataset.v);
  else if (g === 'halt') { halt = !halt; b.innerHTML = HALT[+halt]; show?.halt(halt) }
  else if (g === 'more') { const p = $(`#g-${b.dataset.v}`, gate); p.hidden = !p.hidden; b.setAttribute('aria-expanded', !p.hidden); b.textContent = p.hidden ? '보기' : '접기' }
  else if (g === 'nophoto') { draft.image = null; b.hidden = true; $('[name=photo]', gate).value = ''; $('.g-face', gate).textContent = [...(draft.nick ?? '').trim()][0] ?? '?'; keep() }
}

/* 진짜 Google 로그인. 가입한 계정이면 메인으로, 처음이면 약관부터(하다 만 것이 같은 계정의 것이면 이어서) */
const SAY = { popup_failed_to_open: '로그인 창이 막혔어요. 주소창에서 팝업을 허용해 주세요.', popup_closed: '' };
async function googleAuth(button) {
  const note = text => { const p = gate && $('[data-note]', gate); if (p) p.textContent = text || '처음이어도 같은 단추로 가입해요.' };
  button.disabled = true; note('');
  try {
    const { sub, email } = await signIn();
    const member = read(MEMBERS, {})[sub];
    if (member) { setUser({ ...member, google: email || member.google, signedIn: true }); close(); return }
    const left = read(DRAFT, null), mine = left?.draft?.account?.sub === sub;
    draft = { ...(mine ? left.draft : { terms: {}, interests: [], nick: '', style: null, image: null }), account: { sub, email } };
    open(mine ? left.step : 'terms');
  } catch (e) { note(SAY[e.message] ?? 'Google 로그인을 하지 못했어요. 다시 눌러 주세요.') }
  finally { button.disabled = false }
}

/* Google 확인 흉내(클라이언트 ID가 없거나 공유 페이지일 때): 처음인 사람과 가입한 사람 가운데 어느 쪽 화면을 볼지 고름 */
function auth() {
  const left = read(DRAFT, null); // 하다 만 가입
  const d = document.createElement('dialog'); d.className = 'g-auth'; d.dataset.agent = 'off-limits'; d.setAttribute('aria-labelledby', 'g-auth-h');
  d.innerHTML = `<h2 id="g-auth-h">Google 계정 확인</h2><p class="sub">시안이라 Google에는 연결하지 않아요. 어느 쪽 화면을 볼지 골라 주세요.</p>
    <button data-g="new"><b>처음 가입하는 사람</b><small>${left ? '하던 곳부터 이어 가요' : '약관 동의부터 시작해요'}</small></button>
    <button data-g="old"><b>이미 가입한 사람</b><small>바로 메인 화면으로 가요</small></button>
    <button data-g="cancel">취소</button>`;
  d.addEventListener('click', e => {
    e.stopPropagation(); const g = e.target.closest('[data-g]')?.dataset.g; if (!g) return;
    d.close();
    if (g === 'new') { draft = left?.draft ?? { terms: {}, interests: [], nick: '', style: null, image: null }; open(left?.step ?? 'terms') }
    else if (g === 'old') { setUser(user.nick ? { ...user, signedIn: true } : { signedIn: true, welcomed: true, nick: '투자자', google: GOOGLE, style: '스윙', interests: ['반도체'], terms: { svc: true, risk: true, views: true, acts: true, asks: true }, image: null }); close() } // 시연용 계정은 행동 기록에도 동의한 것으로 봄
  });
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
}

/* ───────── 환영 안내: 가입한 직후에 한 번만 ───────── */
const ART = [
  () => `<div class="g-hello">${face(user, 'huge')}</div>`,
  () => `<div class="g-card"><p><b>오늘 아침 브리핑</b></p>${rows([['<i class="mark"></i>삼성전자 자기주식 취득 결과 공시', '공시'], ['<i class="mark"></i>SK하이닉스, 외국인 3일 연속 순매수', '수급'], ['<i class="mark"></i>원/달러 1,384원으로 소폭 상승', '시장']])}<p class="sub">내 종목 소식을 먼저, 시장 이슈를 그다음에</p></div>`,
  () => `<div class="g-card"><div class="g-say">${wave}<span>차트를 주봉으로 바꿔 줘</span></div>${candles(30)}<p class="g-end"><span class="sub">주봉으로 바꿨어요.</span><span class="g-undo">되돌리기</span></p></div>`,
  () => `<div class="g-card g-ord"><div><span class="dn">팔기<b>72,300</b></span><span class="up">사기<b>72,400</b></span></div><p class="kv"><span class="sub">수량</span><span>10주</span></p><p class="kv"><span class="sub">주문 금액</span><span>724,000원</span></p><p class="g-buy">매수</p><p class="sub">이 단추는 사람만 누를 수 있어요. AI는 주문 칸을 건드리지 못해요.</p></div>`,
];
function tour() {
  setUser({ ...user, welcomed: true }); // 열었으면 본 것으로 침. 다시 저절로 열리지 않음
  let i = 0;
  const d = document.createElement('dialog'); d.className = 'g-tour'; d.dataset.agent = 'off-limits'; d.setAttribute('aria-labelledby', 'g-tour-h');
  d.innerHTML = `<button class="g-x" data-g="close" aria-label="닫기">×</button><div class="g-art" aria-hidden="true"></div><h2 id="g-tour-h" aria-live="polite"></h2><p class="g-text"></p>
    <div class="g-dots" aria-hidden="true">${ART.map(() => '<i></i>').join('')}</div>
    <div class="g-nav"><button data-g="close" class="g-skip">건너뛰기</button><span></span><button data-g="prev">이전</button><button data-g="next" class="g-main"></button></div>`;
  const draw = () => {
    const [title, text] = i ? FEATURES[i - 1] : [`${user.nick}님, 환영합니다!`, '가입이 끝났어요. 핵심 기능 세 가지만 짧게 보여드릴게요.'];
    const art = $('.g-art', d); art.innerHTML = ART[i](); if (!still()) art.animate([{ opacity: 0, transform: 'translateY(.3rem)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.23,1,.32,1)' });
    $('h2', d).textContent = title; $('.g-text', d).textContent = text;
    d.querySelectorAll('.g-dots i').forEach((x, k) => x.toggleAttribute('data-on', k === i));
    $('[data-g=prev]', d).hidden = i === 0; $('.g-skip', d).style.visibility = i === ART.length - 1 ? 'hidden' : '';
    $('[data-g=next]', d).textContent = i === ART.length - 1 ? '시작하기' : '다음';
  };
  const move = k => { const n = Math.max(0, Math.min(ART.length - 1, i + k)); if (n !== i) { i = n; draw() } };
  d.addEventListener('click', e => { e.stopPropagation(); const g = e.target.closest('[data-g]')?.dataset.g; if (g === 'close' || (g === 'next' && i === ART.length - 1)) d.close(); else if (g === 'next') move(1); else if (g === 'prev') move(-1) });
  d.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1) });
  d.addEventListener('close', () => { d.remove(); dispatchEvent(new Event('jay-welcomed')) });
  document.body.append(d); draw(); d.showModal(); $('[data-g=next]', d).focus();
}

/* 로그아웃. 시연 도구에서는 바로 가입 화면으로도 감 */
export function leave(step = 'land') { setUser({ ...user, signedIn: false }); remember(); if (step !== 'land') draft = { terms: {}, interests: [], nick: '', style: null, image: null }; open(step) }

/* ───────── 위 줄의 내 프로필 ───────── */
const who = document.getElementById('who'), pop = document.createElement('div');
pop.className = 'g-pop'; pop.dataset.agent = 'off-limits'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '내 프로필');
document.body.append(pop);
function drawWho() {
  who.hidden = !user.signedIn; pop.hidden = true; who.setAttribute('aria-expanded', 'false');
  if (!user.signedIn) return;
  who.innerHTML = face(user); who.title = `${user.nick}님`;
  pop.innerHTML = `<div class="g-me">${face(user, 'mid')}<div><b>${esc(user.nick)}</b><small class="sub">${esc(user.style)} 선호</small></div></div>`
    + (user.interests?.length ? `<p class="g-like"><span class="sub">관심 분야</span>${user.interests.map(esc).join(', ')}</p>` : '')
    + '<div class="g-menu"><button data-g="mypage">마이페이지</button><button data-g="settings">설정</button></div>'
    + '<button data-g="logout">로그아웃</button>';
}
const showPop = on => { if (on) pop.style.top = `${who.getBoundingClientRect().bottom + 6}px`; pop.hidden = !on; who.setAttribute('aria-expanded', on) }; // 좁은 창은 위 줄이 여러 줄이라 버튼 아래에 맞춤
who.addEventListener('click', () => showPop(pop.hidden));
pop.addEventListener('click', e => {
  e.stopPropagation(); const g = e.target.closest('[data-g]')?.dataset.g; if (!g) return;
  if (g === 'logout') TEAM ? team.logout().then(() => location.reload()) : leave();
  else { showPop(false); location.hash = g }
});
onUser(drawWho); // 마이페이지에서 이름을 바꾸면 위 줄도 바로 바뀜
addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !who.contains(e.target)) showPop(false) }, true);
/* 로그인 화면이 떠 있는 동안에는 앱의 단축키가 듣지 않게. 글자를 적는 것과 탭 이동, 엔터는 그대로 됨 */
addEventListener('keydown', e => {
  if (gate) e.stopImmediatePropagation();
  else if (e.key === 'Escape' && !pop.hidden) { showPop(false); who.focus(); e.stopImmediatePropagation() }
}, true);

if (TEAM) { // 로그인했는지는 백엔드만 앎. 이 브라우저에 남은 시안용 로그인은 보지 않음
  if (BANK.step === 'signup') { draft = read(DRAFT, null)?.draft ?? { terms: {}, interests: [], nick: '', style: null, image: null }; open('terms') } else if (BANK.step === 'login') open('land'); else { if (!user.signedIn || user.nick !== BANK.nick) setUser({ ...user, nick: BANK.nick || '투자자', signedIn: true, welcomed: true }); drawWho() }
} else if (user.signedIn) drawWho(); else open('land');
