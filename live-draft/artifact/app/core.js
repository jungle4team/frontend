// 모든 파일이 같이 쓰는 도우미와 상태
import { account, sym, pctOf } from '../src/market/index.js';
import { Feed } from '../src/market/feed.js';
import { hasVenues } from '../src/market/venue.js';
import { BANK } from './real.js';
export { BANK };

export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const root = document.documentElement, cv = $('#cv');
export const lim = (v, a, b) => Math.max(a, Math.min(b, v));
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const won = n => Math.round(n).toLocaleString('ko-KR');
export const mark = v => v > 0 ? '+' : v < 0 ? '−' : '';
export const pct = (v, d = 2) => mark(+v.toFixed(d)) + Math.abs(v).toFixed(d) + '%';
export const cls = v => v > 0 ? 'up' : v < 0 ? 'dn' : '';
export const signed = v => mark(v) + won(Math.abs(v));
export const big = v => v >= 1e12 ? (v / 1e12).toFixed(2) + '조' : v >= 1e8 ? won(v / 1e8) + '억' : won(v);
export const shares = v => v >= 1e8 ? (v / 1e8).toFixed(2) + '억' : v >= 1e4 ? won(v / 1e4) + '만' : won(v);
// 가격 글자. 0이면 아직 받지 못한 것
export const fp = (code, v) => !v ? '–' : won(v);
export const money = (code, v) => won(v) + '원';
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
export const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* 저장하지 못해도 화면에서는 계속 쓸 수 있음 */ } };

export const NAME = { chart: '차트', acct: '내 계좌', watch: '관심종목', book: '호가', why: '크게 움직인 날', flow: '누가 샀을까', info: '종목 정보', cmp: '업종과 비교', trades: '체결', order: '주문',
  // 아래는 다른 화면의 칸. 내 탭에서만 블록으로 놓음
  acSum: '계좌 요약', acHold: '보유 종목', acOrd: '오늘 주문',
  // 아래는 내 탭을 꾸미는 블록. 여러 개 놓음
  txt: '글', line: '구분선', tabs: '탭 나누기' };
export const SHORT = { acct: '계좌', watch: '관심', book: '호가', why: '움직임', flow: '투자자', info: '정보', cmp: '비교', trades: '체결', order: '주문', acSum: '자산', acHold: '보유', acOrd: '내역' };
export const STOCK = ['chart', 'acct', 'watch', 'book', 'why', 'flow', 'info', 'cmp', 'trades', 'order']; // 상세 창(주식현황)의 블록
export const ALL = [...STOCK, 'acSum', 'acHold', 'acOrd'];
/* 주문 단추가 있는 블록. 사람이 직접 한 입력만 받고, AI는 넣거나 빼거나 옮기지 못함 */
export const HANDS = new Set(['order', 'acOrd']);

// 화면 설정, 대화, 알림은 로그인한 사람마다 이 브라우저에 따로 저장함. 관심종목, 계좌, 주문은 백엔드에만 있음
export const key = k => k + (`-team${BANK.userId ?? ''}`);

const st = load(key('draft4-look'), null) ?? { mode: load('draft4-look', {}).mode };
export const LOOK = { frame: 'day', type: 'candle', ma: [5, 20, 60], on: ['ma', 'vol'], more: [], mine: [], sr: null, magnet: false, moves: true };
/* 색상 모드: light, dark, system(컴퓨터 설정을 따라감) */
export const sysDark = matchMedia('(prefers-color-scheme: dark)'), darkIn = mode => mode === 'system' ? sysDark.matches : mode === 'dark';
export const S = {
  tab: 'home', opener: 'home', mode: st.mode ?? 'light', dark: darkIn(st.mode), sym: st.sym ?? '005930',
  linked: BANK.ready, // 백엔드에 로그인하고 계좌까지 연결했는지. 아니면 시세만 보여 주고 계좌·주문·내 탭은 잠금
  on: new Set(st.on ?? ['acct', 'watch', 'book', 'why', 'flow', 'info', 'order']), big: null,
  my: null, edit: false,
  venue: 'KRX', pair: null, // 보는 시장(KRX, NXT, 통합)과 두 종목 보기의 오른쪽 종목
  rg: null, ev: null, // 고른 구간 [처음 날, 마지막 날]과 그 구간의 이유
  rgOff: false, // 차트의 빈 곳을 눌러 구간 표시를 지웠는지. 옆 블록 내용은 그대로 둠
  watch: { tab: '관심', q: '' }, list: [], listWhy: '', recent: st.recent ?? [], // list: 백엔드에 저장된 관심종목, listWhy: 못 받은 까닭
  flow: '5일', // 투자자별 순매수를 더하는 기간
  look: { ...LOOK, ...st.look }, formulas: st.formulas ?? [],
};
/* 이 종목을 보는 거래소. 차트, 호가, 주문이 모두 이것을 따름 (ETF는 KRX만) */
export const venueOf = (c = S.sym) => hasVenues(c) ? S.venue : 'KRX';
/* 지금 보이는 화면. 상세 창(stock)은 다른 화면 위에 뜨므로 그 밑의 화면을 돌려줌. 내 탭에서 연 창 밑에는 홈이 깔림 */
export const pageNow = () => S.tab !== 'stock' ? S.tab : S.opener === 'my' ? 'home' : S.opener;
export const keepLook = () => save(key('draft4-look'), { mode: S.mode, sym: S.sym, on: [...S.on], recent: S.recent, look: S.look, formulas: S.formulas });

