// 모든 파일이 같이 쓰는 도우미와 상태
import { SampleFeed, paper, sym, known, isUS, pctOf, WATCH_KR, WATCH_US } from '../src/market/index.js';
import { linked } from './user.js';
import { REAL, BANK, LOCAL, TEAM, FILL } from './real.js';
export { REAL, BANK, TEAM, FILL };
/* 백엔드에도 없고 채우지도 않아서 '준비 중'으로 보일 때 */
export const BARE = TEAM && !FILL;

export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const root = document.documentElement, cv = $('#cv');
export const lim = (v, a, b) => Math.max(a, Math.min(b, v));
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const won = n => Math.round(n).toLocaleString('ko-KR');
export const mark = v => v > 0 ? '+' : v < 0 ? '−' : '';
export const pct = (v, d = 2) => mark(+v.toFixed(d)) + Math.abs(v).toFixed(d) + '%';
export const cls = v => v > 0 ? 'up' : v < 0 ? 'dn' : '';
export const signed = v => mark(v) + won(Math.abs(v));
export const uk = v => { const a = Math.abs(v); return mark(v) + (a >= 1e4 ? (a / 1e4).toFixed(2) + '조' : a >= 100 || a < .05 ? won(a) + '억' : a.toFixed(1) + '억') }; // 억 원 단위 금액
export const big = v => v >= 1e12 ? (v / 1e12).toFixed(2) + '조' : v >= 1e8 ? won(v / 1e8) + '억' : won(v);
export const shares = v => v >= 1e8 ? (v / 1e8).toFixed(2) + '억' : v >= 1e4 ? won(v / 1e4) + '만' : won(v);
// 가격 글자: 국내는 원, 미국은 달러
const usd = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// 미국 종목을 원으로 바꿔 볼 수 있음 (S.won). 주문은 언제나 그 나라 돈으로 하므로 own이 붙은 것을 씀
export const inWon = code => S.won && isUS(code);
export const ownFp = (code, v) => !v ? '–' : isUS(code) ? usd(v) : won(v); // 가격이 0이면 아직 받지 못한 것
export const ownMoney = (code, v) => isUS(code) ? (v < 0 ? '−' : '') + usd(Math.abs(v)) : won(v) + '원';
export const fp = (code, v) => v && inWon(code) ? won(v * fx()) : ownFp(code, v);
export const money = (code, v) => inWon(code) ? won(v * fx()) + '원' : ownMoney(code, v);
export const moneyS = (code, v) => mark(v) + money(code, Math.abs(v));
// 앞말의 받침에 맞춰 조사를 붙임. 숫자와 로마자는 읽는 소리로 보고, 달러와 퍼센트는 받침이 없음
const PAIR = { 은: '는', 이: '가', 을: '를', 과: '와', 으로: '로', 이에요: '예요', 이라: '라', 이나: '나' }, SAY = { 0: 1, 1: 8, 3: 1, 6: 1, 7: 8, 8: 8, L: 8, R: 8, M: 1, N: 1 };
export const josa = (w, j) => { const s = String(w), c = s.replace(/[)\]"']+$/, '').slice(-1).toUpperCase(), k = c.charCodeAt(0), t = s[0] === '$' || s === 'NAVER' ? 0 : k >= 0xac00 && k <= 0xd7a3 ? (k - 0xac00) % 28 : SAY[c] ?? 0; return s + (t && !(j === '으로' && t === 8) ? j : PAIR[j]) };
const two = n => String(n).padStart(2, '0');
export const DAY = 864e5, dayOf = t => t - t % DAY;
export const md = t => { const d = new Date(t); return d.getUTCMonth() + 1 + '월 ' + d.getUTCDate() + '일' };
export const ms = t => { const d = new Date(t); return d.getUTCMonth() + 1 + '.' + two(d.getUTCDate()) };
export const span = (a, b) => { const x = new Date(a), y = new Date(b); return md(a) + (dayOf(a) === dayOf(b) ? '' : ' ~ ' + (x.getUTCMonth() === y.getUTCMonth() ? y.getUTCDate() + '일' : md(b))) };
export const kst = () => new Date(Date.now() + 9 * 36e5);
export const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d } catch { return d } };
export const hold = { on: false }; // 로그인 화면의 미리 보기로 쓰는 동안에는 저장하지 않음
export const save = (k, v) => { if (hold.on) return; try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* 저장하지 못해도 화면에서는 계속 쓸 수 있음 */ } };

