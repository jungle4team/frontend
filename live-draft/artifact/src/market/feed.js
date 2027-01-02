// 팀 백엔드(Spring)의 시세. 화면이 쓰는 값은 모두 여기서만 옴. 백엔드에 없는 자료는 지어내지 않고 'none'으로 답함.
// REST: docs/market-rest.md, 실시간: docs/market-websocket.md, 종목 목록: docs/stocks.md (jungle4team/backend #45)
import { aggregate, isIntraday, longOf, slotOf, timeOf } from '../chart/frames.js';
import { isOpenDay, lastClose, learnDays, phaseOf } from './calendar.js';
import { learn, sym } from './symbols.js';
import { tickOf } from './rules.js';

const DAY = 86_400_000;
const kst = () => Date.now() + 9 * 3_600_000;
export const today = () => { const t = kst(); return t - (t % DAY); }; // 한국의 오늘을 UTC 칸에 적은 값
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const ok = (data) => ({ state: 'ok', data });
const good = (b) => b.open > 0 && b.close > 0 && Number.isFinite(b.time);
const minutes = () => (kst() % DAY) / 60_000;
/* NXT 애프터마켓(15:40~20:00)과 NXT가 열려 있는 시간 */
const after = () => isOpenDay(today()) && minutes() >= 940 && minutes() < 1200;
const live = () => isOpenDay(today()) && minutes() >= 480 && minutes() < 1200;
// 같은 종목도 거래소마다 값이 달라서 따로 둠. 열쇠는 '005930', '005930@NX', '005930@UN'
const VENUE = { NX: 'NXT', UN: 'INTEGRATED' }, MARK = { NXT: 'NX', '통합': 'UN' };
export const keyOf = (code, venue) => (MARK[venue] ? `${code}@${MARK[venue]}` : code);
const partOf = (k) => { const [code, m] = k.split('@'); return { code, venue: VENUE[m] ?? 'KRX' }; };
const EMPTY = { price: 0, prev: 0, open: 0, high: 0, low: 0, volume: 0, high52: 0, low52: 0 };
const NO_BOOK = { WAITING: '호가를 기다리고 있어요.', STALE: '호가가 늦어지고 있어요.', NO_CAPACITY: '지금은 호가를 더 받을 자리가 없어요.', REJECTED: '한국투자증권이 호가 구독을 받지 않았어요.', TIMED_OUT: '호가가 오지 않았어요.' };

