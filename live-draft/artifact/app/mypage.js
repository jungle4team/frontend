// 마이페이지와 설정. 블록 대신 화면 전체에 그림.
// 연결과 저장은 사람이 직접 해야 해서 화면 전체에 data-agent="off-limits"를 붙임
import { S, $, cv, esc, md, kst, go, won, REAL, BANK } from './core.js';
import { setup } from './bank.js';
import { LOCAL, LINK, TEAM, useFeed } from './real.js';
import * as team from './team.js';
import { morph } from './layout.js';
import { user, setUser, linkKis, GOOGLE } from './user.js';

/* KIS API를 연결해야 쓸 수 있는 탭. 연결 전에 누르면 main.js가 화면을 넘기지 않고 노치로 알림 */
export const LOCKED = { account: '내 계좌', my: '내 탭' };
const viewOf = () => S.tab === 'mypage' || S.tab === 'settings' ? S.tab : '';
let el = null, code = '', msg = '', shown = ''; // code: 텔레그램 연결 코드
const row = (name, body, tag = 'div') => `<${tag} class="me-row"><span>${name}</span>${body}</${tag}>`;
const head = (name, on) => `<h3>${name} <em class="me-badge${on ? ' on' : ''}">${on ? '연결됨' : '연결 안 됨'}</em></h3>`;
const fixed = v => `<input readonly tabindex="-1" value="${v}">`; // 시안: 진짜 키를 적지 못하게 예시 값만 보여 줌

/* 색상 모드의 작은 그림: 우리 화면(노치, 목록, 차트, 주문 칸)을 줄여 그림. 색은 그 모드의 것을 그대로 씀 */
const art = m => `<svg class="${m}" viewBox="0 0 96 62" aria-hidden="true"><rect width="96" height="62" fill="var(--ground)"/><path d="M36 0h24v3.500a3 3 0 0 1-3 3H39a3 3 0 0 1-3-3z" fill="var(--nt)"/><g fill="var(--panel)"><rect x="5" y="11" width="17" height="46" rx="3"/><rect x="25" y="11" width="44" height="29" rx="3"/><rect x="25" y="43" width="44" height="14" rx="3"/><rect x="72" y="11" width="19" height="46" rx="3"/></g><path d="M30 34l8-7 7 4 9-11 10 4" fill="none" stroke="var(--sub)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><g fill="var(--sel)"><rect x="8" y="16" width="11" height="2.500" rx="1.200"/><rect x="8" y="22" width="11" height="2.500" rx="1.200"/><rect x="8" y="28" width="11" height="2.500" rx="1.200"/><rect x="75" y="16" width="13" height="2.500" rx="1.200"/><rect x="75" y="22" width="13" height="2.500" rx="1.200"/></g><rect x="75" y="48" width="13" height="5.500" rx="1.800" fill="var(--up)"/></svg>`;
const MODES = [['light', '라이트', art('light')], ['dark', '다크', art('dark')], ['system', '시스템 설정', art('light') + art('dark')]];

