// 마이페이지와 설정. 블록 대신 화면 전체에 그림.
// 연결과 저장은 사람이 직접 해야 해서 화면 전체에 data-agent="off-limits"를 붙임
import { S, $, cv, esc, go, BANK } from './core.js';
import * as team from './team.js';
import { morph } from './layout.js';
import { logOn, logCount, setLog, clearLog } from './log.js';
import { activityPanel, activityButton } from './activity.js';

/* 계좌를 연결해야 쓸 수 있는 탭. 연결 전에 누르면 main.js가 화면을 넘기지 않고 노치로 알림 */
export const LOCKED = { account: '내 계좌', my: '내 탭' };
const viewOf = () => S.tab === 'mypage' || S.tab === 'settings' ? S.tab : '';
let el = null, shown = '', said = '', busy = false, sure = false; // said: 계좌를 연결한 결과
const row = (name, body, tag = 'div') => `<${tag} class="me-row"><span>${name}</span>${body}</${tag}>`;
const head = (name, on) => `<h3>${name} <em class="me-badge${on ? ' on' : ''}">${on ? '연결됨' : '연결 안 됨'}</em></h3>`;

/* 색상 모드의 작은 그림: 우리 화면(노치, 목록, 차트, 주문 칸)을 줄여 그림. 색은 그 모드의 것을 그대로 씀 */
const art = m => `<svg class="${m}" viewBox="0 0 96 62" aria-hidden="true"><rect width="96" height="62" fill="var(--ground)"/><path d="M36 0h24v3.500a3 3 0 0 1-3 3H39a3 3 0 0 1-3-3z" fill="var(--nt)"/><g fill="var(--panel)"><rect x="5" y="11" width="17" height="46" rx="3"/><rect x="25" y="11" width="44" height="29" rx="3"/><rect x="25" y="43" width="44" height="14" rx="3"/><rect x="72" y="11" width="19" height="46" rx="3"/></g><path d="M30 34l8-7 7 4 9-11 10 4" fill="none" stroke="var(--sub)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><g fill="var(--sel)"><rect x="8" y="16" width="11" height="2.500" rx="1.200"/><rect x="8" y="22" width="11" height="2.500" rx="1.200"/><rect x="8" y="28" width="11" height="2.500" rx="1.200"/><rect x="75" y="16" width="13" height="2.500" rx="1.200"/><rect x="75" y="22" width="13" height="2.500" rx="1.200"/></g><rect x="75" y="48" width="13" height="5.500" rx="1.800" fill="var(--up)"/></svg>`;
const MODES = [['light', '라이트', art('light')], ['dark', '다크', art('dark')], ['system', '시스템 설정', art('light') + art('dark')]];

const VIEW = {
  mypage: () => `<h1>마이페이지</h1>
<section class="pn" aria-label="내 정보">
${BANK.userId ? row('이름', `<p>${esc(BANK.nick || '투자자')}</p>`) : '<p class="sub">로그인하지 않았어요.</p><button class="me-main" data-m="login">Google로 로그인하기</button>'}
</section>
<section class="pn" aria-label="KIS API 연결">${head('KIS API 연결', BANK.ready)}
${card()}
</section>`,
  settings: () => `<h1>설정</h1><section class="pn"><h3 id="me-mode">색상 모드</h3><div class="me-modes" role="radiogroup" aria-labelledby="me-mode">${MODES.map(([v, name, pic]) => `<label><input type="radio" name="mode" data-m="mode" value="${v}"${S.mode === v ? ' checked' : ''}><span class="me-art">${pic}</span><span>${name}</span></label>`).join('')}</div></section>
<section class="pn" aria-label="행동 기록"><h3>행동 기록 <em class="me-badge${logOn() ? ' on' : ''}">${logOn() ? '켜짐' : '꺼짐'}</em></h3>
<p>자주 쓰는 화면과 블록을 기록해서 맞춤 탭을 만들 때 써요.</p><p class="sub">이 브라우저에만 90일 동안 남겨요. 적은 글, 가격, 수량은 기록하지 않아요. 지금 ${logCount()}개가 있어요.</p>
<div class="me-btns"><button class="me-sub" data-m="log">${logOn() ? '기록 끄기' : '기록 켜기'}</button><button class="me-sub" data-m="logClear">${sure ? '한 번 더 누르면 지워요' : '기록 지우기'}</button></div></section>${activityPanel()}`,
};

const FIELDS = [['appKey', '앱키'], ['appSecret', '앱시크릿', true], ['account', '계좌번호 (12345678-01)'], ['htsId', 'HTS 아이디']];
/* 계좌 연결. 이미 연결했으면 주문할 수 있는지를 알려 줌 */
function card() {
  if (BANK.step !== 'link') return BANK.ready ? `<p>내 계좌를 연결했어요.</p><p class="sub">${BANK.order ? '주문 한도와 종목은 백엔드의 오늘 권한을 따라요.' : esc(BANK.why)}</p>` : `<p class="sub">${esc(BANK.why)}</p>`;
  return `<p class="sub">본인 한국투자증권 실전계좌를 연결해요.</p>${FIELDS.map(([k, t, secret]) => row(t, `<input data-acc="${k}" ${secret ? 'type="password"' : ''} autocomplete="off" maxlength="200">`, 'label')).join('')}<p class="me-note" role="status">${esc(said || '백엔드에만 보내고, 백엔드가 암호화해서 저장해요. 이 브라우저에는 남기지 않아요.')}</p><button class="me-main" data-m="link"${busy ? ' disabled' : ''}>${busy ? '확인하는 중…' : '계좌 연결하기'}</button>`;
}
async function link() {
  if (busy) return; const v = Object.fromEntries(FIELDS.map(([k]) => [k, $(`[data-acc=${k}]`, el).value.trim()])), m = /^(\d{8})-?(\d{2})$/.exec(v.account); if (Object.values(v).some(x => !x) || !m) { said = '네 칸을 모두 적어 주세요. 계좌번호는 10자리예요.'; return draw() }
  busy = true; said = ''; draw(); const r = await team.link({ appKey: v.appKey, appSecret: v.appSecret, accountNumber: m[1], productCode: m[2], htsId: v.htsId }); busy = false; if (r.ok) return location.reload(); said = r.why; draw();
}
const draw = () => morph(el, VIEW[viewOf()]());
function build() {
  el = document.createElement('div'); el.className = 'me-page'; el.hidden = true; el.dataset.agent = 'off-limits'; cv.append(el);
  el.addEventListener('click', e => { const m = e.target.closest('button[data-m]')?.dataset.m; if (e.isTrusted && activityButton(m)) { draw(); return } if (m === 'link') void link(); else if (m === 'login') team.login(); else if (m === 'log') { setLog(!logOn()); draw() } else if (m === 'logClear') { if (sure) clearLog(); sure = !sure; draw() } });
  el.addEventListener('change', e => { if (e.target.dataset.m === 'mode') go.theme(e.target.value) });
}
/* 탭이 바뀔 때마다 부름 */
export function syncPages() {
  const v = viewOf(); if (!el) { if (!v) return; build() }
  if (shown !== S.tab) { shown = S.tab; said = ''; sure = false; el.scrollTop = 0 }
  el.hidden = !v; el.dataset.view = v; if (v) draw();
}