/* 종목 마스터 전체. 한 번에 100건까지라 시장마다 나눠 받음 */
export async function master() {
  const page = async (market, offset) => {
    const r = await fetch(`/api/stocks?market=${market}&limit=100&offset=${offset}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw Error(r.status === 503 ? '백엔드가 종목 목록을 아직 만들고 있어요. 잠시 뒤에 다시 시도해 주세요.' : '백엔드에서 종목 목록을 받지 못했어요.');
    return (await r.json()).data ?? [];
  };
  const all = await Promise.all(['KOSPI', 'KOSDAQ'].map(async (market) => {
    const out = [];
    for (let at = 0; ; at += 600) {
      const L = await Promise.all(Array.from({ length: 6 }, (_, i) => page(market, at + i * 100)));
      out.push(...L.flat());
      if (L.at(-1).length < 100) return out;
    }
  }));
  const rows = all.flat();
  if (!rows.length) throw Error('백엔드의 종목 목록이 비어 있어요.');
  return rows;
}

const NONE = { none: true };
export class Feed {
  all = new Map();
  box = new Map(); // 물어본 자료. { got, at, busy }
  subs = new Set();
  main = '005930';
  others = [];
  turn = 0; // 목록에서 다음에 물을 자리
  timers = [];
  heard = null; // 보고 있는 종목의 값을 마지막으로 받은 시각
  born = Date.now();
  why = ''; // 마지막 요청이 안 된 까닭
  quiet = 0; // 이때까지는 새로 묻지 않음

  of(k) {
    let v = this.all.get(k);
    if (!v) this.all.set(k, (v = { quote: { ...EMPTY }, days: [], allDays: false, mins: [], allMins: false, prints: [], book: null, strength: null, moves: null }));
    return v;
  }
  tell(codes) { this.subs.forEach((f) => f(codes)); }
  onChange(fn) { this.subs.add(fn); return () => void this.subs.delete(fn); }

  // ───────── REST. 한꺼번에 셋까지, 급한 것(p가 작은 것)부터. 안 되면 null을 주고 까닭을 why에 남김 ─────────
  busy = 0;
  line = [];
  async get(path, p = 1, gone = null) { // gone: 백엔드에 그 자료가 없을 때(404, 400) 줄 것
    if (Date.now() < this.quiet) return null;
    if (this.busy >= 3) await new Promise((go) => { this.line.push({ go, p }); this.line.sort((a, b) => a.p - b.p); });
    this.busy++;
    try {
      const r = await fetch(path, { signal: AbortSignal.timeout(15000) });
      if (r.ok) { this.why = ''; return (await r.json()).data ?? null; }
      if (r.status === 404 || r.status === 400) return gone;
      this.why = r.status === 401 ? '백엔드에 로그인해야 해요.' : r.status === 503 ? '백엔드가 지금 시세를 줄 수 없어요. 1분쯤 뒤에 다시 불러와 주세요.' : '백엔드가 시세를 받지 못했어요.';
    } catch { this.why = '백엔드가 답하지 않아요.'; } finally { this.busy--; this.line.shift()?.go(); }
    this.quiet = Date.now() + 3000;
    return null;
  }
  /* 가진 것을 바로 주고, 오래됐으면 뒤에서 새로 받아 알림. load가 null을 주면 실패 */
  want(key, ttl, load, codes = [this.main]) {
    let c = this.box.get(key);
    if (!c) this.box.set(key, (c = { got: { state: 'load' }, at: -1e12, busy: false }));
    if (!c.busy && !this.held && Date.now() - c.at > (c.got.state === 'fail' ? 15_000 : ttl)) {
      c.busy = true;
      load().then((d) => { if (d === NONE) { c.got = { state: 'none', why: '백엔드에 이 자료가 없어요.' }; return; } if (d == null) throw Error(this.why || '백엔드에 이 자료가 없어요.'); c.got = ok(d); })
        .catch((e) => { if (c.got.state !== 'ok') c.got = { state: 'fail', why: e.message }; })
        .finally(() => { c.busy = false; c.at = Date.now(); this.tell(codes); });
    }
    return c.got;
  }
  /* 차트에서 구간을 끄는 동안은 새로 묻지 않음 */
  held = false;
  hold(on) { this.held = on; }
  retry() { this.quiet = 0; for (const c of this.box.values()) if (c.got.state !== 'ok') c.at = -1e12; }

  // ───────── 현재가 ─────────
  quote = (code, venue) => { const k = keyOf(code, venue); if (k !== code) this.want(`${k} price`, live() ? 5000 : 60_000, () => this.detail(k, 0), [code]); return this.of(k).quote; };
  ready = (code) => this.of(code).quote.price > 0;
  async detail(k, p = 1) {
    const { code, venue } = partOf(k), r = await this.get(`/api/stocks/${code}/quotes?venue=${venue}`, p), v = this.of(k);
    if (!r?.price) { if (venue === 'NXT' && !this.why) v.none = true; return null; }
    const step = tickOf(code, r.price), prev = r.changePercent == null ? v.quote.prev : Math.round(r.price / (1 + r.changePercent / 100) / step) * step;
    v.none = false;
    Object.assign(v.quote, { venue: r.venue ?? venue, tradingDay: r.tradingDay, tickTime: null });
    Object.assign(v.quote, { price: r.price, prev, open: r.open ?? r.price, high: r.high ?? r.price, low: r.low ?? r.price, volume: r.volume ?? 0, cap: r.marketCapKrw, industry: r.industryName, top: r.upperLimitPrice ?? undefined, floor: r.lowerLimitPrice ?? undefined,
      high52: r.week52High ?? 0, low52: r.week52Low ?? 0, high52At: r.week52HighDate, low52At: r.week52LowDate, from52High: r.changeFrom52WeekHighPct, from52Low: r.changeFrom52WeekLowPct, halted: r.temporarilyHalted, managed: r.managed, at: r.fetchedAt });
    if (k === code) learn(code, { warn: { CAUTION: '투자주의', WARNING: '투자경고', RISK: '투자위험' }[r.marketWarning] ?? (r.managed ? '관리종목' : undefined), blocked: r.temporarilyHalted ? '지금은 거래가 멈춘 종목이에요.' : undefined });
    if (code === this.main) this.heard = Date.now();
    this.touchDay(k);
    return true;
  }
  many = async (codes, p = 1) => { await Promise.all(codes.map((c) => this.detail(c, p))); this.tell(codes); };
  /* 오늘 봉을 지금 값에 맞춤 */
  touchDay(k) {
    const { days, quote: q } = this.of(k), d = days.at(-1);
    if (!d || !q.price) return;
    if (d.time === today()) Object.assign(d, { close: q.price, high: Math.max(d.high, q.high, q.price), low: Math.min(d.low, q.low || q.price, q.price), volume: Math.max(d.volume, q.volume) });
    else if (q.volume && isOpenDay(today()) && minutes() >= 540) days.push({ time: today(), open: q.open || q.price, high: q.high || q.price, low: q.low || q.price, close: q.price, volume: q.volume });
  }

  // ───────── 봉. 일봉과 주봉은 REST, 분봉은 실시간 연결로 오늘 것만. 월봉은 일봉을 달마다 묶음 ─────────
  async candles(k, period, from, to, p = 1) {
    const { code, venue } = partOf(k), v = await this.get(`/api/stocks/${code}/candles?${new URLSearchParams({ venue, period, basis: 'ADJUSTED', from: iso(from), to: iso(to) })}`, p);
    return v?.candles?.map((c) => ({ time: Date.parse(c.tradingDay), open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume })).filter(good).sort((a, b) => a.time - b.time) ?? null;
  }
  going = new Map();
  once(key, f) { let w = this.going.get(key); if (!w) this.going.set(key, (w = f().finally(() => this.going.delete(key)))); return w; }
  days = (code) => this.of(code).days;
  /* 앞쪽 일봉을 더 받음. 받았으면 true, 더 없으면 false, 못 받았으면 null */
  moreDays = (k, p = 1, span = 145) => this.once(`days ${k}`, async () => {
    const v = this.of(k); if (v.allDays) return false;
    const to = v.days.length ? v.days[0].time - DAY : today(), add = await this.candles(k, 'DAILY', to - span * DAY, to, p);
    if (!add) return null;
    if (!add.length) v.allDays = true;
    v.days = [...add, ...v.days]; v.moves = null; this.touchDay(k);
    return add.length > 0;
  });
  load(code, p = 0) {
    const v = this.of(code);
    // 목록에서 미리 받아 둔 현재가가 오래됐으면 화면은 바로 열고 뒤에서 새로 받음
    if (live() && v.quote.price && Date.now() - (Date.parse(v.quote.at) || 0) > 15_000) void this.once(`fresh ${code}`, () => this.detail(code, p).then(() => this.tell([code])));
    if (v.days.length && v.quote.price) return Promise.resolve();
    return this.once(`load ${code}`, async () => {
      await Promise.all([v.quote.price ? null : this.detail(code, p), v.days.length ? null : this.moreDays(code, p)]);
      this.tell([code]);
      if (!v.quote.price && !v.days.length) throw Error(this.why || '백엔드에 이 종목의 시세가 없어요.');
    });
  }
  frame = (k, f) => this.want(`${k} ${f}`, 5 * 60_000, () => this.span(k, f, today(), 0), [partOf(k).code]);
  async span(k, f, to, p) {
    const L = f === 'week' ? await this.candles(k, 'WEEKLY', to - 720 * DAY, to, p) : await this.candles(k, 'DAILY', to - 730 * DAY, to, p);
    if (!L) return null;
    return f === 'month' ? aggregate(L, 'month') : [...new Map(L.map((b) => [slotOf(f, b.time), { ...b, time: timeOf(f, slotOf(f, b.time)) }])).values()];
  }
  bars(code, f, venue) {
    const k = keyOf(code, venue), v = this.of(k);
    if (v.none && venue === 'NXT') return { state: 'none', why: 'NXT에서는 거래하지 않는 종목이에요.' };
    if (f === 'year') return { state: 'none', why: '년봉은 백엔드에 아직 없어요.' };
    if (f === 'day') return v.days.length ? ok([...v.days]) : this.want(`${k} day`, 1e12, async () => ((await this.moreDays(k, 0)) == null ? null : true), [code]).state === 'ok' ? { state: 'none', why: '이 종목의 일봉이 없어요.' } : this.box.get(`${k} day`).got;
    if (!isIntraday(f)) { const g = this.frame(k, f); return g.state === 'ok' ? ok([...g.data]) : g; }
    const g = this.want(`${k} mins`, 1e12, () => this.minutes(k), [code]);
    if (g.state !== 'ok') return g;
    return v.mins.length ? ok(aggregate(v.mins, k === code ? f : longOf(f))) : { state: 'none', why: this.link.state === 'on' ? '오늘 분봉이 아직 없어요. 지난 날의 분봉은 백엔드에 아직 없어요.' : '실시간 연결이 되면 오늘 분봉이 나와요.' };
  }
  last(code, f, venue) {
    const k = keyOf(code, venue), v = this.of(k), { price, high, low } = v.quote;
    if (f === 'day') return v.days.at(-1) ?? null;
    if (isIntraday(f)) {
      if (k !== code) f = longOf(f);
      const M = v.mins, slot = M.length && slotOf(f, M.at(-1).time); let i = M.length - 1;
      while (i > 0 && slotOf(f, M[i - 1].time) === slot) i--;
      return M.length ? aggregate(M.slice(i), f)[0] : null;
    }
    const g = this.box.get(`${k} ${f}`)?.got, b = g?.state === 'ok' ? g.data.at(-1) : null;
    return b && price ? Object.assign(b, { close: price, high: Math.max(b.high, high, price), low: Math.min(b.low, low || price, price) }) : b;
  }
  async older(code, f, venue) {
    const k = keyOf(code, venue), v = this.of(k);
    if (f === 'day') return (await this.moreDays(k)) ? [...v.days] : null;
    if (isIntraday(f)) return (await this.minutes(k)) && v.mins.length ? aggregate(v.mins, k === code ? f : longOf(f)) : null;
    const g = this.box.get(`${k} ${f}`)?.got;
    if (g?.state !== 'ok' || !g.data.length) return null;
    const add = (await this.span(k, f, g.data[0].time - DAY, 1))?.filter((b) => b.time < g.data[0].time) ?? [];
    g.data.unshift(...add);
    return add.length ? [...g.data] : null;
  }
  /* 이 주기로 더 받을 옛날 봉이 없는지 */
  whole(code, f, venue) {
    const v = this.of(keyOf(code, venue));
    return f === 'day' ? v.allDays : isIntraday(f) ? v.allMins : false;
  }

  // ───────── 백엔드가 주는 그 밖의 자료 ─────────
  /* 투자자별 순매수 수량(주). 최근 1, 5, 20거래일의 합계만 줌. 통합은 없어서 KRX로 물음 */
  flows(code, venue) { const v = venue === 'NXT' ? 'NXT' : 'KRX'; return this.want(`${code} flows ${v}`, 10 * 60_000, () => this.get(`/api/stocks/${code}/investor-flow?venue=${v}`, 1.5, NONE), [code]); }
  /* 같은 업종인지 백엔드가 확인한 종목의 등락률. 견줄 후보(넷까지)는 마스터의 섹터가 같은 것 */
  peers(code, mates) { return mates.length ? this.want(`${code} peers ${mates}`, 5 * 60_000, () => this.get(`/api/stocks/${code}/industry-comparison?venue=KRX&peers=${mates.join(',')}`, 2, NONE), [code]) : { state: 'none', why: '견줄 종목이 없어요.' }; }
  vi(code) { return this.want(`${code} vi`, live() ? 30_000 : 30 * 60_000, async () => { const r = await this.get(`/api/stocks/${code}/vi-status?venue=KRX`, 1.5, NONE); if (r && r !== NONE) learn(code, { vi: r.active === true }); return r; }, [code]); }

  // ───────── 크게 움직인 날. 백엔드의 일봉으로 계산함 ─────────
  moves(code) {
    const v = this.of(code), D = v.days.slice(-250);
    if (D.length < 30) return [];
    if (v.moves?.of !== D[0]) v.moves = { of: D[0], list: this.find(code, D) };
    for (const m of v.moves.list) this.measure(m, D);
    return v.moves.list;
  }
  measure(m, D) { const b = D.filter((d) => d.time <= m.to).at(-1), i = D.findIndex((d) => d.time >= m.from); if (b && i > 0) m.pct = (b.close / D[i - 1].close - 1) * 100; return m; }
  find(code, D) {
    const r = D.map((d, i) => (i ? Math.log(d.close / D[i - 1].close) : 0)), sd = Math.sqrt(r.reduce((a, x) => a + x * x, 0) / r.length) || 0.02, all = [];
    for (let a = 1; a < D.length; a++) for (let k = 0, sum = 0; k < 5 && a + k < D.length; k++) { sum += r[a + k]; const s = Math.abs(sum) / (sd * Math.sqrt(k + 1)); if (s > 2.1 && Math.abs(sum) > 0.035 && Math.sign(r[a]) === Math.sign(sum) && Math.sign(r[a + k]) === Math.sign(sum)) all.push({ a, b: a + k, s }); }
    // 최근 넉 달에서 넷, 그 전에서 넷. 옛날 봉을 더 받아도 최근 것은 그대로 남게 나눠 고름
    const out = [], near = D.length - 85;
    for (const [lo, hi] of [[near, 1e9], [1, near]]) { let k = 0; for (const x of all.sort((p, q) => q.s - p.s)) if (k < 4 && x.a >= lo && x.a < hi && out.every((y) => x.a > y.b + 5 || x.b < y.a - 5)) { out.push(x); k++; } }
    return out.sort((p, q) => p.a - q.a).map((x) => ({ id: `${code}-${D[x.a].time}`, from: D[x.a].time, to: D[x.b].time, pct: 0 }));
  }
  picked = new Map();
  /* 사람이 끌어서 고른 구간 */
  span2(code, from, to) { const id = `${code}-${from}-${to}`; let m = this.picked.get(id); if (!m) this.picked.set(id, (m = { id, from, to, pct: 0 })); return this.measure(m, this.of(code).days); }

  // ───────── 실시간. 보고 있는 종목 하나만 구독함 ─────────
  key = ''; // 구독하는 '종목@거래소'
  link = { state: 'off' }; // off, wait(구독하는 중), on, none(백엔드가 이 종목을 못 줌), login(로그인이 끝남)
  bookState = 'WAITING';
  tradeState = ''; // 체결 채널: FRESH, STALE(체결이 뜸함), RECOVERING, UNAVAILABLE. ''는 아직 모름
  revision = 0;
  fails = 0;
  pages = 0;
  pid = 0;
  look(code, venue) {
    const k = keyOf(code, venue);
    if (this.key === k) return;
    this.key = k; this.bookState = 'WAITING'; this.tradeState = '';
    if (this.ws?.readyState === 1) this.subscribe(); else this.open();
  }
  subscribe() {
    const { code, venue } = partOf(this.key);
    this.link.state = 'wait'; this.revision = 0; this.bookState = 'WAITING'; this.tradeState = '';
    this.ws.send(JSON.stringify({ type: 'subscribe', symbol: code, venue }));
  }
  open() {
    if (this.ws || this.link.state === 'login') return;
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/market`));
    ws.onopen = () => { this.fails = 0; if (this.key) this.subscribe(); };
    ws.onmessage = (e) => { try { this.read(JSON.parse(e.data)); } catch { /* 모양이 다른 글은 버림 */ } };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null; this.link.state = e.code === 1008 ? 'login' : 'off'; this.bookState = 'WAITING'; this.tradeState = ''; this.tellKey();
      if (this.link.state !== 'login') this.later = setTimeout(() => this.open(), Math.min(30_000, 1000 * 2 ** this.fails++));
    };
  }
  close() { clearTimeout(this.later); this.timers.forEach((t) => clearInterval(t)); const ws = this.ws; this.ws = null; ws?.close(); }
  tellKey() { if (this.key) this.tell([partOf(this.key).code]); }
  read(m) {
    if (m.type === 'error') { if (m.data?.code === 'SUBSCRIPTION_UNAVAILABLE') { this.link.state = 'none'; this.tellKey(); } return; }
    // 지금 구독에서 온 것만 받음. 종목이나 거래소를 바꾸기 전에 보낸 것은 버림
    const p = partOf(this.key); if (m.market?.symbol !== p.code || m.market?.venue !== p.venue || (m.type !== 'subscribed' && m.revision !== this.revision)) return;
    const v = this.of(this.key), d = m.data ?? {};
    if (m.type === 'subscribed') { this.revision = m.revision; this.link.state = 'on'; if (d.latestTrade?.tick) this.trade(v, d.latestTrade.tick, false, m.tradingDay); }
    else if (m.type === 'status') { this.bookState = d.book ?? 'WAITING'; this.tradeState = d.trade ?? ''; }
    else if (m.type === 'gap') this.tradeState = 'RECOVERING'; // 체결을 놓친 것을 서버가 알아챔. 새 체결을 받으면 status로 알려 줌
    else if (m.type === 'trade') this.trade(v, d.tick, true, m.tradingDay);
    else if (m.type === 'book') { const L = (x) => (x ?? []).filter((r) => r.price > 0).map((r) => ({ price: r.price, qty: r.quantity })); v.book = { asks: L(d.book.asks), bids: L(d.book.bids), strength: v.strength }; this.bookState = 'READY'; }
    else if (m.type === 'history') { this.addMins(v, m.tradingDay, d.candles); this.pages++; }
    else if (m.type === 'candle') this.addMins(v, m.tradingDay, [d.candle]);
    else return;
    this.heard = Date.now();
    this.tellKey();
  }
  trade(v, t, add, day) {
    if (!(t?.price > 0)) return;
    const q = v.quote;
    q.tickTime = t.time;
    q.tradingDay = day;
    q.venue = partOf(this.key).venue;
    Object.assign(q, { price: t.price, high: Math.max(q.high || 0, t.price), low: q.low ? Math.min(q.low, t.price) : t.price, volume: Math.max(q.volume || 0, t.cumulativeVolume || 0) });
    if (t.tradeStrengthPercent != null) v.strength = t.tradeStrengthPercent;
    if (add) v.prints = [{ id: ++this.pid, time: t.time, price: t.price, qty: t.quantity, buy: null }, ...v.prints.slice(0, 59)];
    this.touchDay(this.key);
  }
  /* 같은 분의 봉은 통째로 바꿈. 장이 끝난 뒤에도 값이 그대로인 봉이 와서 장 시간의 것만 둠 */
  addMins(v, day, L = []) {
    if (!L?.length) return;
    const at = Date.parse(day), map = new Map(v.mins.map((b) => [b.time, b])), [from, to] = partOf(this.key).venue === 'KRX' ? [540, 930] : [480, 1200];
    for (const c of L) { const [h, m] = c.start.split(':'), t = +h * 60 + +m, time = at + t * 60_000; if (t >= from && t <= to && c.close > 0) map.set(time, { time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume }); }
    v.mins = [...map.values()].sort((a, b) => a.time - b.time);
  }
  /* 오늘 분봉. 구독하면 최근 200개가 저절로 오고, 그보다 앞은 물어서 받음 */
  async minutes(k) {
    const v = this.of(k), n = v.mins.length, p = this.pages, until = (f, ms) => new Promise((go) => { const end = Date.now() + ms, see = () => (f() || Date.now() > end ? go() : setTimeout(see, 60)); see(); });
    if (k !== this.key) return false;
    if (!n) await until(() => v.mins.length || this.pages > p || k !== this.key, 9000);
    else if (this.link.state === 'on') { this.ws.send(JSON.stringify({ type: 'history', before: new Date(v.mins[0].time).toISOString().slice(11, 16) })); await until(() => this.pages > p || k !== this.key, 6000); if (this.pages > p && v.mins.length === n) v.allMins = true; }
    return true;
  }
  book(code, venue) {
    const k = keyOf(code, venue), v = this.of(k), s = this.link.state;
    if (k !== this.key) return { state: 'none', why: '호가는 보고 있는 종목만 받아요.' };
    if (s === 'none') return { state: 'none', why: '백엔드가 지금 이 종목의 실시간 시세를 줄 수 없어요.' };
    if (s === 'login') return { state: 'none', why: '백엔드에 다시 로그인해야 해요.' };
    if (this.bookState === 'READY' && v.book) return ok(v.book);
    if (!live()) return { state: 'none', why: '장이 닫혀 있어서 호가가 없어요.' };
    if (s === 'off') return { state: 'none', why: '백엔드와 실시간 연결을 다시 잇는 중이에요.' };
    return s === 'wait' || this.bookState === 'WAITING' ? { state: 'load' } : { state: 'none', why: NO_BOOK[this.bookState] ?? '호가를 받지 못했어요.' };
  }
  /* 이 종목을 이 거래소에서 주문해도 되는 연결인지. stop은 주문을 막는 까닭, warn은 알려 주기만 하는 것 (수동 지정가는 호가가 없어도 됨).
     규칙은 백엔드 docs/market-websocket.md와 krx-live-frontend.md. 마지막 판단은 백엔드가 다시 함 */
  orderLink(code, venue) {
    const s = this.link.state;
    if (this.key !== keyOf(code, venue)) return { stop: '차트의 종목이나 거래소가 주문과 달라요. 차트를 다시 열어 주세요.' };
    if (s === 'login') return { stop: '로그인이 끝나서 시세가 끊겼어요. 다시 로그인해 주세요.' };
    if (s === 'none') return { stop: '백엔드가 이 종목의 실시간 시세를 줄 수 없어서 주문할 수 없어요.' };
    if (s === 'off') return { stop: '시세 연결이 끊겨서 주문을 막았어요. 다시 잇고 있어요.' };
    if (s === 'wait' || !this.tradeState) return { stop: '시세를 연결하고 있어요. 잠시만 기다려 주세요.' };
    if (this.tradeState === 'RECOVERING') return { stop: '놓친 체결을 복구하고 있어서 주문을 막았어요.' };
    if (this.tradeState === 'UNAVAILABLE') return { stop: '체결 시세를 받지 못하고 있어서 주문을 막았어요.' };
    const b = this.of(this.key).book, half = this.bookState === 'READY' && b && !b.asks.length !== !b.bids.length;
    return { warn: half ? `${b.asks.length ? '사려는' : '팔려는'} 쪽 호가가 비어 있어요. 가격을 직접 확인해 주세요.` : this.bookState !== 'READY' ? '호가가 늦거나 없어요. 가격을 직접 확인해 주세요.' : '' };
  }
  /* 이 종목을 이 거래소로 보고 있고 호가까지 왔는지 */
  bookReady = (code, venue) => this.key === keyOf(code, venue) && this.link.state === 'on' && this.bookState === 'READY';
  prints(code, venue) {
    const k = keyOf(code, venue), v = this.of(k);
    return v.prints.length ? ok(v.prints) : { state: 'none', why: live() ? '체결을 기다리고 있어요.' : '장이 닫혀 있어서 체결이 없어요.' };
  }

  // ───────── 장 상태와 갱신 ─────────
  phase = () => (after() ? '애프터마켓' : phaseOf('KR'));
  trading = () => ['장중', '애프터마켓'].includes(this.phase());
  closedAt = () => lastClose('KR');
  shift = () => 0;
  /* 실시간 연결이 끊긴 동안은 주문도 막히므로, 현재가를 따로 받고 있어도 정상으로 적지 않음 */
  status() {
    const on = this.link.state === 'on', shut = !live(), cut = ['off', 'wait'].includes(this.link.state) ? (this.cutAt ||= Date.now()) : (this.cutAt = 0), quiet = Date.now() - Math.max(this.heard ?? 0, this.born), word = shut ? '장 닫힘' : cut && Date.now() - cut > 6000 ? '복구 중' : quiet > (on ? 30_000 : 15_000) ? (on ? '지연' : '끊김') : '정상';
    return { name: '팀 백엔드', live: on && !shut, word, at: this.heard, note: this.why || (word === '지연' ? '시세가 늦어지고 있어요. 받는 대로 바로 바꿀게요.' : shut ? '장이 닫혀 있어서 마지막 값이에요.' : on ? '백엔드의 실시간 시세예요.' : '실시간 연결을 다시 잇는 중이에요.') };
  }
  /* 처음 화면. 시세가 안 와도 계좌는 볼 수 있게 화면은 바로 엶 */
  static start(main, venue) {
    const f = new Feed(); f.main = main; f.look(main, venue);
    addEventListener('pagehide', () => f.close());
    void f.load(main).catch(() => f.tell([main]));
    void f.get('/api/stocks/005930/market-calendar?venue=KRX', 3).then((v) => { if (v?.openDay != null) { learnDays({ [v.date.replaceAll('-', '')]: v.openDay }); f.tell([f.main]); } });
    return f;
  }
  /* 크게 움직인 날과 비슷한 때를 찾을 만큼 일봉을 더 받고, 다른 봉을 눌렀을 때 바로 뜨게 주봉을 미리 받음 */
  async deepen(code) {
    const v = this.of(code);
    await this.load(code).catch(() => {});
    for (let i = 0; i < 3 && !v.allDays && v.days.length && v.days.length < 240 && code === this.main; i++) if (!(await this.moreDays(code, 1.2))) break;
    this.tell([code]);
    if (code === this.main) this.frame(code, 'week');
  }
  /* 목록에 보이는 종목의 현재가. 아직 값이 없는 것만 */
  peek(codes) { const L = codes.filter((c) => !sym(c).lost && !this.of(c).quote.price).slice(0, 30); if (L.length) this.want(`peek ${L}`, 60_000, () => this.many(L, 1.8).then(() => true), L); }
  follow(main, others) {
    this.main = main;
    this.others = [...new Set(others)].filter((c) => c !== main && !sym(c).lost);
    this.peek(this.others);
    if (this.timers.length) return;
    const every = (ms, f) => this.timers.push(setInterval(() => { if (!document.hidden && live()) f(); }, ms));
    every(5000, () => { if (this.link.state !== 'on') void this.detail(this.main, 0).then(() => this.tell([this.main])); });
    every(30_000, () => { const n = this.others.length, L = Array.from({ length: Math.min(12, n) }, (_, i) => this.others[(this.turn + i) % n]); this.turn += 12; void this.many([this.main, ...L], 2); }); // 백엔드가 한투에 묻는 횟수가 정해져 있어서 목록은 열두 종목씩 돌아가며
  }
}
