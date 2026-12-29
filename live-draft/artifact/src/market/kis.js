import { OPEN, SESSION, aggregate, isIntraday, longOf, openOf, perDay, sessionOf, slotOf, timeOf } from '../chart/frames.js';
import { lastClose, learnDays, phaseOf } from './calendar.js';
import { wordOf } from './company.js';
import { exchangeOf, isUS, learn, sectorOf, sym } from './symbols.js';
import { tickOf } from './sample.js';
import { PARTS, ok, pctOf } from './types.js';

// type Row = Record<string, string>;
// interface Ans { output?: Row | Row[]; output1?: Row | Row[]; output2?: Row | Row[]; delay?: number; why?: string; }

const DAY = 86_400_000;
const n = (v) => (v == null || v === '' ? 0 : Number(v));
const list = (v) => (Array.isArray(v) ? v : []);
const one = (v) => (Array.isArray(v) ? v[0] ?? {} : v ?? {});
const at = (s) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
const ymd = (t) => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');
const kst = () => Date.now() + 9 * 3_600_000;
const today = () => { const t = kst(); return t - (t % DAY); };
const hms = (s) => `${s.slice(0, 2)}:${s.slice(2, 4)}:${s.slice(4, 6)}`;
const eok = (v) => n(v) / 100; // 백만 원 → 억 원
// 장 앞뒤로 10분쯤 넉넉하게 봄. 닫힌 뒤에도 마지막 값이 조금 늦게 들어옴
const open = () => [Date.now() + 10 * 60_000, Date.now(), Date.now() - 12 * 60_000].some((t) => phaseOf('KR', t) === '장중');

// NXT 애프터마켓(15시 40분~20시)
export const after = (t = Date.now()) => phaseOf('KR', t) === '장 마감' && (() => { const d = new Date(t + 9 * 3_600_000), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return m >= 940 && m < 1200; })();
const live = () => open() || after();
// 거래소마다 따로 담아 두는 이름. KRX는 종목 코드 그대로, NXT와 통합은 '005930@NX', '005930@UN'
const MARKET = { NXT: 'NX', 통합: 'UN' };
const keyOf = (code, venue) => (MARKET[venue] && !isUS(code) ? `${code}@${MARKET[venue]}` : code);
const raw = (k) => k.split('@')[0];
const ofKey = (k) => (k.includes('@') ? { code: raw(k), m: k.split('@')[1] } : { code: k });
const minute = (day) => (r) => ({ time: day + (+r.stck_cntg_hour.slice(0, 2) * 60 + +r.stck_cntg_hour.slice(2, 4)) * 60_000, open: n(r.stck_oprc), high: n(r.stck_hgpr), low: n(r.stck_lwpr), close: n(r.stck_prpr), volume: n(r.cntg_vol) });
const dayFrame = (k) => (k.includes('@') ? '1m+' : '1m'); // 하루가 몇 시부터 몇 시까지인지
// NXT와 통합이 움직이는 시간(8시~20시)
const openFor = (k) => { if (!k.includes('@')) return open(); const m = (kst() % DAY) / 60_000; return phaseOf('KR') !== '쉬는 날' && m >= 480 && m < 1210; };

export class NoKey extends Error {}

// 질문은 모아서 한 번에 보내고, 답은 통로 하나(EventSource)로 받음. 브라우저는 한 곳에 여섯 개까지만 연결할 수 있어서,
// 질문마다 연결을 쓰면 급하지 않은 것이 급한 것의 자리를 막음. 무엇을 먼저 받을지는 서버가 정함: p가 작은 것부터.
// 0은 방금 누른 것, 1은 지금 화면, 2는 곧 볼 것, 3은 나중에 봐도 되는 것
class Dropped extends Error {}
// type Pri = { p: number; spark?: boolean }; // 뒤에서 받던 것을 사람이 누르면 p를 줄여 앞으로 당김. spark는 목록의 작은 그래프
// interface Job { name: string; args: Record<string, string>; pri: Pri; told: number; spark: boolean; go: (v: unknown) => void; no: (e: Error) => void; }
const jobs = new Map();
const sid = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
let gate = null;
let ready = false;
let timer = 0;
let seq = 0;
let off = [];
const soon = () => { timer ||= window.setTimeout(flush, 0); };
function flush() {
  timer = 0;
  if (!ready) return;
  const ask = [];
  const up = [];
  for (const [id, j] of jobs) {
    if (j.told < 0) ask.push([id, j.name, j.args, j.pri.p]);
    else if (j.pri.p < j.told) up.push([id, j.pri.p]);
    else continue;
    j.told = j.pri.p;
  }
  if (!ask.length && !up.length && !off.length) return;
  const body = JSON.stringify({ ask, up, off });
  off = [];
  fetch(`/local/market/ask?sid=${sid}`, { method: 'POST', body })
    .then((r) => { if (r.status === 409) { ready = false; gate?.close(); openGate(); } else if (!r.ok) throw Error(); }) // 409: 서버가 다시 켜져서 통로가 없어짐
    .catch(() => { for (const j of jobs.values()) j.told = -1; window.setTimeout(soon, 700); });
}
function openGate() {
  const g = (gate = new EventSource(`/local/market/answers?sid=${sid}`));
  let lost = 0;
  g.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.hi) { window.clearTimeout(lost); lost = 0; ready = true; for (const j of jobs.values()) j.told = -1; flush(); return; }
    const j = jobs.get(m.id);
    if (!j) return;
    jobs.delete(m.id);
    if (m.v !== undefined) j.go(m.v); else j.no(m.code === 'drop' ? new Dropped() : m.code === 'key' ? new NoKey(m.why) : Error(m.why ?? '자료를 받지 못했어요.'));
  };
  g.onerror = () => {
    ready = false;
    // 잠깐 끊긴 것은 저절로 다시 이어짐. 오래 안 이어지면 기다리던 것을 실패로 알림
    lost ||= window.setTimeout(() => { lost = 0; for (const [id, j] of jobs) { jobs.delete(id); j.no(Error('시세 서버에 연결하지 못했어요.')); } }, 7000);
    if (g.readyState === 2) window.setTimeout(() => { if (gate === g) openGate(); }, 1500);
  };
}
// 화면을 떠나면 통로를 바로 닫음. 남겨 두면 다음 화면이 쓸 연결 자리(여섯 개)를 차지해서 새로고침이 느려짐
const leaving = new Set([() => { gate?.close(); gate = null; ready = false; }]);
window.addEventListener('pagehide', () => leaving.forEach((f) => f()));
window.addEventListener('pageshow', (e) => { if (e.persisted) window.location.reload(); }); // 뒤로 가기로 되살아난 화면은 통로가 없어서 새로 엶
// 팀 백엔드를 쓸 때는 source.ask가 먼저 받음. 채우기를 켜지 않았으면 이 PC의 서버(/local)에 하나도 묻지 않음
export const source = { ask: null, fill: false }; // fill: 백엔드에 없는 자료만 이 PC의 서버로 받음
function ask(name, args = {}, p = 1) { return source.ask?.(name, args, p) ?? direct(name, args, p); }
function direct(name, args = {}, p = 1) {
  if (!gate) openGate();
  const pri = typeof p === 'number' ? { p } : p;
  return new Promise((go, no) => { jobs.set(seq++, { name, args, pri, told: -1, spark: !!pri.spark, go: go, no }); soon(); });
}
// 더 볼 필요가 없어진 것을 줄에서 뺌
const drop = (which) => { for (const [id, j] of jobs) if (which(j)) { jobs.delete(id); if (j.told >= 0) off.push(id); j.no(new Dropped()); } if (off.length) soon(); };

// interface One { quote: Quote; days: Bar[]; allDays: boolean; mins: Bar[]; allMins: boolean; prints: Print[]; book: Book | null; strength: number | null; foreign: number | null; moves: { of: Bar; list: Move[] } | null; }
const EMPTY = { price: 0, prev: 0, open: 0, high: 0, low: 0, volume: 0, value: 0, high52: 0, low52: 0, per: null, pbr: null };
const bar = (r, k) => ({ time: at(r[k.t]), open: n(r[k.o]), high: n(r[k.h]), low: n(r[k.l]), close: n(r[k.c]), volume: n(r[k.v]) });
const KR = { t: 'stck_bsop_date', o: 'stck_oprc', h: 'stck_hgpr', l: 'stck_lwpr', c: 'stck_clpr', v: 'acml_vol' };
const US = { t: 'xymd', o: 'open', h: 'high', l: 'low', c: 'clos', v: 'tvol' };
const good = (b) => b.open > 0 && b.close > 0 && Number.isFinite(b.time);

