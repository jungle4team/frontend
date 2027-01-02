// 로그인과 가입. 팀의 온보딩 플로우를 따름: 랜딩 → 백엔드의 Google 로그인 → 가입한 사람은 메인, 처음인 사람은 약관 → 프로필 → 계좌 연결.
// 누가 로그인했는지와 가입 정보는 백엔드에만 있음. 가입과 로그아웃은 data-agent="off-limits"라 사람이 직접 눌러야 함
import { BANK } from './real.js';
import * as team from './team.js';
import { preview, play, pause, start, finish } from './preview.js';

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $ = (s, n = document) => n.querySelector(s);
const DRAFT = 'draft4-signup'; // 가입을 하다가 나가면 그 단계부터 이어 감 (명세서의 '처음 설정 안내')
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
  ['음성 에이전트', '말로 화면을 바꾸고, 종목을 찾고, 이어서 질문해요.'],
  ['내 탭', '보고 싶은 블록만 골라 내 화면을 만들어요.'],
  ['주식 거래', '차트와 호가를 보면서 주문해요. 제출은 항상 직접 눌러요.'],
];
const face = (u, cls = '') => `<span class="g-face ${cls}">${u.image ? `<img src="${esc(u.image)}" alt="">` : esc([...(u.nick || '')][0] ?? '?')}</span>`;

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
  outside().forEach(n => n.inert = true);
  gate.setAttribute('aria-label', step === 'land' ? '로그인' : '가입');
  gate.innerHTML = step === 'land' ? land() : step === 'terms' ? terms() : profile();
  gate.scrollTop = 0;
  finish(); if (step === 'land') { start(gate); $('.g-google', gate).focus({ preventScroll: true, focusVisible: false }) }
  else { const f = $(step === 'terms' ? 'input' : '[name=nick]', gate); f.focus({ preventScroll: true, focusVisible: false }); if (step === 'profile') f.setSelectionRange(f.value.length, f.value.length) } // 이어서 적을 때 커서는 끝에
  if (step !== 'land') { check(); keep() }
}
const land = () => `<div class="g-land">
  <header class="g-logo">Jay<span class="sub">Just Say</span></header>
  <div class="g-hero">
    <div>
      <h1>말로 다루고, 차트로 확인하고,<br>내가 직접 주문합니다</h1>
      <p class="g-lead">차트와 호가, 계좌를 오가던 일을 한곳에서. 화면은 내 방식대로 만들고 말로 다룹니다.</p>
      <button class="g-google" data-g="auth"><i aria-hidden="true">G</i>Google로 시작하기</button>
      <p class="g-small" data-note role="status">처음이어도 같은 단추로 가입해요.</p>
    </div>
    ${preview()}
  </div>
  <ul class="g-feats">${FEATURES.map(([a, b]) => `<li><h3>${a}</h3><p>${b}</p></li>`).join('')}</ul>
</div>`;
const stepHead = (n, back) => `<div class="g-head"><button type="button" data-g="${back}">이전</button><span class="sub">가입 ${n} / 2</span></div>`;
function terms() {
  const t = draft.terms, line = ([k, need, name, more]) => `<li>
    <label><input type="checkbox" name="${k}"${t[k] ? ' checked' : ''}${need ? ' data-need' : ''}><span><em>${need ? '필수' : '선택'}</em>${name}</span></label>
    <button type="button" data-g="more" data-v="${k}" aria-expanded="false" aria-controls="g-${k}">보기</button>
    ${need ? '' : `<p class="g-why">${more}</p>`}
    <p class="g-more" id="g-${k}" hidden>${need ? `${more}<br>` : ''}요약이에요. 전문은 정해지면 넣어요.</p>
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
  return void join(e.target); }
/* 팀 백엔드에 가입함. 고른 약관과 프로필을 그대로 보냄 */
async function join(form) {
  const b = $('.g-main', form); b.disabled = true; b.textContent = '가입하는 중…'; const r = await team.signup({ terms: draft.terms, nick: draft.nick.trim(), style: draft.style, interests: draft.interests });
  if (r.ok) { draft = null; try { localStorage.removeItem(DRAFT) } catch { } history.replaceState(null, '', '#mypage'); return location.reload() } // 다음은 계좌 연결
  b.disabled = false; b.textContent = '가입 완료'; let p = $('.g-err', form); if (!p) { p = document.createElement('p'); p.className = 'g-err sub'; p.setAttribute('role', 'alert'); b.before(p) } p.textContent = r.why;
}
function onGate(e) {
  e.stopPropagation(); // 뒤의 앱이 이 누르기를 받지 않게
  const b = e.target.closest('[data-g]'); if (!b) return; const g = b.dataset.g;
  if (g === 'auth') team.login(); // 팀 백엔드는 백엔드의 Google 로그인으로 감
  else if (g === 'land' || g === 'terms') open(g);
  else if (g === 'scene') play(+b.dataset.v);
  else if (g === 'halt') pause(b);
  else if (g === 'more') { const p = $(`#g-${b.dataset.v}`, gate); p.hidden = !p.hidden; b.setAttribute('aria-expanded', !p.hidden); b.textContent = p.hidden ? '보기' : '접기' }
  else if (g === 'nophoto') { draft.image = null; b.hidden = true; $('[name=photo]', gate).value = ''; $('.g-face', gate).textContent = [...(draft.nick ?? '').trim()][0] ?? '?'; keep() }
}

