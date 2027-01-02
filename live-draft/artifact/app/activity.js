// 팀 프론트의 행동 집계 모듈을 사용한다. 이전 맞춤 탭 기록은 서버 대상에 넣지 않는다.
import { activity } from './collector.js';
import { observeBlocks } from './observe.js';
import { BANK, S, NAME, esc, go } from './core.js';
import { accountDialog } from './account-dialog.js';
import { known, sym } from '../src/market/index.js';

const zones = { sum: 'acSum', hold: 'acHold', ord: 'acOrd' };
const titles = { ...NAME, brNews: '뉴스·공시', idx: '지수', rank: '종목 순위', mine: '내 종목', recent: '최근 본 종목', sector: '뜨는 섹터', movers: '많이 움직인 종목' };
const sectors = new Map();
const account = BANK.userId;
export function startActivity(rows, currentTab, backend) {
  if (!account || BANK.step === 'signup') return;
  for (const { sector } of rows) if (sector?.code && sector.name) sectors.set(sector.name, sector.code);
  const stop = observeBlocks(() => BANK.userId === account, target => {
    if (S.edit || go.byAI || target.closest('[inert],[hidden],.out')) return;
    const root = target.closest('.block,.pn,[data-block]');
    if (!root) return;
    const d = root.dataset;
    let key = d.b || d.block || zones[d.p] || d.hm || (root.matches('.hm-rank') ? 'rank' : '');
    if (!key) return;
    if (S.tab === 'my' && d.b) {
      const tab = currentTab();
      key = ['my', key, tab, d.i].filter(Boolean).join('.');
    }
    return { root, key };
  }, backend);
  addEventListener('pagehide', stop, { once: true });
  addEventListener('pageshow', event => { if (event.persisted) location.reload() });
}
export function stockOpened(code) {
  if (go.byAI || document.hidden || !known(code)) return;
  const name = sym(code).sector;
  activity.view({ type: 'stock_view', symbol: code }, sectors.has(name) ? name : undefined);
}
export function sectorOpened(name) {
  const sectorId = sectors.get(name);
  if (sectorId) activity.view({ type: 'sector_view', sectorId });
}
export function screenOpened(screen, symbol, contentId) {
  if (!document.hidden && !go.byAI && known(symbol)) activity.view({ type: 'screen_view', symbol, screen, contentId });
}
export function articleOpened(item) {
  const codes = [...new Set(item.symbols)];
  // 문서 하나를 여러 종목의 투자 판단에 임의로 연결하지 않는다.
  if (codes.length === 1) screenOpened(item.kind === '공시' ? 'file' : 'news', codes[0], item.id);
}
const rank = (map, title = id => id) => Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5)
  .map(([code, n]) => esc(title(code)) + ' ' + n + '회').join(' · ') || '아직 없어요';
export function activityPanel(inDialog = false) {
  if (!account) return '';
  const { local, summary } = activity.snapshot();
  const { blocks, symbols, sectorOpens, sectors: viewed, screens } = summary;
  const list = Object.entries(blocks).map(([key, r]) => {
    const [type, kind, ...id] = key.split('.');
    const title = type === 'my' ? '내 탭 · ' + (titles[kind] || kind) + ' ' + id.join('.') : titles[key] || key;
    return `<tr><th>${esc(title)}</th><td>${r.click}</td><td>${r.hover}</td><td>${r.wheel}</td><td>${r.buySelect}</td><td>${r.sellSelect}</td><td>${r.buyReview}</td><td>${r.sellReview}</td></tr>`;
  }).join('');
  const byId = new Map([...sectors].map(([name, id]) => [id, name]));
  return `<section class="pn" aria-label="사용 횟수" id="${inDialog ? 'usage-detail' : 'usage-panel'}"><h3>블록별 사용 횟수</h3>
  <p class="sub">이 창에서만 집계해요. 서버에 전송하지 않고, 끄거나 새로고침하면 지워져요.</p>
  <div class="me-btns"><button class="me-sub" data-m="usage" aria-pressed="${local}">${local ? '집계 끄기' : '사용 횟수 집계 켜기'}</button>${local ? '<button class="me-sub" data-m="usageClear">횟수 지우기</button>' : ''}</div>
  ${local ? `<p>자주 본 종목 · ${rank(symbols, code => sym(code).name)}</p>
  <p>조회 종목의 업종 · ${rank(viewed)}</p><p>직접 연 업종 · ${rank(sectorOpens, id => byId.get(id) || id)}</p>
  <p>직접 연 화면 · ${rank(screens, id => ({ chart: '차트', book: '호가', news: '뉴스', file: '공시' })[id] || id)}</p>
  <div class="activity-overflow"><table><thead><tr><th>블록</th><th>클릭</th><th>진입</th><th>휠</th><th>매수 선택</th><th>매도 선택</th><th>매수 검토</th><th>매도 검토</th></tr></thead><tbody>${list}</tbody></table></div>
  <p class="sub">진입은 마우스가 블록 안으로 들어온 횟수예요. 매수·매도는 버튼 사용만 세고 주문 접수와 체결은 포함하지 않아요.</p>` : ''}</section>`;
}

export function showActivity() {
  if (!account || document.querySelector('#usage-detail')) return;
  const dialog = accountDialog('행동 로그');
  const body = dialog.querySelector('section');
  let error = '';
  const draw = () => {
    if (!dialog.open) return;
    const { report, canReport } = activity.snapshot();
    const result = report
      ? `<h3>${esc(report.title)}</h3><p>${esc(report.description)}</p><ul>${report.evidence.map(row => `<li>${esc(row)}</li>`).join('')}</ul><small>${esc(report.asOf)} 기준</small>`
      : `<p role="status">${esc(error || (canReport ? '아직 도착한 분석이 없어요.' : '투자 성향 분석은 아직 연결되지 않았어요.'))}</p>`;
    body.innerHTML = result + activityPanel(true);
  };
  body.addEventListener('click', e => {
    if (e.isTrusted && activityButton(e.target.closest('button[data-m]')?.dataset.m)) draw();
  });
  draw();
  if (activity.snapshot().canReport) void activity.refreshReport().catch(e => { error = e.message }).finally(draw);
}
export function activityButton(name) {
  if (name === 'usage') activity.setLocal(!activity.snapshot().local);
  else if (name === 'usageClear') activity.clearLocal();
  else return false;
  return true;
}