const WORLD = [['나스닥', 'N', 'COMP', 2], ['원/달러', 'X', 'FX@KRW', 2], ['미 10년물', 'I', 'Y0202', 2], ['필라델피아 반도체', 'N', 'SOX', 2]];
const NOISE = /인기검색|특징주|종목 ?요약|수급포착|장중수급|52주 (신고|신저)|기업공시 \[|시간외|상한가|하한가|거래량 ?상위|^\[표\]|매매동향|주식선물|가격제한폭|VI ?발동|단일가매매|투자주의종목|공매도 과열|(상승|하락|오름|내림)폭 (확대|축소)|체결강도|순매수 ?상위|(급등|급락|상승|하락|강|약)세? ?(기록 ?중|지속 ?중)/;
const BIG = /실적|영업(이익|손실|익)|매출|흑자|적자|공급계약|계약 ?체결|수주|자기주식|자사주|유상증자|무상증자|합병|분할|인수|매각|투자|규제|제재|소송|배당|소각|목표가|전망|파업|승인|허가|공시|상향|하향|급등|급락|강세|약세/;
const FILING = /실적|매출액|영업이익|단일판매|공급계약|자기주식|유상증자|무상증자|합병|분할|배당|시설투자|소송|최대주주|양수|양도|조회공시|주식소각|풍문/;

export class KisFeed {
  all = new Map();
  box = new Map();
  subs = new Set();
  main = '005930';
  others = [];
  live = null;
  link = { state: 'off', why: '' };
  lag = null;
  heard = null; // 지금 보는 종목의 값을 마지막으로 받은 시각
  beat = 0; // 실시간으로 무엇이든 마지막으로 온 시각
  pid = 0;
  timers = [];
  rate = 0;
  hour = null; // 실시간 호가에 붙어 오는 시간 구분
  team = null; // 팀 백엔드로 받을 때만 있음 (team.js)
  look(code, venue) { this.team?.pick(isUS(code) ? '' : keyOf(code, venue)); }
  stale = false;
  setStale(on) { this.stale = on; }

  of(code) {
    let v = this.all.get(code);
    if (!v) this.all.set(code, (v = { quote: { ...EMPTY }, days: [], allDays: false, mins: [], allMins: false, prints: [], book: null, strength: null, foreign: null, moves: null }));
    return v;
  }
  tell(codes) { this.subs.forEach((f) => f(codes)); }

  // 한 번 부르면 지금 가진 것을 바로 주고, 오래됐으면 뒤에서 새로 받아 알림
  want(key, ttl, load, codes = [this.main], p = 1) {
    let c = this.box.get(key);
    if (!c) this.box.set(key, (c = { got: { state: 'load' }, at: -1e12, busy: false, pri: { p } }));
    if (c.busy && p < c.pri.p) { c.pri.p = p; soon(); }
    const age = Date.now() - c.at;
    if (!c.busy && !this.held && age > (c.got.state === 'fail' ? 20_000 : ttl)) {
      c.busy = true;
      c.pri = { p };
      const cell = c;
      load(c.pri)
        .then((d) => { cell.got = ok(d); }, (e) => { if (e instanceof Dropped) cell.at = -1; else if (cell.got.state !== 'ok') cell.got = { state: e instanceof NoKey ? 'none' : 'fail', why: e.message }; })
        .finally(() => { cell.busy = false; cell.at = cell.at === -1 ? -1e12 : Date.now(); this.tell(codes); });
    }
    return c.got;
  }
  // 차트에서 구간을 끄는 동안은 새로 묻지 않음. 움직일 때마다 물으면 놓은 뒤에 볼 것이 밀림
  held = false;
  hold(on) { this.held = on; }
  retry() { for (const c of this.box.values()) if (c.got.state !== 'ok') c.at = -1e12; }

  // ───────── 값 ─────────
  // NXT와 통합의 값은 보고 있을 때만 받음
  // PER, PBR, 52주, 외국인 비율. 팀 백엔드를 쓰면서 채우기를 켰을 때 천천히 받음
  more(code) {
    if (!source.fill || isUS(code)) return null;
    return this.want(`${code} more`, 900_000, async () => {
      const a = one((await direct('price', { code }, 2.3)).output), q = this.of(code).quote;
      Object.assign(q, { per: n(a.per) > 0 ? n(a.per) : null, pbr: n(a.pbr) > 0 ? n(a.pbr) : null, high52: n(a.w52_hgpr) || q.high52, low52: n(a.w52_lwpr) || q.low52, value: n(a.acml_tr_pbmn) || q.value });
      if (n(a.lstn_stcn)) { this.of(code).foreign = (n(a.frgn_hldn_qty) / n(a.lstn_stcn)) * 100; learn(code, { shares: n(a.lstn_stcn) / 1e8 }); }
      return true;
    }, [code], 2.3);
  }
  // 외국인이 가장 최근에 얼마나 샀는지 (억 원). 조건검색에만 씀
  foreignOf = (code) => this.box.get(`${code} foreign`)?.got.data ?? null;
  yieldOf = (code) => this.box.get(`${code} payout`)?.got.data ?? null;
  // 조건검색에 쓸 값을 종목마다 받고, 아직 못 받은 종목 수를 돌려줌. 일봉은 백엔드가 밀리지 않게 여섯 종목씩
  screen(codes, need) {
    let left = 0, room = 6;
    for (const c of codes) {
      if (isUS(c)) continue;
      let wait = false;
      if (need.has('more') && this.more(c)?.state === 'load') wait = true;
      if (need.has('flow') && sectorOf(c) !== 'ETF' && this.want(`${c} foreign`, 600_000, async () => list((await ask('investors', { code: c }, 2.3)).output).map(this.flowRow).find((r) => r.foreign != null)?.foreign ?? null, [c], 2.3).state === 'load') wait = true;
      if (need.has('days') && !this.of(c).days.length && (this.box.get(`${c} spark`)?.got.state ?? 'load') === 'load') { wait = true; if (room-- > 0) this.spark(c, 2.2); }
      if (need.has('payout') && sectorOf(c) !== 'ETF') {
        const key = `${c} payout`, g = this.box.get(key);
        if ((g?.got.state ?? 'load') === 'load') { wait = true; if (room-- > 0) this.want(key, 86_400_000, async () => (await direct('payout', { code: c }, 2.3)).value, [c], 2.3); }
      }
      if (wait) left++;
    }
    return left;
  }
  // 업종마다 오늘 얼마나 움직였는지 (코스피)
  sectorBoard() { return this.want('sectors false', 45_000, async () => list((await ask('sectors', { code: '0001', kind: 'K' }, 1.9)).output2).map((r) => ({ id: r.bstp_cls_code, name: r.hts_kor_isnm, pct: n(r.bstp_nmix_prdy_ctrt) }))); }
  quote = (code, venue) => { const k = keyOf(code, venue); if (k !== code) this.want(`${k} price`, openFor(k) ? 2500 : 60_000, () => this.detail(k, 0).then(() => true), [code], 0); return this.of(k).quote; };
  days = (code) => this.of(code).days;

  many = async (codes, p = 1) => {
    const kr = codes.filter((c) => !isUS(c) && !sym(c).demo);
    if (this.team) { await Promise.all(kr.map((c) => this.teamDetail(c))); return this.tell(codes); }
    for (let i = 0; i < kr.length; i += 30) {
      const v = await ask('many', { codes: kr.slice(i, i + 30).join('.') }, p);
      this.lag = v.delay ?? this.lag;
      for (const r of list(v.output)) {
        const q = this.of(r.inter_shrn_iscd).quote;
        const price = n(r.inter2_prpr);
        if (price) this.hear1(r.inter_shrn_iscd);
        if (price) Object.assign(q, { price, prev: n(r.inter2_sdpr) || n(r.inter2_prdy_clpr), open: n(r.inter2_oprc), high: n(r.inter2_hgpr), low: n(r.inter2_lwpr), volume: n(r.acml_vol), value: n(r.acml_tr_pbmn) });
      }
    }
    for (const c of codes.filter(isUS)) await this.usQuote(c, p);
    this.tell(codes);
  };
  usQuote = async (code, p = 1) => {
    const r = one((await ask('usPrice', { ex: exchangeOf(code), code }, p)).output);
    const price = n(r.last);
    if (!price) return;
    this.hear1(code);
    Object.assign(this.of(code).quote, { price, prev: n(r.base), open: n(r.open) || price, high: n(r.high) || price, low: n(r.low) || price, volume: n(r.tvol), value: n(r.tamt), high52: n(r.h52p), low52: n(r.l52p), per: n(r.perx) || null, pbr: n(r.pbrx) || null });
    if (n(r.shar)) learn(code, { shares: n(r.shar) / 1e8 });
    this.touchDay(code);
  };
  detail = async (code, p = 1) => {
    if (isUS(code)) return this.usQuote(code, p);
    if (this.team && (await this.teamDetail(code))) return;
    const r = one((await ask('price', ofKey(code), p)).output);
    const v = this.of(code);
    if (code.includes('@')) { const price = n(r.stck_prpr); v.none = !price; if (price) Object.assign(v.quote, { price, prev: n(r.stck_sdpr), open: n(r.stck_oprc) || price, high: n(r.stck_hgpr) || price, low: n(r.stck_lwpr) || price, volume: n(r.acml_vol), value: n(r.acml_tr_pbmn) }); this.hear1(raw(code)); this.touchDay(code); return; } // 종목의 상태와 52주 값은 KRX 것을 씀
    Object.assign(v.quote, { price: n(r.stck_prpr), prev: n(r.stck_sdpr), open: n(r.stck_oprc), high: n(r.stck_hgpr), low: n(r.stck_lwpr), volume: n(r.acml_vol), value: n(r.acml_tr_pbmn), high52: n(r.w52_hgpr), low52: n(r.w52_lwpr), per: n(r.per) > 0 ? n(r.per) : null, pbr: n(r.pbr) > 0 ? n(r.pbr) : null, top: n(r.stck_mxpr) || undefined, floor: n(r.stck_llam) || undefined });
    if (n(r.lstn_stcn)) { v.foreign = (n(r.frgn_hldn_qty) / n(r.lstn_stcn)) * 100; learn(code, { shares: n(r.lstn_stcn) / 1e8 }); }
    const warn = ({ '01': '투자주의', '02': '투자경고', '03': '투자위험' })[r.mrkt_warn_cls_code] ?? (r.short_over_yn === 'Y' ? '단기과열' : r.mang_issu_cls_code === 'Y' ? '관리종목' : undefined);
    learn(code, { warn, blocked: r.temp_stop_yn === 'Y' ? '지금은 거래가 멈춘 종목이에요.' : undefined, vi: !!r.vi_cls_code && r.vi_cls_code !== 'N' });
    this.hear1(code);
    this.touchDay(code);
  };
  // 팀 백엔드의 현재가. PER, 외국인 비율, 거래대금은 백엔드가 아직 주지 않아서 비워 둠
  async teamDetail(k) {
    const r = await this.team.quote(k), v = this.of(k), code = raw(k);
    if (!r?.price) return false;
    const step = tickOf(code, r.price);
    const prev = r.changePercent == null ? v.quote.prev : Math.round(r.price / (1 + r.changePercent / 100) / step) * step;
    Object.assign(v.quote, { price: r.price, prev, open: r.open ?? r.price, high: r.high ?? r.price, low: r.low ?? r.price, volume: r.volume ?? 0 });
    v.none = false;
    if (k === code) {
      if (r.week52High) Object.assign(v.quote, { high52: r.week52High, low52: r.week52Low });
      learn(code, { warn: { CAUTION: '투자주의', WARNING: '투자경고', RISK: '투자위험' }[r.marketWarning] ?? (r.managed ? '관리종목' : undefined), blocked: r.temporarilyHalted ? '지금은 거래가 멈춘 종목이에요.' : undefined });
    }
    if (k === code && code === this.main) this.more(code);
    this.hear1(code);
    this.touchDay(k);
    return true;
  }
  hear1(code) { if (code === this.main) this.heard = Date.now(); }
  // 오늘 봉을 지금 값에 맞춤
  touchDay(code) {
    const { days, quote: q } = this.of(code);
    const d = days[days.length - 1];
    if (!d || !q.price) return;
    if (isUS(code) || d.time === today()) Object.assign(d, { close: q.price, high: Math.max(d.high, q.high, q.price), low: Math.min(d.low, q.low || q.price, q.price), volume: Math.max(d.volume, q.volume) });
    else if (q.volume && openFor(code) && today() > d.time) days.push({ time: today(), open: q.open || q.price, high: q.high || q.price, low: q.low || q.price, close: q.price, volume: q.volume });
  }

  // ───────── 봉 ─────────
  jobs = new Map();
  single(key, p, f) {
    const n = typeof p === 'number' ? p : p.p;
    const old = this.jobs.get(key);
    if (old) { if (n < old.pri.p) { old.pri.p = n; soon(); } return old.done; }
    const pri = typeof p === 'number' ? { p } : p;
    const done = f(pri).finally(() => this.jobs.delete(key));
    this.jobs.set(key, { done, pri });
    return done;
  }
  moreDays = (code, p = 1) => this.single(`days ${code}`, p, (pri) => this.getDays(code, pri));
  getDays = async (code, p) => {
    const v = this.of(code);
    if (v.allDays) return false;
    const to = v.days.length ? v.days[0].time - DAY : today();
    // 채우기를 켰으면 내 키로 먼저 받아 바로 그리고, 보고 있는 종목은 이어서 백엔드의 것으로 바꿈(swap). 백엔드는 한투에 1초에 몇 번만 물어서 여러 번 맡기면 몇 초씩 밀림
    const own = source.fill && !isUS(raw(code)), begin = !v.days.length;
    const team = this.team && !own && !isUS(raw(code)) ? await this.team.candles(code, 'DAILY', to - 150 * DAY, to) : null;
    const rows = team ?? (isUS(code)
      ? list((await ask('usBars', { ex: exchangeOf(code), code, kind: '0', date: ymd(to) }, p)).output2).map((r) => bar(r, US))
      : await (own ? direct : ask)('bars', { ...ofKey(code), from: ymd(to - 150 * DAY), to: ymd(to), unit: 'D' }, p).then((a) => { this.fromBars(code, one(a.output1)); return list(a.output2).filter((r) => r.stck_bsop_date).map((r) => bar(r, KR)); }));
    const add = rows.filter((b) => good(b) && b.time <= to).sort((a, b) => a.time - b.time);
    if (add.length < 20) v.allDays = true;
    v.days = [...add, ...v.days];
    if (begin) v.mini = own;
    v.moves = null;
    return add.length > 0;
  };
  // 내 키로 미리 받아 둔 일봉을, 종목을 열었을 때 백엔드의 것으로 바꿈
  async swap(code) {
    const v = this.of(code), to = today();
    if (v.swapping) return;
    v.swapping = true;
    const L = (await this.team.candles(code, 'DAILY', to - 150 * DAY, to))?.filter(good).sort((a, b) => a.time - b.time);
    v.swapping = false;
    if (v.mini && !L?.length && (v.tries = (v.tries ?? 0) + 1) < 4) window.setTimeout(() => { if (raw(code) === this.main) void this.swap(code); }, 12_000); // 백엔드가 밀려 있으면 조금 뒤에 다시
    if (!v.mini || !L?.length) return;
    v.mini = false; v.days = [...v.days.filter((d) => d.time < L[0].time), ...L]; v.moves = null; this.touchDay(code); this.tell([code]);
  }
  fromBars(code, r) {
    const q = this.of(code).quote;
    if (q.price || !n(r.stck_prpr)) return;
    this.hear1(raw(code));
    Object.assign(q, { price: n(r.stck_prpr), prev: n(r.stck_prdy_clpr), open: n(r.stck_oprc), high: n(r.stck_hgpr), low: n(r.stck_lwpr), volume: n(r.acml_vol), value: n(r.acml_tr_pbmn), per: n(r.per) > 0 ? n(r.per) : null, pbr: n(r.pbr) > 0 ? n(r.pbr) : null });
  }
  // 처음 화면에 필요한 만큼: 지금 값과 최근 일봉 100개. 52주 최고 같은 나머지는 뒤이어 받음
  loading = new Map();
  load(code, p = 0) {
    const v = this.of(code);
    const rest = () => { if (!v.quote.high52) void this.detail(code, 1.2).then(() => this.tell([code]), () => {}); };
    if (v.mini && p === 0) void this.swap(code);
    if (v.days.length && v.quote.price) { if (code === this.main) rest(); return Promise.resolve(); }
    let w = this.loading.get(code);
    if (!w) this.loading.set(code, (w = Promise.all([v.days.length ? null : this.moreDays(code, p), isUS(code) && !v.quote.price ? this.detail(code, p) : null]).then(async () => { if (!v.quote.price) await this.detail(code, p); this.touchDay(code); if (!v.days.length) throw Error('이 종목의 차트를 받지 못했어요.'); if (p === 0) rest(); if (v.mini && raw(code) === this.main) void this.swap(code); this.tell([code]); }).finally(() => this.loading.delete(code))));
    return w;
  }
  ready = (code) => this.of(code).quote.price > 0;

  frame = (code, f, p = 0) => this.want(`${code} ${f}`, 5 * 60_000, (pri) => this.span(code, f, today(), pri), [raw(code)], p);
  async span(code, f, to, p) {
    const back = { week: 720, month: 3100, year: 9900 }[f];
    const tidy = (L) => [...new Map(L.filter(good).map((b) => [slotOf(f, b.time), { ...b, time: timeOf(f, slotOf(f, b.time)) }])).values()].sort((a, b) => a.time - b.time);
    if (isUS(code)) {
      const L = list((await ask('usBars', { ex: exchangeOf(code), code, kind: f === 'week' ? '1' : '2', date: ymd(to) }, p)).output2).map((r) => bar(r, US)).filter(good).reverse();
      return f === 'year' ? aggregate(L, 'year') : tidy(L);
    }
    const own = source.fill && !isUS(raw(code));
    const team = this.team && !own && f === 'week' ? await this.team.candles(code, 'WEEKLY', to - back * DAY, to) : null;
    if (team) return tidy(team);
    return tidy(list((await (own ? direct : ask)('bars', { ...ofKey(code), from: ymd(to - back * DAY), to: ymd(to), unit: { week: 'W', month: 'M', year: 'Y' }[f] }, p)).output2).filter((r) => r.stck_bsop_date).map((r) => bar(r, KR)));
  }

  // 분봉: 끝에서부터 120분씩 거꾸로. 장이 열린 시간의 것만 남김
  moreMins = (code, times = 1, p = 1) => this.single(`mins ${code}`, p, (pri) => this.getMins(code, times, pri));
  getMins = async (code, times, p) => {
    // 팀 백엔드는 오늘 것만, 그것도 천천히 줌. 채우기를 켰으면 아래의 길로 받고, 백엔드의 실시간 봉이 그 위에 덮임
    if (this.team && !source.fill) return this.team.minutes(code);
    if (!isUS(code)) return this.krMins(code, times, p);
    const v = this.of(code), day0 = dayFrame(code), OPEN = openOf(day0), SESSION = sessionOf(day0);
    let got = false;
    for (let i = 0; i < times && !v.allMins; i++) {
      const first = v.mins[0]?.time;
      let rows;
      {
        const key = first ? new Date(first + 30 * 60_000 - 60_000).toISOString().replace(/\D/g, '').slice(0, 14) : '';
        rows = list((await ask('usMinutes', { ex: exchangeOf(code), code, n: '1', ...(key && { at: key }) }, p)).output2).map((r) => ({ time: at(r.xymd) + (+r.xhms.slice(0, 2) * 60 + +r.xhms.slice(2, 4) - 30) * 60_000, open: n(r.open), high: n(r.high), low: n(r.low), close: n(r.last), volume: n(r.evol) }));
        const raw = rows.length;
        const last = rows[rows.length - 1]?.time;
        rows = rows.filter((b) => { const m = (b.time % DAY) / 60_000; return m >= OPEN && m <= OPEN + SESSION; });
        if (!raw) v.allMins = true;
        else if (rows.length && rows.length < 60 && i < 11 && times < 12) times++;
        else if (!rows.length && last != null && i < 11 && times < 12) { times++; v.mins = [{ time: last, open: 0, high: 0, low: 0, close: 0, volume: -1 }, ...v.mins.filter((b) => b.volume >= 0)]; continue; } // 장이 닫힌 시간은 건너뜀
      }
      const add = rows.filter((b) => first == null || b.time < first).sort((a, b) => a.time - b.time);
      v.mins = [...add, ...v.mins.filter((b) => b.volume >= 0)];
      got ||= add.some((b) => b.volume >= 0);
      if (v.mins.length > 9000) v.allMins = true;
    }
    return got;
  };
  // 국내 분봉은 한 번에 120분씩 옴. 하루치를 네 번(긴 하루는 일곱 번)에 나눠 한꺼번에 받고, times는 받을 날 수
  async krMins(code, times, p) {
    const v = this.of(code), day0 = dayFrame(code), OPEN = openOf(day0), SHUT = OPEN + sessionOf(day0), D = this.of(raw(code)).days.map((b) => b.time); // 거래일은 KRX 것을 봄
    const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}${String(Math.floor(m % 60)).padStart(2, '0')}00`;
    const first = v.mins[0]?.time, m = first == null ? null : (first % DAY) / 60_000, now = (kst() % DAY) / 60_000, plan = [];
    if (m != null && m > OPEN) plan.push([first - (first % DAY), m - 1]);
    const before = first == null ? Infinity : first - (first % DAY), past = D.filter((t) => t < before);
    if (first == null && !past.length) past.push(today());
    while (plan.length < times && past.length) { const day = past.pop(); if (day === today() && now < OPEN) continue; plan.push([day, day === today() ? Math.min(now, SHUT) : SHUT]); }
    if (!plan.length) { v.allMins = true; return false; }
    const asks = plan.flatMap(([day, top]) => { const L = []; for (let e = top; e >= OPEN; e -= 120) L.push([day, e]); return L; });
    const rows = (await Promise.all(asks.map(async ([day, e]) => list((await ask('minutes', { ...ofKey(code), date: ymd(day), time: hhmm(e) }, p)).output2).filter((r) => r.stck_bsop_date === ymd(day)).map(minute(day))))).flat().filter((b) => { const x = (b.time % DAY) / 60_000; return x >= OPEN && x <= SHUT; });
    const n0 = v.mins.length, had = v.mins.filter((b) => b.volume >= 0), add = first == null ? rows : rows.filter((b) => b.time < first);
    v.mins = [...new Map([...add, ...had].map((b) => [b.time, b])).values()].sort((a, b) => a.time - b.time); // 받는 동안 실시간으로 온 봉은 그대로 둠
    const [last] = plan.at(-1);
    if (!add.length || v.mins[0].time - (v.mins[0].time % DAY) > last) v.mins.unshift({ time: last + OPEN * 60_000, open: 0, high: 0, low: 0, close: 0, volume: -1 }); // 거래가 없던 날은 건너뛰었다고 적어 둠
    if (v.mins.length > 9000 || (D.length && !D.some((t) => t < last))) v.allMins = true;
    return add.length > 0 || v.mins.length > n0;
  }
  real = (code) => this.of(code).mins.filter((b) => b.volume >= 0 && b.close > 0);

  bars(real, f, venue) {
    const code = keyOf(real, venue);
    const v = this.of(code);
    if (v.none && venue === 'NXT') return { state: 'none', why: 'NXT에서는 거래하지 않는 종목이에요.' };
    if (f === 'day') return v.days.length ? ok([...v.days]) : this.want(`${code} day`, 1e12, () => this.load(code).then(() => v.days), [real]);
    if (!isIntraday(f)) { const g = this.frame(code, f); return g.state === 'ok' ? ok([...g.data]) : g; }
    const g = this.want(`${code} mins`, 1e12, (pri) => this.moreMins(code, 2, pri).then(() => true), [real], 0);
    if (g.state !== 'ok') return g;
    const M = this.real(code);
    return M.length ? ok(aggregate(M, code === real ? f : longOf(f))) : { state: 'none', why: '이 종목의 분봉 자료가 없어요.' };
  }
  // 실시간 통로가 없는 분봉(NXT, 통합, 또는 통로가 막힌 KRX)은 끝의 것을 가끔 새로 받아 이어 붙임
  tail(k) {
    const v = this.of(k);
    if (this.team || !v.mins.length || isUS(raw(k)) || !openFor(k) || (this.link.state === 'on' && k === this.main)) return;
    this.want(`${k} tail`, 12_000, async () => {
      const day = today(), m = Math.min(kst() % DAY / 60_000, openOf(dayFrame(k)) + sessionOf(dayFrame(k)));
      const time = `${String(Math.floor(m / 60)).padStart(2, '0')}${String(Math.floor(m % 60)).padStart(2, '0')}00`;
      const L = list((await ask('minutes', { ...ofKey(k), date: ymd(day), time }, 0.5)).output2).filter((r) => r.stck_bsop_date === ymd(day)).map(minute(day)).filter((b) => { const x = (b.time % DAY) / 60_000; return x >= openOf(dayFrame(k)) && x <= openOf(dayFrame(k)) + sessionOf(dayFrame(k)); }).sort((a, b) => a.time - b.time);
      if (L.length) v.mins = [...v.mins.filter((b) => b.time < L[0].time), ...L];
      return true;
    }, [raw(k)], 0.5);
  }
  steps = (f) => Math.max(1, Math.min(6, Math.ceil((390 / perDay(f)) * 40 / 120)));
  last(real, f, venue) {
    const code = keyOf(real, venue);
    const v = this.of(code);
    if (isIntraday(f) && code !== real) f = longOf(f);
    const { price, high, low } = v.quote;
    if (f === 'day') return v.days[v.days.length - 1] ?? null;
    if (isIntraday(f)) {
      this.tail(code);
      const M = v.mins;
      const b = M[M.length - 1];
      if (!b || b.volume < 0) return null;
      const slot = slotOf(f, b.time);
      let i = M.length - 1;
      while (i > 0 && M[i - 1].volume >= 0 && slotOf(f, M[i - 1].time) === slot) i--;
      return aggregate(M.slice(i), f)[0];
    }
    const g = this.frame(code, f);
    const b = g.state === 'ok' ? g.data[g.data.length - 1] : null;
    return b && price ? Object.assign(b, { close: price, high: Math.max(b.high, high, price), low: Math.min(b.low, low || price, price) }) : b;
  }
  async older(real, f, venue) {
    const code = keyOf(real, venue);
    const v = this.of(code);
    try {
      if (f === 'day') return (await this.moreDays(code)) ? [...v.days] : null;
      if (!isIntraday(f)) {
        const g = this.frame(code, f);
        if (g.state !== 'ok' || !g.data.length || f === 'year') return null;
        const add = (await this.span(code, f, g.data[0].time - DAY, 1)).filter((b) => b.time < g.data[0].time);
        g.data.unshift(...add);
        return add.length ? [...g.data] : null;
      }
      return (await this.moreMins(code, Math.min(3, isUS(code) || (this.team && !source.fill) ? this.steps(f) : Math.ceil(this.steps(f) / 2)), 0.6)) || !v.allMins ? aggregate(this.real(code), code === real ? f : longOf(f)) : null;
    } catch {
      return null; // 못 받으면 조금 뒤에 다시 부름
    }
  }
  shift = (code) => (isUS(code) ? 30 : 0);

  // ───────── 호가, 체결 ─────────
  book(real, venue) {
    const code = keyOf(real, venue);
    const v = this.of(code);
    const team = this.team?.bookOf(code);
    if (team) return team;
    const g = this.want(`${code} book`, isUS(code) || code !== real ? 3000 : this.link.state === 'on' && code === this.main ? 60_000 : 4000, async () => {
      if (isUS(code)) {
        const r = one((await ask('usBook', { ex: exchangeOf(code), code }, 0)).output2);
        v.book = { asks: rows(r, 'pask', 'vask'), bids: rows(r, 'pbid', 'vbid'), strength: v.strength };
      } else {
        const a = await ask('book', ofKey(code), 0);
        const r = one(a.output1);
        const vi = one(a.output2).vi_cls_code;
        if (vi && code === real) learn(code, { vi: vi !== 'N' });
        v.book = { asks: rows(r, 'askp', 'askp_rsqn'), bids: rows(r, 'bidp', 'bidp_rsqn'), strength: v.strength };
      }
      return true;
    }, [real]);
    if (v.book) { v.book.strength = v.strength; return ok(v.book); }
    return g.state === 'ok' ? { state: 'load' } : g;
  }
  prints(real, venue) {
    const code = keyOf(real, venue);
    const v = this.of(code), on = (this.link.state === 'on' && code === real && v.prints.length > 25) || (!!this.team?.has(code) && v.prints.length > 0); // 직접 받는 실시간은 KRX만 옴
    const g = this.want(`${code} prints`, isUS(code) ? 3000 : on ? 1e12 : 4000, async () => {
      const a = await ask(isUS(code) ? 'usPrints' : 'prints', { ...(isUS(code) && { ex: exchangeOf(code) }), ...ofKey(code) });
      const L = isUS(code) ? list(a.output2).slice(0, 40).map((r) => ({ time: hms(r.khms), price: n(r.last), qty: n(r.evol), power: n(r.vpow) })) : list(a.output).map((r) => ({ time: hms(r.stck_cntg_hour), price: n(r.stck_prpr), qty: n(r.cntg_vol), power: n(r.tday_rltv) }));
      if (L[0]?.power) v.strength = L[0].power;
      // 이 목록은 사려는 쪽인지 팔려는 쪽인지 알려 주지 않음
      if (!on) v.prints = L.map((x) => ({ id: ++this.pid, time: x.time, price: x.price, qty: x.qty, buy: null }));
      return true;
    }, [real]);
    return v.prints.length ? ok(v.prints) : g.state === 'ok' ? { state: 'none', why: '오늘 체결된 거래가 아직 없어요.' } : g;
  }

  // ───────── 누가 샀을까 ─────────
  flowRow = (r) => {
    const close = n(r.stck_clpr);
    const v = n(r.prdy_vrss);
    const none = r.frgn_ntby_tr_pbmn === '' || r.frgn_ntby_tr_pbmn == null;
    return {
      time: at(r.stck_bsop_date), pct: close - v ? (v / (close - v)) * 100 : 0, live: false,
      person: none ? null : eok(r.prsn_ntby_tr_pbmn), foreign: none ? null : eok(r.frgn_ntby_tr_pbmn), inst: none ? null : eok(r.orgn_ntby_tr_pbmn),
      ...(r.scrt_ntby_tr_pbmn != null && { parts: ['scrt', 'ivtr', 'fund', 'pe_fund', 'insu', 'bank'].map((k) => eok(r[`${k}_ntby_tr_pbmn`])) }),
    };
  };
  flows(code, p = 1) {
    if (isUS(code)) return { state: 'none', why: '미국 종목은 투자자별 자료가 없어요.' };
    return this.want(`${code} flows`, 60_000, async (pri) => {
      const L = list((await ask('investors', { code }, pri)).output).map(this.flowRow);
      const late = L[0]?.foreign == null && L[0]?.time === today();
      const g = late ? list((await ask('guess', { code }, pri).catch(() => null))?.output2)[0] : null;
      // 오늘 확정된 값은 장이 끝난 뒤에 나옴. 그 전에는 하루 다섯 번 나오는 어림값(주식 수)에 지금 가격을 곱함
      if (late && g) { const p = this.quote(code).price / 1e8; Object.assign(L[0], { foreign: n(g.frgn_fake_ntby_qty) * p, inst: n(g.orgn_fake_ntby_qty) * p, live: true }); }
      return L.filter((r) => r.foreign != null);
    }, [code], p);
  }
  flowsIn(code, from, to) {
    if (isUS(code)) return { state: 'none', why: '미국 종목은 투자자별 자료가 없어요.' };
    const [a, b] = [from - (from % DAY), to - (to % DAY)];
    const D = this.days(code).map((d) => d.time);
    const closed = D.filter((t) => t <= b && (t < today() || kst() % DAY > 15.75 * 3_600_000));
    const inside = D.filter((t) => t >= a && t <= b);
    const recent = this.flows(code, 0.4);
    const now = recent.state === 'ok' ? recent.data.filter((r) => r.live && r.time >= a && r.time <= b) : [];
    const end = closed[closed.length - 1];
    if (end == null || end < a) return recent.state === 'ok' ? ok(now) : recent;
    // 한 번에 30거래일씩 옴. 구간마다 새로 묻지 않게 날짜를 40일씩 자른 칸에 맞춰 물어봄 (한 칸은 많아야 29거래일)
    const span = 40 * DAY;
    const done = D.filter((t) => t < today() || kst() % DAY > 15.75 * 3_600_000);
    const ends = [...new Set(closed.filter((t) => t >= a).map((t) => Math.floor(t / span)))].slice(-6).map((k) => done.filter((t) => t < (k + 1) * span).at(-1));
    // 최근 30일은 이미 받은 것으로 먼저 보여 주고, 기관을 나눈 자세한 값은 뒤이어 채움
    const have = recent.state === 'ok' ? recent.data : [];
    const enough = inside.length > 0 && inside.every((t) => have.some((r) => r.time === t));
    const parts = ends.map((t) => this.want(`${code} parts ${t}`, t < today() ? 1e12 : 120_000, async (pri) => list((await ask('parts', { code, date: ymd(t) }, pri)).output2).map(this.flowRow), [code], enough ? 2 : 0.4));
    if (enough && parts.some((g) => g.state !== 'ok')) return ok(have.filter((r) => r.time >= a && r.time <= b));
    return this.join(parts, (L) => [...now, ...L.flat().filter((r) => r.time >= a && r.time <= b && inside.includes(r.time))].sort((x, y) => y.time - x.time));
  }
  join(L, f) {
    const bad = L.find((x) => x.state !== 'ok');
    return bad ? (bad) : ok(f(L.map((x) => (x).data)));
  }
  foreignRatio = (code) => this.of(code).foreign;
  program(code) {
    if (isUS(code)) return { state: 'none', why: '미국 종목은 프로그램매매 자료가 없어요.' };
    return this.want(`${code} program`, 30_000, async () => {
      const L = list((await ask('programDays', { code })).output);
      const t = list((await ask('program', { code }).catch(() => ({}))).output)[0] ?? L[0];
      if (!t) throw Error('프로그램매매 자료가 없어요.');
      return { rows: [['전체', n(t.whol_smtn_shnu_tr_pbmn) / 1e8, n(t.whol_smtn_seln_tr_pbmn) / 1e8]], by: '날짜', path: L.slice(0, 20).map((r) => [`${+r.stck_bsop_date.slice(4, 6)}.${r.stck_bsop_date.slice(6)}`, n(r.whol_smtn_ntby_tr_pbmn) / 1e8]).reverse() };
    }, [code]);
  }
  shorts(code) {
    if (isUS(code)) return { state: 'none', why: '미국 종목은 공매도 자료가 없어요.' };
    return this.want(`${code} shorts`, 600_000, async () => {
      const range = { code, from: ymd(today() - 45 * DAY), to: ymd(today()) };
      const [a, b] = await Promise.all([ask('shorts', range), ask('lend', range).catch(() => null)]);
      const L = list(a.output2).map((r) => ({ time: at(r.stck_bsop_date), qty: n(r.ssts_cntg_qty), amount: n(r.ssts_tr_pbmn) / 1e8, ratio: n(r.ssts_vol_rlim) }));
      if (L[0] && !L[0].qty && L[0].time === today()) L.shift(); // 오늘 것은 장이 끝난 뒤에 나옴
      if (!L.length) throw Error('공매도 자료가 없어요.');
      const lend = list(b?.output1)[0];
      return { rows: L, balance: null, balanceRatio: null, change: null, lend: lend ? n(lend.rmnd_stcn) : null, hot: false };
    }, [code]);
  }
  credit(code) {
    if (isUS(code)) return { state: 'none', why: '미국 종목은 신용거래 자료가 없어요.' };
    return this.want(`${code} credit`, 1_800_000, async () => {
      const L = list((await ask('credit', { code, date: ymd(today()) })).output);
      if (!L.length) throw Error('신용거래 자료가 없어요.');
      return { rows: L.map((r) => ({ time: at(r.deal_date), fresh: n(r.whol_loan_new_stcn), paid: n(r.whol_loan_rdmp_stcn), balance: n(r.whol_loan_rmnd_stcn), ratio: n(r.whol_loan_rmnd_rate), amount: n(r.whol_loan_rmnd_amt) / 1e4 })), lent: n(L[0].whol_stln_rmnd_stcn) };
    }, [code]);
  }

  // ───────── 소식과 이유 ─────────
  titles = async (code, day, p = 1, reach) => {
    if (isUS(code)) return [];
    const name = sym(code).name;
    const words = [name, ...sym(code).alias].map((w) => w.toLowerCase().replace(/\s/g, '')).filter((w) => w.length > 1);
    const L = list((await ask('news', { code, ...(day && { date: ymd(day) }) }, p)).output);
    const end = L[L.length - 1];
    reach?.(end && L.length > 20 ? at(end.data_dt) : 0);
    return L.flatMap((r) => {
      const title = r.hts_pbnt_titl_cntt.replace(/\s+/g, ' ').trim();
      const t = title.toLowerCase().replace(/\s/g, '');
      const codes = [1, 2, 3, 4, 5].map((i) => r[`iscd${i}`]).filter((c) => /^\d[0-9A-Z]{5}$/.test(c ?? ''));
      if (r.news_ofer_entp_code === 'F') return []; // 거래소 공시는 금융감독원 것과 같아서 원문이 있는 쪽만 씀
      if (NOISE.test(title) || !(words.some((w) => t.includes(w)) || (codes.length > 0 && codes.length < 4 && codes[0] === code && BIG.test(title)))) return [];
      return [{ id: r.cntt_usiq_srno, kind: '기사', title, source: r.dorg, when: r.data_dt === ymd(today()) ? `${r.data_tm.slice(0, 2)}:${r.data_tm.slice(2, 4)}` : `${+r.data_dt.slice(4, 6)}.${r.data_dt.slice(6)}`, text: '', codes: codes.length ? codes : [code], time: at(r.data_dt) + (+r.data_tm.slice(0, 2) * 60 + +r.data_tm.slice(2, 4)) * 60_000 }];
    });
  };
  papers = async (code, from, to) => {
    if (isUS(code) || sectorOf(code) === 'ETF') return [];
    const v = await ask('filings', { code, from: ymd(from), to: ymd(to) });
    return v.list.map((x) => ({ id: x.id, kind: '공시', title: x.title, source: x.who, when: `${+x.day.slice(4, 6)}.${x.day.slice(6)}`, text: '', codes: [code], url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${x.id}`, time: at(x.day) }));
  };
  news(code) {
    if (isUS(code)) return { state: 'none', why: '미국 종목 소식은 아직 받을 곳이 없어요.' };
    return this.want(`${code} news`, 90_000, async () => {
      const [a, b] = await Promise.all([this.titles(code, undefined, 1.5), this.papers(code, today() - 60 * DAY, today()).catch(() => [])]);
      const seen = new Set();
      const L = a.filter((x) => { const k = x.title.replace(/[^가-힣a-z0-9]/gi, '').slice(0, 14); return seen.has(k) ? false : (seen.add(k), true); }).slice(0, 14);
      const F = b.filter((x) => FILING.test(x.title)).slice(0, 10);
      return [...L, ...F].sort((x, y) => (y.time ?? 0) - (x.time ?? 0));
    }, [code]);
  }
  reports(code) {
    if (isUS(code) || sectorOf(code) === 'ETF') return { state: 'none', why: isUS(code) ? '미국 종목의 증권사 의견은 아직 받을 곳이 없어요.' : 'ETF는 증권사 목표가가 없어요.' };
    return this.want(`${code} reports`, 3_600_000, async () => {
      const L = list((await ask('opinions', { code, from: ymd(today() - 180 * DAY), to: ymd(today()) })).output).filter((r) => n(r.hts_goal_prc) > 0);
      const seen = new Set();
      return L.flatMap((r) => {
        if (seen.has(r.mbcr_name)) return []; // 증권사마다 가장 최근 것만
        seen.add(r.mbcr_name);
        const o = r.invt_opnn;
        return [{ house: r.mbcr_name, opinion: /sell|매도|축소|reduce|under/i.test(o) ? '매도' : /buy|매수|비중확대|over|outperform/i.test(o) ? '매수' : '중립', target: n(r.hts_goal_prc), day: `${+r.stck_bsop_date.slice(4, 6)}/${+r.stck_bsop_date.slice(6)}`, why: '', time: at(r.stck_bsop_date) }];
      });
    }, [code]);
  }

  // 큰 움직임이 있던 구간: 이 종목이 평소 움직이는 폭보다 훨씬 크게 움직인 며칠
  moves(code, ahead = false) {
    const v = this.of(code);
    const D = v.days.slice(-250);
    if (D.length < 30) return [];
    if (!v.moves || v.moves.of !== D[0]) v.moves = { of: D[0], list: this.find(code, D) };
    const L = v.moves.list;
    if (ahead) { if (L.length) this.reason(code, L[L.length - 1], 3); return L; }
    for (const m of [...L].reverse()) {
      const b = D.filter((d) => d.time <= m.to).at(-1);
      const i = D.findIndex((d) => d.time === m.from);
      if (b && i > 0) m.pct = (b.close / D[i - 1].close - 1) * 100;
      this.reason(code, m, m === L[L.length - 1] ? 1 : D[D.length - 85] && m.from >= D[D.length - 85].time ? 2 : 2.4);
    }
    return L;
  }
  find(code, D) {
    const r = D.map((d, i) => (i ? Math.log(d.close / D[i - 1].close) : 0));
    const sd = Math.sqrt(r.reduce((a, x) => a + x * x, 0) / r.length) || 0.02;
    const all = [];
    for (let a = 1; a < D.length; a++) for (let k = 0, sum = 0; k < 5 && a + k < D.length; k++) { sum += r[a + k]; const s = Math.abs(sum) / (sd * Math.sqrt(k + 1)); if (s > 2.1 && Math.abs(sum) > 0.035 && Math.sign(r[a]) === Math.sign(sum) && Math.sign(r[a + k]) === Math.sign(sum)) all.push({ a, b: a + k, s }); }
    // 최근 넉 달에서 넷, 그 전에서 넷. 옛날 봉을 더 받아도 최근 것은 그대로 남게 나눠 고름
    const out = [];
    const near = D.length - 85;
    for (const [lo, hi] of [[near, 1e9], [1, near]]) { let k = 0; for (const x of all.sort((p, q) => q.s - p.s)) if (k < 4 && x.a >= lo && x.a < hi && out.every((y) => x.a > y.b + 5 || x.b < y.a - 5)) { out.push(x); k++; } }
    return out.sort((p, q) => p.a - q.a).map((x) => ({ id: `${code}-${D[x.a].time}`, from: D[x.a].time, to: D[x.b].time, pct: (D[x.b].close / D[x.a - 1].close - 1) * 100, title: this.team && !source.fill ? '소식 준비 중' : '소식 찾는 중', proof: [] }));
  }
  asked = new Map();
  why(code, from, to) {
    const id = `${code}-${from}-${to}`;
    let m = this.asked.get(id);
    if (!m) this.asked.set(id, (m = { id, from, to, pct: 0, title: this.team && !source.fill ? '소식 준비 중' : '소식 찾는 중', proof: [] }));
    const D = this.of(code).days;
    const i = D.findIndex((d) => d.time >= from);
    const b = D.filter((d) => d.time <= to).at(-1);
    if (i > 0 && b) m.pct = (b.close / D[i - 1].close - 1) * 100;
    this.reason(code, m, 0);
    return m;
  }
  // 그 며칠 사이의 공시와 기사 제목에서 이유를 찾음. 제목만 옮기고, 이것 때문이라고 단정하지 않음
  reason(code, m, p) {
    if (this.team && !source.fill) return; // 공시와 기사는 백엔드에 아직 없음
    if (isUS(code)) { m.title = '소식 자료 없음'; return; }
    if (m.done) return;
    const g = this.want(`${code} why ${m.from} ${m.to}`, 1e12, async (pri) => {
      let oldest = 0;
      const early = p < 1 && m.from < m.to ? this.titles(code, m.from, pri).catch(() => []) : null; // 급할 때는 구간의 처음과 끝을 함께 물음
      const b = await this.titles(code, m.to, pri, (t) => { oldest = t; });
      const a = early ? await early : oldest > m.from ? await this.titles(code, m.from, pri).catch(() => []) : [];
      const seen = new Set();
      const up = m.pct > 0;
      const score = (x) => (BIG.test(x.title) ? 2 : 0) + (x.title.toLowerCase().includes(sym(code).name.toLowerCase()) ? 1 : 0) + ((up ? /급등|강세|상승|호실적|최대|상향|신고가|수주|체결/ : /급락|약세|하락|우려|부진|하향|쇼크|규제|악재/).test(x.title) ? 2 : 0) - ((up ? /급락|약세|하락|부진/ : /급등|강세|상승|호실적/).test(x.title) ? 2 : 0);
      const N = [...a, ...b].filter((x) => x.time >= m.from - DAY && x.time < m.to + DAY && !seen.has(x.title) && seen.add(x.title)).sort((p, q) => score(q) - score(p)).filter((x) => score(x) >= 3);
      return N;
    }, [code], p);
    const h = this.want(`${code} filed ${m.from} ${m.to}`, 1e12, async () => (await this.papers(code, m.from - DAY, m.to).catch(() => [])).filter((x) => FILING.test(x.title)), [code], p);
    const N = g.state === 'ok' ? g.data : [], F = h.state === 'ok' ? h.data : [], both = g.state !== 'load' && h.state !== 'load';
    const tidy = (s) => s.replace(/^(\[[^\]]*\]\s*)+|\([^)]*\)|["“”'‘’]/g, '').replace(/\.{2 }|…+/g, '…').replace(/\s+/g, ' ').replace(/^…|…$/g, '').trim();
    const heavy = (t) => (/보고서$/.test(t) ? 1 : /실적|매출액또는손익|영업이익/.test(t) ? 7 : /유상증자|합병|분할|단일판매|공급계약/.test(t) ? 6 : /자기주식|소각|시설투자|소송|풍문/.test(t) ? 4 : 1);
    const best = [...F.map((x) => ({ x, w: heavy(x.title) })), ...N.map((x, i) => ({ x, w: 5.5 - i * 0.1 }))].sort((a, b) => b.w - a.w);
    const top = best[0]?.x;
    if (g.state === 'ok' && h.state === 'ok') m.done = true;
    if (!top) { if (both) m.title = '맞는 소식 없음'; return; }
    const t = tidy(top.title);
    m.title = t.length > 18 ? `${t.slice(0, 17).trim()}…` : t;
    m.say = top.kind === '공시' ? `"${t}" 공시가 나온 때예요.` : `"${t}" 기사가 나온 때예요.`;
    m.more = '제목만 보고 찾은 소식이라, 이것 때문에 움직였는지는 확인되지 않았어요.';
    m.proof = [top, ...best.slice(1).map((b) => b.x)].slice(0, 3).map((x) => ({ kind: x.kind, title: tidy(x.title), url: x.url }));
  }

  // ───────── 업종, 시장 ─────────
  compare(code, from, to) {
    const f = (id) => {
      if (!id) return null;
      // 지수도 60일씩 자른 칸에 맞춰 물어서 다른 구간에도 다시 씀 (한 번에 50거래일까지 옴)
      const span = 60 * DAY;
      const S = [];
      let miss = false;
      for (let k = Math.floor((from - 12 * DAY) / span); k <= Math.floor(to / span); k++) {
        const g = this.want(`idx ${id} ${k}`, (k + 1) * span <= today() ? 1e12 : 60_000, async (pri) => {
          const args = { from: ymd(k * span), to: ymd(Math.min(today(), (k + 1) * span - DAY)) };
          const L = isUS(code) ? list((await ask('world', { kind: 'N', code: id, ...args }, pri)).output2) : list((await ask('indexDays', { code: id, ...args }, pri)).output2);
          return L.map((r) => ({ t: at(r.stck_bsop_date), v: n(r.bstp_nmix_prpr ?? r.ovrs_nmix_prpr) })).filter((x) => x.v).sort((x, y) => x.t - y.t);
        }, [code], 1.9);
        if (g.state === 'ok') S.push(...g.data); else miss = true;
      }
      if (miss) return null;
      const base = S.filter((x) => x.t < from).at(-1);
      const end = S.filter((x) => x.t <= to).at(-1);
      return base && end ? (end.v / base.v - 1) * 100 : null;
    };
    return isUS(code) ? { sector: null, market: f('COMP') } : { sector: f(sym(code).sectorCode ?? null), market: f(sym(code).board === '코스닥' ? '1001' : '0001') };
  }
  standing(code) {
    const s = sym(code);
    if (isUS(code) || !s.sectorCode) return null;
    const q = s.board === '코스닥';
    const g = this.want(`sectors ${q}`, 45_000, async () => list((await ask('sectors', { code: q ? '1001' : '0001', kind: q ? 'Q' : 'K' }, 1.9)).output2).map((r) => ({ id: r.bstp_cls_code, name: r.hts_kor_isnm, pct: n(r.bstp_nmix_prdy_ctrt) })));
    const [a, b] = ['value', 'rank'].map((k) => this.want(`${k} in ${s.sectorCode}`, 60_000, async () => list((await ask(k, { code: s.sectorCode, ...(k === 'rank' && { kind: '0' }) }, 1.9)).output).map((r) => r.mksc_shrn_iscd ?? r.stck_shrn_iscd)));
    if (g.state !== 'ok') return null;
    const L = g.data.filter((x) => (q ? /^10(0[69]|1\d|2\d|3\d)$/ : /^00(0[5-9]|1\d|2[0-9]|30)$/).test(x.id) && !/제조/.test(x.name)).sort((x, y) => y.pct - x.pct);
    const place = L.findIndex((x) => x.id === s.sectorCode) + 1;
    const mine = L[place - 1];
    if (!mine) return null;
    const pos = (x) => { const i = x.state === 'ok' ? x.data.indexOf(code) : -1; return i < 0 ? null : i + 1; };
    const [valueRank, rank] = [pos(a), pos(b)];
    const me = pctOf(this.quote(code));
    return { name: mine.name, sector: mine.pct, place, count: L.length, rank, valueRank, word: wordOf({ lead: ((valueRank ?? 99) <= 2 || (rank ?? 99) <= 2) && me >= mine.pct, place, sector: mine.pct, me }) };
  }
  // 국내 순위 한 줄. 받은 값은 화면에도 바로 씀
  rankRow = (r) => { const code = r.mksc_shrn_iscd ?? r.stck_shrn_iscd; learn(code, { name: r.hts_kor_isnm }); const q = this.of(code).quote; Object.assign(q, { price: n(r.stck_prpr), prev: n(r.stck_prpr) - n(r.prdy_vrss) * (/[45]/.test(r.prdy_vrss_sign) && n(r.prdy_vrss) > 0 ? -1 : 1), volume: n(r.acml_vol), ...(r.acml_tr_pbmn && { value: n(r.acml_tr_pbmn) }) }); return code; };
  // 같은 업종에서 거래대금이 많은 순서. 30위 안에 없는 종목은 맨 뒤에 붙임
  mates(code) {
    const s = sym(code);
    if (isUS(code) || !s.sectorCode) return { state: 'none', why: isUS(code) ? '미국 종목은 업종 자료가 아직 없어요.' : '이 종목은 업종 자료가 없어요.' };
    const g = this.want(`mates ${s.sectorCode}`, 30_000, async () => list((await ask('value', { code: s.sectorCode }, 1.4)).output).map(this.rankRow));
    return g.state === 'ok' ? (g.data.length ? ok(g.data.includes(code) ? g.data : [...g.data, code]) : { state: 'none', why: '같은 업종 자료가 아직 없어요.' }) : g;
  }
  about(code) {
    if (isUS(code)) return { state: 'none', why: '미국 회사 설명은 아직 받을 곳이 없어요.' };
    return this.want(`${code} about`, 86_400_000, async () => {
      const r = one((await ask('about', { code }, 1.6)).output);
      const day = [r.scts_mket_lstg_dt, r.kosdaq_mket_lstg_dt].filter((x) => /^[12]\d{7}$/.test(x ?? '')).sort()[0];
      return { industry: r.std_idst_clsf_cd_name || null, listed: day ? at(day) : null };
    });
  }
  ranking(kind, region) {
    return this.want(`ranking ${kind} ${region}`, 15_000, async () => {
      if (region === 'US') {
        const L = list((await (kind === '대금' ? ask('usValue', { ex: 'NAS' }, 0) : kind === '거래량' ? ask('usVolume', { ex: 'NAS' }, 0) : ask('usRank', { ex: 'NAS', kind: kind === '오름' ? '1' : '0' }, 0))).output2).slice(0, 30);
        return L.map((r) => { learn(r.symb, { name: r.name || r.ename, region: 'US', ex: 'NAS' }); const q = this.of(r.symb).quote; const p = n(r.last); const s = n(r.rate); if (p) Object.assign(q, { price: p, prev: p / (1 + s / 100), volume: n(r.tvol), value: n(r.tamt) }); return r.symb; });
      }
      const L = list((await (kind === '대금' ? ask('value', { code: '0000' }, 0) : kind === '거래량' ? ask('volume', { code: '0000' }, 0) : ask('rank', { code: '0000', kind: kind === '오름' ? '0' : '1' }, 0))).output);
      return L.map(this.rankRow);
    });
  }
  indexes() {
    const T = (v, d) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    const kr = (name, id) => { const g = this.want(`index ${id}`, open() ? 20_000 : 300_000, async () => one((await ask('index', { code: id }, 1.8)).output)); return g.state === 'ok' ? [{ name, value: T(n(g.data.bstp_nmix_prpr), 2), pct: n(g.data.bstp_nmix_prdy_ctrt) }] : []; };
    const world = ([name, kind, id, d]) => {
      const g = this.want(`world ${id}`, 60_000, async () => one((await ask('world', { kind, code: id, from: ymd(today() - 10 * DAY), to: ymd(today()) }, 1.8)).output1));
      if (g.state !== 'ok') return [];
      const v = n(g.data.ovrs_nmix_prpr);
      if (id === 'FX@KRW' && v) { this.rate = v; localStorage.setItem('draft4-usdkrw', String(v)); }
      return [{ name, value: kind === 'I' ? `${v.toFixed(2)}%` : T(v, d), pct: kind === 'I' ? null : n(g.data.prdy_ctrt) }];
    };
    const base = this.want('rate', 3_600_000, () => ask('rate'));
    return [...kr('코스피', '0001'), ...kr('코스닥', '1001'), ...world(WORLD[0]), ...world(WORLD[1]), ...(base.state === 'ok' ? [{ name: '기준금리', value: `${base.data.value.toFixed(2)}%`, pct: null }] : []), ...world(WORLD[2]), ...world(WORLD[3])];
  }
  usdkrw = () => this.rate || Number(localStorage.getItem('draft4-usdkrw')) || 1350;

  company(code) {
    if (isUS(code)) return { state: 'none', why: '미국 종목의 재무제표는 아직 연결하지 않았어요.' };
    if (sectorOf(code) === 'ETF') return { state: 'none', why: 'ETF는 재무제표 대신 따라가는 지수를 봐요.' };
    const full = code === this.main;
    const g = this.want(`${code} company ${full}`, 86_400_000, () => ask('company', { code, kind: full ? '1' : '0' }), [code]);
    return g.state === 'ok' ? ok({ ...g.data, avg: null }) : g;
  }

  phase = (code) => (!isUS(code) && after() ? '애프터마켓' : phaseOf(isUS(code) ? 'US' : 'KR'));
  trading = (code) => ['장중', '애프터마켓'].includes(this.phase(code));
  closedAt = (code) => lastClose(isUS(code) ? 'US' : 'KR');
  // 이 주기로 더 받을 옛날 봉이 없는지. 막 상장한 종목이면 금방 참이 됨
  whole(real, f, venue) {
    const code = keyOf(real, venue);
    const v = this.of(code);
    if (f === 'day') return v.allDays;
    if (isIntraday(f)) return v.allMins;
    const g = this.frame(code, f);
    return g.state === 'ok' && (!g.data.length || g.data[0].time > today() - ({ week: 720, month: 3100, year: 9900 }[f] - 45) * DAY);
  }

  // ───────── 연결 ─────────
  // 국내는 실시간 통로로, 미국은 몇 초마다 물어서 받음. 장중인데 한동안 아무것도 안 오면 지연
  status() {
    const us = isUS(this.main);
    const on = this.team ? this.team.state === 'on' : this.link.state === 'on';
    const shut = us ? this.phase(this.main) !== '장중' : !live();
    // 실시간 통로가 막혀 있거나(다른 곳에서 쓰는 중) 애프터마켓이면 3초마다 직접 물어봄(follow). 둘 가운데 하나라도 제때 오면 정상
    const quiet = Date.now() - (us ? this.heard ?? this.born : Math.max(this.heard ?? 0, this.beat, this.born));
    const word = shut ? '장 닫힘' : quiet > (us || !on ? 12_000 : 8_000) ? (us || on ? '지연' : '끊김') : '정상';
    return { name: this.team ? '팀 백엔드' : '한국투자증권', live: on && !shut, word, at: this.heard, delay: this.lag, note: this.team?.why || this.link.why || (word === '지연' ? '시세가 늦어지고 있어요. 받는 대로 바로 바꿀게요.' : shut ? '장이 닫혀 있어서 마지막 값이에요. 잔고는 예시예요.' : us ? '몇 초마다 새로 받아요. 시안이라 잔고는 예시이고 주문은 안 나가요.' : '실시간이에요. 시안이라 잔고는 예시이고 주문은 안 나가요.') };
  }
  born = Date.now();

  // 처음 화면에 필요한 것을 받고 나서 시작
  static async start(main, others, team) {
    const f = new KisFeed();
    if (team) team(f);
    leaving.add(() => { f.live?.close(); f.team?.close(); f.timers.forEach((t) => window.clearInterval(t)); });
    f.main = main;
    f.listen(main, others);
    if (source.fill) for (const k of ['대금', '거래량', '오름', '내림']) f.ranking(k, 'KR'); // 백엔드의 차트를 기다리는 동안 홈의 순위를 먼저 받음
    // 첫 화면은 세 번만 부르면 그릴 수 있음: 지금 값, 일봉 100개, 목록의 값
    const got = Promise.all([f.load(main), f.many(others.filter((c) => !isUS(c)).slice(0, 30), 0)]);
    if (team) await got.catch(() => {}); else await got; // 백엔드의 시세가 안 와도 계좌는 볼 수 있게 화면은 엶. 시세 자리에는 오류와 다시 시도가 나옴
    void f.many(others.filter(isUS).slice(0, 6), 2).catch(() => {});
    // 휴장일은 한국투자증권이 알려 주는 것으로 맞춤
    void ask('holiday', { date: ymd(today()) }, 3).then((a) => learnDays(Object.fromEntries(list(a.output).map((r) => [r.bass_dt, r.opnd_yn === 'Y']))), () => {});
    return f;
  }
  // 며칠 전의 종가. 가상 계좌를 처음 만들 때 씀
  async closeAgo(code, back) {
    const v = this.of(code);
    if (!v.days.length) await this.moreDays(code, 1);
    return v.days[Math.max(0, v.days.length - 1 - back)]?.close ?? 0;
  }
  // 비슷한 때 찾기와 큰 움직임 찾기에 쓸 만큼 뒤에서 더 받아 둠
  async deepen(code, count = this.team ? 240 : 480) {
    const v = this.of(code);
    // 다른 봉을 눌렀을 때 바로 뜨게 먼저 받아 둠. 백엔드만 쓸 때는 느려서 맨 뒤에 함
    if (source.fill && !isUS(code) && code === this.main) { await this.loading.get(code)?.catch(() => {}); if (code !== this.main) return; this.want(`${code} mins`, 1e12, (pri) => this.moreMins(code, 2, pri).then(() => true), [code], 0.7); this.frame(code, 'week', 0.7); this.frame(code, 'month', 0.7); }
    try {
      for (let i = 0; i < 5 && !v.allDays && v.days.length < count && code === this.main; i++) { await this.moreDays(code, v.days.length < 200 ? 0.5 : v.days.length < 300 ? 1.7 : 3); if (i === 0) this.tell([code]); }
    } catch { /* 종목을 바꿨거나 끊김. 차트를 왼쪽으로 끌면 다시 받음 */ }
    this.tell([code]);
    if (code !== this.main) return;
    // 다른 봉을 눌렀을 때 바로 뜨게 한가할 때 미리 받아 둠
    this.want(`${code} mins`, 1e12, (pri) => this.moreMins(code, 2, pri).then(() => true), [code], 3);
    this.frame(code, 'week', 3);
    this.frame(code, 'month', 3);
    // 목록의 다른 종목도 누르면 바로 보이게, 투자자와 가장 최근 이유를 미리 받아 둠
    for (const c of this.others.slice(0, 12)) if (!isUS(c) && this.of(c).days.length) { this.flows(c, 3); this.moves(c, true); }
  }
  // 목록에 보이는 줄의 값과 작은 그래프. 처음 보는 종목도 받아 오고, 지나간 줄의 것은 줄에서 뺌
  peek(codes, hot = false) {
    const L = codes.filter((c) => !sym(c).demo).slice(0, 45);
    const no = L.filter((c) => !this.of(c).quote.price);
    const kr = no.filter((c) => !isUS(c));
    if (kr.length) this.want(`peek ${kr.join('.')}`, 60_000, () => this.many(kr, 0), kr);
    for (const c of no.filter(isUS).slice(0, 8)) this.want(`peek ${c}`, 60_000, () => this.usQuote(c, 1), [c]);
    const keep = new Set([...L, ...this.others.slice(0, 24)]);
    drop((j) => j.spark && j.pri.p >= 1 && !keep.has(j.args.code));
    for (const c of L) this.spark(c, hot ? 1.05 : 2.2); // 방금 찾았거나 펼친 목록은 앞 순서로
  }
  // 목록의 작은 그래프에 쓸 일봉. 급하지 않아서 맨 뒤에 섬
  spark = (code, p = 2.5) => { const v = this.of(code); if (!v.days.length) this.want(`${code} spark`, 1e12, (pri) => { pri.spark = true; return this.moreDays(code, pri); }, [code], p); };

  follow(main, others) {
    if (this.main !== main) { const old = this.main; drop((j) => j.args.code === old && j.pri.p > 0 && !j.spark); }
    const fresh = source.fill && this.main !== main && !isUS(main); // 목록에서 내 키로 받은 값을 백엔드의 값으로 바꿈
    if (this.main !== main) this.hour = null;
    this.main = main;
    if (fresh && this.of(main).mini) void this.swap(main);
    if (fresh || !this.of(main).quote.high52) void this.detail(main, 1.2).then(() => this.tell([main]), () => {});
    this.others = [...new Set(others)].filter((c) => c !== main && !sym(c).demo);
    for (const c of this.others.slice(0, 24)) this.spark(c);
    this.listen(main, this.others);
    if (this.timers.length) return;
    // 실시간이 끊겼거나 미국 종목일 때를 위해 가끔 직접 물어봄. 화면이 가려져 있으면 쉼
    const every = (ms, f) => this.timers.push(window.setInterval(() => { if (!document.hidden) void Promise.resolve(f()).catch(() => {}); }, ms));
    every(3000, () => (isUS(this.main) ? this.usQuote(this.main, 0) : this.team ? (live() && !this.team.has(this.team.key) ? this.detail(this.main, 0).then(() => this.tell([this.main])) : null) : (this.link.state !== 'on' && open()) || after() ? this.detail(this.main, 0).then(() => this.tell([this.main])) : null));
    if (this.team) { every(30_000, () => (live() ? this.many(this.others.slice(0, 20), 2) : null)); every(20_000, () => (live() ? this.detail(this.main, 2) : null)); return; }
    every(20_000, () => (open() && this.link.state !== 'on' ? this.many(this.others.filter((c) => !isUS(c)).slice(0, 30), 2) : null));
    every(30_000, () => this.many(this.others.filter(isUS).slice(0, 6), 3));
    every(60_000, () => (open() ? this.detail(this.main, 2) : null));
  }
  listen(main, others) {
    if (this.team) return; // 실시간은 team.js가 받음
    const kr = [...new Set(others)].filter((c) => c !== main && !isUS(c) && !sym(c).demo).slice(0, 36);
    const url = `/local/market/live?${new URLSearchParams({ main: isUS(main) ? '' : main, codes: kr.join('.') })}`;
    if (this.live?.url.endsWith(url)) return;
    this.live?.close();
    const es = (this.live = new EventSource(url));
    es.onmessage = (e) => { if (this.live === es) this.hear(JSON.parse(e.data)); };
    es.onerror = () => { if (this.live === es) this.link = { state: 'off', why: '실시간 연결을 다시 잇는 중이에요.' }; };
  }
  onChange(fn) {
    this.subs.add(fn);
    return () => void this.subs.delete(fn);
  }

  hear(m) {
    if (m.s) { this.link = { state: m.s, why: m.s === 'on' ? '' : m.why ?? '' }; if (m.s === 'on') this.beat = Date.now(); return; }
    this.beat = Date.now();
    const hit = new Set();
    for (const [code, time, price, o, h, l, qty, vol, value, power, side] of (m.t ?? [])) {
      const v = this.of(code);
      Object.assign(v.quote, { price, open: o, high: h, low: l, volume: vol, value });
      this.touchDay(code);
      hit.add(code);
      if (code !== this.main) continue;
      this.heard = Date.now();
      v.strength = power || v.strength;
      v.prints = [{ id: ++this.pid, time: hms(time), price, qty, buy: side === '1' ? true : side === '5' ? false : null }, ...v.prints.slice(0, 59)];
      const t = today() + Math.min(OPEN + SESSION, +time.slice(0, 2) * 60 + +time.slice(2, 4)) * 60_000;
      const last = v.mins[v.mins.length - 1];
      if (last && last.volume >= 0) { if (t > last.time) v.mins.push({ time: t, open: price, high: price, low: price, close: price, volume: qty }); else if (t === last.time) v.mins[v.mins.length - 1] = { ...last, close: price, high: Math.max(last.high, price), low: Math.min(last.low, price), volume: last.volume + qty }; }
    }
    for (const [code, b] of Object.entries(m.b ?? {})) {
      const v = this.of(code);
      const f = (L) => L.filter((x) => x[0] > 0).map(([price, qty]) => ({ price, qty }));
      v.book = { asks: f(b.asks), bids: f(b.bids), strength: v.strength };
      hit.add(code);
      this.hear1(code);
      // 시간 구분이 바뀌면(VI가 걸리거나 풀리면) 지금 상태를 바로 다시 물어봄
      if (code === this.main && b.hour != null && b.hour !== this.hour) { if (this.hour != null) void this.detail(code, 0).then(() => this.tell([code]), () => {}); this.hour = b.hour; }
    }
    if (hit.size) this.tell([...hit]);
  }
}

const rows = (r, p, q) => Array.from({ length: 10 }, (_, i) => ({ price: n(r[`${p}${i + 1}`]), qty: n(r[`${q}${i + 1}`]) })).filter((x) => x.price > 0);
export { PARTS };