/* 시세. main.js가 백엔드에 연결한 뒤 진짜 것으로 바꿈 */
export const M = { feed: new Feed() };
export const q = (c = S.sym) => M.feed.quote(c);
export const p = (c = S.sym) => pctOf(q(c));
export const got = (g, fn, none = '아직 자료가 없어요.') => g.state === 'ok' ? fn(g.data) : g.state === 'load' ? '<div class="wait"><i></i><i></i><i></i><span>불러오는 중이에요</span></div>' : `<div class="none">${g.why || none}${g.state === 'fail' ? '<button data-act="retry">다시 불러오기</button>' : ''}</div>`;

export const ACCT = BANK.ready ? '실계좌' : '계좌 없음';
// 내 계좌. 빈 채로 시작해서 bank.js가 백엔드의 잔고와 주문을 채움. 이 브라우저에는 내가 적은 것(구매 이유)만 저장함
const NOTES = ['memos', 'stopped'], notes = a => Object.fromEntries(NOTES.filter(k => a[k] !== undefined).map(k => [k, a[k]]));
export const A = { now: { ...account.emptyAccount(), ...notes(load(key('draft4-account'), {})) } };
export const setAccount = a => { if (a === A.now) return false; A.now = a; save(key('draft4-account'), notes(a)); return true };
export const worth = () => A.now.cash + Object.entries(A.now.holdings).reduce((s, [c, h]) => s + h.qty * (q(c).price || h.avg), 0);
export const todayGain = () => Object.entries(A.now.holdings).reduce((s, [c, h]) => s + h.qty * (q(c).price - q(c).prev), 0);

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
// 고른 구간. 크게 움직인 날로 찾아 둔 것이 아니면 그 구간의 등락을 계산함 (끄는 동안에는 하지 않음)
export const moveNow = () => movesOf().find(m => m.id === S.ev && m.from === dayOf(S.rg[0]) && m.to === dayOf(S.rg[1])) ?? (S.drag || !S.rg?.[0] ? null : M.feed.span2(S.sym, dayOf(S.rg[0]), dayOf(S.rg[1])));
export function firstRange() { S.rgOff = false; const L = movesOf(), m = L[L.length - 1], D = daysOf(); if (m) { S.ev = m.id; S.rg = [m.from, m.to] } else { S.ev = null; S.rg = D.length ? [D[Math.max(0, D.length - 5)].time, D[D.length - 1].time] : [0, 0] } }

// 다른 파일에서 서로 부르는 함수. 불러오는 순서가 꼬이지 않게 여기에 꽂아 둠
export const go = {};
/* 시세가 끊기거나 늦거나 복구 중이면 마지막으로 받은 시각('22:41:03'), 정상이면 ''. 이때의 가격은 지금 가격이 아님 */
export const oldAt = () => { const s = M.feed.status(); return ['끊김', '지연', '복구 중'].includes(s.word) ? new Date((s.at ?? Date.now()) + 9 * 36e5).toISOString().slice(11, 19) : '' };
export const market = () => M.feed.phase(S.sym);
// 이름 옆에 붙이는 표시 [글자, 설명]
export const badges = y => [...(y.blocked ? [['거래정지', y.blocked]] : []), ...(y.vi ? [['VI 발동', '가격이 갑자기 움직여서 잠깐 한꺼번에 모아 체결하고 있어요']] : []), ...(y.warn ? [[y.warn, '거래소가 정한 주의 표시예요']] : [])];
// 오늘 움직임이 평소의 몇 배인지. 평소는 앞선 20거래일 동안 하루에 움직인 폭의 평균
export function times(c = S.sym) { const D = daysOf(c), n = D.length; if (n < 12 || !q(c).price) return null; let s = 0, k = 0; for (let i = Math.max(1, n - 21); i < n - 1; i++) { s += Math.abs(D[i].close / D[i - 1].close - 1); k++ } return s ? Math.abs(p(c)) / 100 / (s / k) : null }
/* 종목을 고르는 상자에 넣을 것: 지금 종목, 관심, 보유, 최근 본 종목 */
export const picks = () => [...new Set([S.sym, ...S.list, ...Object.keys(A.now.holdings), ...S.recent])].map(sym).filter(s => !s.lost);
