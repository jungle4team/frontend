// 내 탭에 놓는 다른 화면의 칸: 브리핑, 내 계좌, 계좌 분석. 내용과 누르기는 그 화면의 것을 그대로 쓰고, 여기서는 블록으로 잇기만 함
import { S, cv, go, TEAM } from './core.js';
import { VIEW } from './blocks.js';
import * as account from './account.js';
import * as briefing from './briefing.js';
import * as analysis from './analysis.js';

Object.assign(VIEW, account.BLOCK, briefing.BLOCK, analysis.BLOCK);
const soon = () => '<section class="pn"><p class="none">아직 준비 중이에요</p></section>'; // 팀 백엔드에 자료가 없는 블록. 지어낸 자료를 보이지 않음
if (TEAM) for (const k of [...Object.keys(analysis.BLOCK), ...Object.keys(briefing.BLOCK), 'acRsv']) VIEW[k] = soon;
export const GROUPS = [['내 계좌', Object.keys(account.BLOCK).filter(k => !TEAM || k !== 'acRsv')], ...(TEAM ? [] : [['계좌 분석', Object.keys(analysis.BLOCK)], ['브리핑', Object.keys(briefing.BLOCK)]])];
const OWN = GROUPS.flatMap(g => g[1]);

/* 블록 안의 누르기와 적기는 그 화면이 받던 대로 넘김. 내 계좌의 것은 main.js가 화면 전체에서 받음. 배치를 바꾸는 중에는 받지 않음 */
for (const type of ['click', 'change', 'input']) cv.addEventListener(type, e => {
  const b = !S.edit && e.target.closest?.('.block'); if (!b) return; const k = b.dataset.b;
  if (k.startsWith('br')) briefing.blockEvents[type](e); else if (k.startsWith('an') && type === 'click') analysis.blockClick(e);
});

const mine = () => S.tab === 'my' && S.linked;
/* 내 계좌와 계좌 분석의 블록은 지난 종가와 예시 기록이 있어야 해서, 처음 보일 때 한 번 받아 둠 */
let loaded = false;
export function syncMine() {
  if (!S.linked) loaded = false;
  if (loaded || !mine() || !S.my.some(i => /^(ac|an)/.test(i[0]))) return;
  loaded = true; account.ready().then(() => go.refresh(OWN));
}
setInterval(() => { if (mine() && !document.hidden && !S.edit) go.refresh(OWN) }, 5000);