export const NAME = { chart: '차트', acct: '내 계좌', watch: '관심종목', book: '호가', why: '왜 움직였을까', flow: '누가 샀을까', info: '종목 정보', cmp: '업종과 비교', trades: '체결', order: '주문',
  // 아래는 다른 화면의 칸. 내 탭에서만 블록으로 놓음
  brIdx: '시장 지표', brFlow: '투자자별 순매수', brSum: '장 마감 요약', brIssue: '이슈', brNews: '뉴스·공시', brCal: '주요 일정', acSum: '계좌 요약', acHold: '보유 종목', acRsv: '예약 주문', acOrd: '주문 내역', anSum: '성과 요약', anCurve: '누적 수익률', anFirst: '먼저 볼 것', anMix: '자산 구성',
  // 아래는 내 탭을 꾸미는 블록. 여러 개 놓음
  txt: '글', line: '구분선', tabs: '탭 나누기' };
// 투자자별 거래를 보는 기간. 오늘을 끝으로 거래일 n일
export const SPANS = [['하루', 1], ['5일', 5], ['20일', 20]];
export const lastDays = (n, c = S.sym) => { const D = daysOf(c); return D.length ? [D[Math.max(0, D.length - n)].time, D[D.length - 1].time] : null };
// 날짜별 순매수를 투자자마다 더함. 산 것과 판 것을 모두 더하면 0이라서, 세 투자자를 뺀 나머지는 기타법인(자사주를 사는 회사 등)이 산 것.
// 나머지가 클 때만 같이 보여 줌. 그러지 않으면 '모두 팔았다'고만 나와서 누가 샀는지 알 수 없음
export function buyers(rows) {
  const K = [['외국인', 'foreign'], ['기관', 'inst'], ['개인', 'person']].filter(([, k]) => rows.some(r => r[k] != null)), L = K.map(([n, k]) => [n, rows.reduce((a, r) => a + (r[k] ?? 0), 0)]), full = K.length === 3 && rows.every(r => K.every(([, k]) => r[k] != null)), rest = full ? -L.reduce((a, x) => a + x[1], 0) : 0;
  return Math.abs(rest) > .1 * Math.max(...L.map(x => Math.abs(x[1])), 1) ? [...L, ['기타법인', rest]] : L;
}
export const SHORT = { acct: '계좌', watch: '관심', book: '호가', why: '이유', flow: '투자자', info: '정보', cmp: '비교', trades: '체결', order: '주문', brIdx: '지수', brFlow: '순매수', brSum: '마감', brIssue: '이슈', brNews: '뉴스', brCal: '일정', acSum: '자산', acHold: '보유', acRsv: '예약', acOrd: '내역', anSum: '성과', anCurve: '수익률', anFirst: '점검', anMix: '구성' };
export const STOCK = ['chart', 'acct', 'watch', 'book', 'why', 'flow', 'info', 'cmp', 'trades', 'order']; // 상세 창(주식현황)의 블록
export const ALL = [...STOCK, 'brIdx', 'brFlow', 'brSum', 'brIssue', 'brNews', 'brCal', 'acSum', 'acHold', 'acRsv', 'acOrd', 'anSum', 'anCurve', 'anFirst', 'anMix'];
/* 주문 단추가 있는 블록. 사람이 직접 한 입력만 받고, AI는 넣거나 빼거나 옮기지 못함 */
export const HANDS = new Set(['order', 'acRsv', 'acOrd']);

// 공유 페이지의 시세, 소식, 계좌는 모두 지어낸 값(SampleFeed). 이 컴퓨터에서 열면 실제 시세와 계좌를 씀(REAL, real.js).
// 둘은 가격과 계좌가 달라서 계좌, 그림, 알림을 따로 저장함
// 팀 백엔드는 로그인한 사람마다 따로 둠. 관심종목도 여기 들어 있어서 다른 사람과 섞이지 않음
export const key = k => k + (TEAM ? `-team${BANK.userId ?? ''}` : REAL ? '-kis' : '');