const VIEW = {
  mypage() {
    const { kis, tg } = user;
    return `<h1>마이페이지</h1>
<section class="pn" aria-label="내 정보">
${row('이름', TEAM ? `<p>${esc(BANK.nick || '투자자')}</p>` : `<input data-m="nick" maxlength="12" autocomplete="off" value="${esc(user.nick ?? '')}">`, 'label')}
${TEAM ? '' : row('로그인한 Google 계정', `<p>${esc(user.google ?? GOOGLE)}</p>`)}
${TEAM ? '' : row('알림 받을 이메일', `<input data-m="mail" type="email" autocomplete="off" value="${esc(user.mail ?? user.google ?? GOOGLE)}">`, 'label')}
<p class="me-note" role="status">${msg}</p>
</section>
<section class="pn" aria-label="KIS API 연결">${head('KIS API 연결', REAL ? BANK.ready : kis)}
${LOCAL && !REAL ? `<p class="sub">지금은 예시로 보고 있어요.${LINK.why ? ` ${esc(LINK.why)}` : ''}</p><button class="me-main" data-m="real">실제 시세와 내 계좌 쓰기</button>` : ''}
${TEAM ? teamCard() : REAL && !BANK.ready ? `<p class="sub">실제 시세는 받고 있어요. 계좌번호를 넣으면 내 잔고와 주문까지 쓸 수 있어요.</p>
${row('계좌번호', `<input id="me-acct" inputmode="numeric" autocomplete="off" maxlength="13" placeholder="12345678-01">`, 'label')}
<p class="me-note" role="status">${acct ? esc(acct) : '이 컴퓨터의 .env 파일에만 저장하고, 한국투자증권 말고는 어디에도 보내지 않아요.'}</p>
<button class="me-main" data-m="acct"${busy ? ' disabled' : ''}>${busy ? '확인하는 중…' : '계좌 연결하기'}</button>` : REAL ? `<p>계좌 ${BANK.account}에 연결했어요.</p><p class="sub">${BANK.order ? `한 건에 ${won(BANK.max)}원, 하루에 ${won(BANK.dayMax)}원까지 살 수 있어요. 한도는 이 컴퓨터의 .env 파일에서 바꿔요.` : esc(BANK.why)}</p>` : kis ? `<p>계좌 ${esc(kis.account)}, ${esc(kis.at)}에 연결했어요.</p><p class="sub">오늘 시세, 주문, 내 계좌, 내 탭을 쓸 수 있어요.</p><button class="me-sub" data-m="unlink">연결 끊기</button>`
      : `<p class="sub">연결하기 전에는 지난 거래일 시세만 보여요. 연결하면 오늘 시세, 주문, 내 계좌, 내 탭을 쓸 수 있어요.</p>
${row('앱키', fixed('PSxxxxxxxxxxxxxxxx'), 'label')}
${row('앱시크릿', fixed('••••••••••••••••'), 'label')}
${row('계좌번호', fixed('00000000-01'), 'label')}
<p class="me-note">시안이라 실제 키는 받지 않아요. 예시 값이 채워져 있어요.</p>
<button class="me-main" data-m="link">연결하기</button>`}
</section>
${TEAM ? '' : `<section class="pn" aria-label="텔레그램 연결">${head('텔레그램 연결', tg)}
${tg ? `<p class="sub">${esc(tg.at)}에 연결했어요. 체결과 알림을 텔레그램으로도 받아요.</p><button class="me-sub" data-m="tgoff">연결 끊기</button>`
      : code ? `<p class="sub">텔레그램 봇에게 이 코드를 보내 주세요.</p><p class="me-code">${code}</p><button class="me-main" data-m="tgdone">보냈어요</button><p class="me-note">시안이라 텔레그램에는 연결하지 않아요.</p>`
        : '<p class="sub">체결과 알림을 텔레그램으로도 받아요.</p><button class="me-main" data-m="tgcode">연결 코드 받기</button>'}
</section>`}`;
  },
  settings: () => `<h1>설정</h1><section class="pn"><h3 id="me-mode">색상 모드</h3><div class="me-modes" role="radiogroup" aria-labelledby="me-mode">${MODES.map(([v, name, pic]) => `<label><input type="radio" name="mode" data-m="mode" value="${v}"${S.mode === v ? ' checked' : ''}><span class="me-art">${pic}</span><span>${name}</span></label>`).join('')}</div></section>`,
};