/* ───────── 위 줄의 내 프로필 ───────── */
const who = document.getElementById('who'), pop = document.createElement('div');
pop.className = 'g-pop'; pop.dataset.agent = 'off-limits'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '내 프로필');
document.body.append(pop);
const me = { nick: BANK.nick || '투자자', style: BANK.style, interests: BANK.interests };
function drawWho() {
  who.hidden = false; who.innerHTML = face(me); who.title = `${me.nick}님`;
  pop.innerHTML = `<div class="g-me">${face(me, 'mid')}<div><b>${esc(me.nick)}</b>${me.style ? `<small class="sub">${esc(me.style)} 선호</small>` : ''}</div></div>`
    + (me.interests?.length ? `<p class="g-like"><span class="sub">관심 분야</span>${me.interests.map(esc).join(', ')}</p>` : '')
    + '<div class="g-menu"><button data-g="mypage">마이페이지</button><button data-g="settings">설정</button></div>'
    + '<button data-g="logout">로그아웃</button>';
}
const showPop = on => { if (on) pop.style.top = `${who.getBoundingClientRect().bottom + 6}px`; pop.hidden = !on; who.setAttribute('aria-expanded', on) }; // 좁은 창은 위 줄이 여러 줄이라 버튼 아래에 맞춤
who.addEventListener('click', () => showPop(pop.hidden));
pop.addEventListener('click', e => {
  e.stopPropagation(); const g = e.target.closest('[data-g]')?.dataset.g; if (!g) return;
  if (g === 'logout') team.logout().then(() => location.reload());
  else { showPop(false); location.hash = g }
});
addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !who.contains(e.target)) showPop(false) }, true);
/* 로그인 화면이 떠 있는 동안에는 앱의 단축키가 듣지 않게. 글자를 적는 것과 탭 이동, 엔터는 그대로 됨 */
addEventListener('keydown', e => {
  if (gate) e.stopImmediatePropagation();
  else if (e.key === 'Escape' && !pop.hidden) { showPop(false); who.focus(); e.stopImmediatePropagation() }
}, true);

/* 백엔드가 꺼져 있으면 main.js가 다시 시도할 수 있게 알려 줌 */
if (BANK.step === 'signup') { draft = read(DRAFT, null)?.draft ?? { terms: {}, interests: [], nick: '', style: null, image: null }; open('terms') }
else if (BANK.step === 'login') open('land');
else if (BANK.userId) drawWho();