const st = load(key('draft4-look'), null) ?? (TEAM ? { mode: load('draft4-look', {}).mode } : load('draft4-look', {}));
export const LOOK = { frame: 'day', type: 'candle', ma: [5, 20, 60], on: ['ma', 'vol'], more: [], mine: [], sr: null, magnet: false, moves: true };
/* 색상 모드: light, dark, system(컴퓨터 설정을 따라감) */
export const sysDark = matchMedia('(prefers-color-scheme: dark)'), darkIn = mode => mode === 'system' ? sysDark.matches : mode === 'dark';
export const S = {
  tab: 'home', opener: 'home', mode: st.mode ?? 'light', dark: darkIn(st.mode), sym: TEAM ? st.sym ?? st.list?.KR[0] ?? '005930' : sym(st.sym ?? '005930').code,
  linked: linked(), // KIS API를 연결했는지. 바뀌면 main.js의 applyLink가 화면을 맞춤
  on: new Set(st.on ?? ['acct', 'watch', 'book', 'why', 'flow', 'info', 'order']), big: null,
  my: null, edit: false, acct: 'bal', // acct: 내 계좌의 세부 탭. bal(잔고·주문), report, port, log
  venue: 'KRX', pair: null, // 보는 시장(KRX, NXT, 통합)과 두 종목 보기의 오른쪽 종목
  rg: null, ev: null, // 고른 구간 [처음 날, 마지막 날]과 그 구간의 이유
  rgOff: false, // 차트의 빈 곳을 눌러 구간 표시를 지웠는지. 옆 블록 내용은 그대로 둠
  watch: { tab: '관심', region: 'ALL', q: '' }, list: st.list ?? (TEAM ? { KR: [], US: [] } : { KR: WATCH_KR, US: WATCH_US }), recent: (st.recent ?? []).filter(c => TEAM || known(c)), // 예전에 남은 모르는 코드는 뺌 (그대로 두면 삼성전자로 보임)
  flow: '투자자', info: 'AI 분석', per: '연간', open: null, rank: '오름',
  look: { ...LOOK, ...st.look }, formulas: st.formulas ?? [], won: st.won ?? false,
};
/* 지금 보이는 화면. 상세 창(stock)은 다른 화면 위에 뜨므로 그 밑의 화면을 돌려줌. 내 탭에서 연 창 밑에는 홈이 깔림 */
export const pageNow = () => S.tab !== 'stock' ? S.tab : S.opener === 'my' ? 'home' : S.opener;
export const keepLook = () => save(key('draft4-look'), { mode: S.mode, sym: S.sym, on: [...S.on], list: S.list, recent: S.recent, look: S.look, formulas: S.formulas, won: S.won });

// 지어낸 시세. 연결 전에는 지난 거래일에서 멈춰 있음. 실제 시세를 쓸 때는 main.js가 KisFeed로 바꿈
export const M = { feed: new SampleFeed() };
M.feed.stale = !S.linked;
// 화면에 보이는 값이 어느 날 것인지. 연결 전에는 '오늘'이 아니라 그 날짜로 적음
export const dayWord = () => S.linked ? '오늘' : md(daysOf().at(-1).time);
export const q = (c = S.sym) => M.feed.quote(c);
export const p = (c = S.sym) => pctOf(q(c));
export const got = (g, fn, none = '아직 자료가 없어요.') => g.state === 'ok' ? fn(g.data) : g.state === 'load' ? '<div class="wait"><i></i><i></i><i></i><span>불러오는 중이에요</span></div>' : `<div class="none">${g.why || none}${g.state === 'fail' ? '<button data-act="retry">다시 불러오기</button>' : ''}</div>`;

// 지금 연결한 계좌의 종류. 만드는 서비스는 실거래라서 기본은 실계좌이고, 주소에 ?paper를 붙이면 모의 계좌일 때의 모양을 봄
// 이 컴퓨터에서 예시로 볼 때는 진짜 계좌와 헷갈리지 않게 '예시'라고 적음
export const ACCT = new URLSearchParams(location.search).has('paper') ? '모의' : LOCAL && !REAL ? '예시' : BANK.fake ? '시험용 가짜' : REAL && !BANK.ready ? '계좌 없음' : '실계좌';
// 시안의 계좌 (잔고와 주식은 예시). 실제 계좌는 빈 채로 시작해서 bank.js가 증권사의 잔고를 채우고, 내가 적은 것만 저장함
const NOTES = ['memos', 'why', 'drafts', 'limits', 'stopped'], notes = a => Object.fromEntries(NOTES.filter(k => a[k] !== undefined).map(k => [k, a[k]]));
const saved = REAL ? { ...paper.emptyAccount(), ...notes(load(key('draft4-account'), {})), cash: 0, usd: 0 } : { ...paper.startAccount(), ...load(key('draft4-account'), {}) };
if (REAL && BANK.max) saved.limits = { ...saved.limits, per: Math.min(saved.limits.per, BANK.max) };
export const A ={ now: paper.newDay(REAL ? saved : paper.withDemo(saved)) };
export const setAccount = a => { if (a === A.now) return false; A.now = a; save(key('draft4-account'), REAL ? notes(a) : a); return true };
export const fx = () => M.feed.usdkrw();
export const worth = () => { const a = A.now, k = c => isUS(c) ? fx() : 1; return a.cash + a.usd * fx() + Object.entries(a.holdings).reduce((s, [c, h]) => s + h.qty * q(c).price * k(c), 0) };
export const todayGain = () => Object.entries(A.now.holdings).reduce((s, [c, h]) => s + h.qty * (q(c).price - q(c).prev) * (isUS(c) ? fx() : 1), 0);