let acct = '', busy = false; // 계좌번호를 넣은 결과와 확인 중인지
/* 팀 백엔드의 다음 할 일: 로그인, 가입, 계좌 연결 */
const teamCard = () => {
  const note = (t = '') => `<p class="me-note" role="status">${esc(acct || t)}</p>`, go2 = (m, t) => `<button class="me-main" data-m="${m}"${busy ? ' disabled' : ''}>${busy ? '확인하는 중…' : t}</button>`;
  if (BANK.step === 'link') return `<p class="sub">본인 한국투자증권 실전계좌를 연결해요.</p>${FIELDS.map(([k, t, secret]) => row(t, `<input data-acc="${k}" ${secret ? 'type="password"' : ''} autocomplete="off" maxlength="200">`, 'label')).join('')}${note('백엔드에만 보내고, 백엔드가 암호화해서 저장해요. 이 브라우저에는 남기지 않아요.')}${go2('tlink', '계좌 연결하기')}`;
  return BANK.ready ? `<p>팀 백엔드로 내 계좌를 연결했어요.</p><p class="sub">${BANK.order ? '주문 한도와 종목은 백엔드의 오늘 권한을 따라요.' : esc(BANK.why)}</p>` : `<p class="sub">${esc(BANK.why)}</p>`;
};
const FIELDS = [['appKey', '앱키'], ['appSecret', '앱시크릿', true], ['account', '계좌번호 (12345678-01)'], ['htsId', 'HTS 아이디']];
async function teamLink() {
  if (busy) return; const v = Object.fromEntries(FIELDS.map(([k]) => [k, $(`[data-acc=${k}]`, el).value.trim()])), m = /^(\d{8})-?(\d{2})$/.exec(v.account); if (Object.values(v).some(x => !x) || !m) { acct = '네 칸을 모두 적어 주세요. 계좌번호는 10자리예요.'; return draw() }
  busy = true; acct = ''; draw(); const r = await team.link({ appKey: v.appKey, appSecret: v.appSecret, accountNumber: m[1], productCode: m[2], htsId: v.htsId }); busy = false; if (r.ok) return location.reload(); acct = r.why; draw();
}
const draw = () => morph(el, VIEW[viewOf()]());
/* 계좌번호를 넣고 누르면 서버가 잔고를 받아 보고 저장함. 저장되면 서버가 다시 켜지므로 준비될 때까지 기다렸다가 새로 엶 */
async function linkAccount() {
  if (busy) return; busy = true; acct = ''; const v = $('#me-acct').value; draw();
  const r = await setup(v); if (!r.ok) { busy = false; acct = r.why; return draw() }
  acct = '확인했어요. 잔고를 불러오고 있어요.'; draw();
  for (let i = 0; i < 20; i++) { await new Promise(k => setTimeout(k, 700)); const s = await fetch('/local/account/status').then(x => x.json()).catch(() => null); if (s?.ready) return location.reload() }
  busy = false; acct = '저장했어요. 새로고침(F5)하면 잔고가 보여요.'; draw();
}
function build() {
  el = document.createElement('div'); el.className = 'me-page'; el.hidden = true; el.dataset.agent = 'off-limits'; cv.append(el);
  el.addEventListener('click', e => {
    const m = e.target.closest('button[data-m]')?.dataset.m; if (!m) return;
    if (m === 'acct') return void linkAccount(); if (m === 'tlink') return void teamLink();
    if (m === 'real') return useFeed('real');
    if (m === 'link' || m === 'unlink') linkKis(m === 'link');
    else if (m === 'tgcode') code = String(Math.floor(1e5 + Math.random() * 9e5)).replace(/(\d{3})/, '$1 ');
    else if (m === 'tgdone') { code = ''; setUser({ ...user, tg: { at: md(kst()) } }) }
    else if (m === 'tgoff') setUser({ ...user, tg: null });
    draw();
  });
  el.addEventListener('change', e => {
    const m = e.target.dataset.m, v = e.target.value.trim(); if (!m) return; if (m === 'mode') return go.theme(v);
    if (m === 'nick') { if (v) { setUser({ ...user, nick: v }); msg = '이름을 바꿨어요.' } else { e.target.value = user.nick; msg = '이름은 비워 둘 수 없어요.' } }
    else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setUser({ ...user, mail: v }); msg = '알림 받을 이메일을 바꿨어요.' }
    else msg = '이메일 주소를 확인해 주세요. 바꾸지 않았어요.';
    draw();
  });
}
/* 탭이 바뀔 때마다 부름 */
export function syncPages() {
  const v = viewOf(); if (!el) { if (!v) return; build() }
  if (shown !== S.tab) { shown = S.tab; msg = ''; code = ''; el.scrollTop = 0 }
  el.hidden = !v; el.dataset.view = v; if (v) draw();
}