// 구간 계산: 고른 구간의 등락률, 평소와 견준 거래량
export const daysOf = (c = S.sym) => M.feed.days(c);
export function stat(a, b, c = S.sym) {
  const D = daysOf(c); if (!D.length) return { i: 0, j: 0, pct: 0, vol: 1, days: 1 }; let i = D.findIndex(d => d.time >= dayOf(a)), j = D.length - 1; while (j > 0 && D[j].time > b) j--; if (i < 0) i = D.length - 1; if (j < i) j = i;
  const avg = (x, y) => { let s = 0; for (let k = x; k <= y; k++) s += D[k].volume; return s / Math.max(1, y - x + 1) };
  const base = i ? D[i - 1].close : D.length === 1 ? q(c).prev || D[0].open : D[0].open; // 첫 봉부터면 기준가나 시가와 견줌
  return { i, j, pct: (D[j].close / base - 1) * 100, vol: i > 5 ? avg(i, j) / avg(Math.max(0, i - 20), i - 1) : 1, days: j - i + 1 };
}
// 고른 구간과 같은 날수 동안 비슷한 크기로 움직였던 때와, 그 뒤 하루와 닷새의 움직임
export function similar(a = S.rg[0], b = S.rg[1], c = S.sym) {
  const D = daysOf(c), z = stat(a, b, c), n = z.days, out = [], cl = i => D[i].close; let cur = null;
  for (let e = n; e < D.length - 5; e++) {
    if (e >= z.i && e - n < z.j) { cur = null; continue } const r = (cl(e) / cl(e - n) - 1) * 100;
    if (Math.sign(r) !== Math.sign(z.pct) || Math.abs(r) < Math.abs(z.pct) * .7 || Math.abs(r) > Math.abs(z.pct) * 1.6) { cur = null; continue }
    const x = { from: D[e - n + 1].time, to: D[e].time, pct: r, d1: (cl(e + 1) / cl(e) - 1) * 100, d5: (cl(e + 5) / cl(e) - 1) * 100 }; if (cur) { if (Math.abs(r) > Math.abs(cur.pct)) Object.assign(cur, x) } else out.push(cur = x);
  }
  const mid = k => { const L = out.map(x => x[k]).sort((p, q) => p - q), m = L.length >> 1; return L.length ? L.length % 2 ? L[m] : (L[m - 1] + L[m]) / 2 : null }, ends = k => out.length ? [Math.min(...out.map(x => x[k])), Math.max(...out.map(x => x[k]))] : null;
  return { list: out.reverse(), pct: z.pct, days: n, months: Math.round(D.length / 21), d1: mid('d1'), d5: mid('d5'), r1: ends('d1'), r5: ends('d5') };
}
export const movesOf = (c = S.sym) => M.feed.moves(c);
// 고른 구간의 이유. 미리 찾아 둔 구간이 아니면 그 자리에서 찾음 (끄는 동안에는 찾지 않음)
export const moveNow = () => movesOf().find(m => m.id === S.ev && (!M.feed.why || m.from === dayOf(S.rg[0]) && m.to === dayOf(S.rg[1]))) ?? (S.drag || !M.feed.why || !S.rg?.[0] ? null : M.feed.why(S.sym, dayOf(S.rg[0]), dayOf(S.rg[1])));
export function firstRange() { S.rgOff = false; const L = movesOf(), m = L[L.length - 1], D = daysOf(); if (m) { S.ev = m.id; S.rg = [m.from, m.to] } else { S.ev = null; S.rg = D.length ? [D[Math.max(0, D.length - 5)].time, D[D.length - 1].time] : [0, 0] } }

export const isUSD = isUS;
// 다른 파일에서 서로 부르는 함수. 불러오는 순서가 꼬이지 않게 여기에 꽂아 둠
export const go = {};
/* 시세가 끊기거나 늦거나 복구 중이면 마지막으로 받은 시각('22:41:03'), 정상이면 ''. 이때의 가격은 지금 가격이 아님 */
export const oldAt = () => { const s = M.feed.status(); return !M.feed.stale && ['끊김', '지연', '복구 중'].includes(s.word) ? new Date((s.at ?? Date.now()) + 9 * 36e5).toISOString().slice(11, 19) : '' };
export const market = () => M.feed.phase(S.sym);
// 이름 옆에 붙이는 표시 [글자, 설명]
export const badges = y => [...(y.blocked ? [['거래정지', y.blocked]] : []), ...(y.vi ? [['VI 발동', '가격이 갑자기 움직여서 잠깐 한꺼번에 모아 체결하고 있어요']] : []), ...(y.warn ? [[y.warn, '거래소가 정한 주의 표시예요']] : [])];
// 오늘 움직임이 평소의 몇 배인지. 평소는 앞선 20거래일 동안 하루에 움직인 폭의 평균
export function times(c = S.sym) { const D = daysOf(c), n = D.length; if (n < 12 || !q(c).price) return null; let s = 0, k = 0; for (let i = Math.max(1, n - 21); i < n - 1; i++) { s += Math.abs(D[i].close / D[i - 1].close - 1); k++ } return s ? Math.abs(p(c)) / 100 / (s / k) : null }
