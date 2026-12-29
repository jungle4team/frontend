// 팀 백엔드(jungle4team/backend, #45)의 시세. 보고 있는 종목 하나를 /ws/market으로 실시간으로 받고, 현재가와 일봉·주봉은 REST로 받음.
// 규격은 백엔드의 docs/market-websocket.md, market-rest.md. 받은 값은 KisFeed가 담아 두는 자리(of)에 그대로 넣음.
// 백엔드가 아직 주지 않는 것(뉴스, 공시, 재무, 순위, 지수, 지난 날의 분봉)은 다른 곳에서 받아 채우지 않고 '준비 중'으로 둠
import { NoKey } from './kis.js';
const VENUE = { NX: 'NXT', UN: 'INTEGRATED' };
const DAY = 86_400_000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const partOf = (k) => { const [code, m] = k.split('@'); return { code, venue: VENUE[m] ?? 'KRX' }; };
const SAY = { WAITING: '호가를 기다리고 있어요.', STALE: '호가가 늦어지고 있어요.', NO_CAPACITY: '지금은 호가를 더 받을 자리가 없어요.', REJECTED: '한국투자증권이 호가를 주지 않았어요.', TIMED_OUT: '호가가 오지 않았어요.' };

// 종목 마스터 전체. 한 번에 100건까지라 시장마다 나눠 받음
export async function master() {
  const page = async (market, offset) => {
    const r = await fetch(`/api/stocks?${new URLSearchParams({ market, limit: 100, offset })}`, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw Error(r.status === 503 ? '백엔드가 종목 목록을 아직 받는 중이에요.' : '백엔드에서 종목 목록을 받지 못했어요.');
    return (await r.json()).data;
  };
  const all = async (market) => {
    const out = [];
    for (let at = 0; ; at += 600) { const L = await Promise.all([0, 1, 2, 3, 4, 5].map((i) => page(market, at + i * 100))); out.push(...L.flat()); if (L.some((x) => x.length < 100)) return out; }
  };
  return [...(await all('KOSPI')), ...(await all('KOSDAQ'))];
}
// kis.js가 내 키로 직접 묻던 것을 모두 대신 받음. 백엔드에 있는 것은 위의 길로 이미 받았으므로, 여기 온 시세는 실패한 것이고 나머지는 아직 없는 자료임
const QUOTES = new Set(['price', 'bars', 'book', 'prints', 'minutes', 'many']);
// fill이 켜져 있으면 백엔드에 없는 자료는 null을 돌려줘서 이 PC의 서버가 받게 함
const BACK = new Set(['many', 'price', 'book', 'prints']); // 백엔드에 있는 시세는 채우기를 켜도 다른 길로 받지 않음
export const sourceOf = (link, fill) => (name, args) => (fill && name !== 'holiday' && !BACK.has(name) && !(name === 'bars' && /^[DW]$/.test(args.unit)) ? null : answer(link, name));
const answer = async (link, name) => {
  if (name === 'holiday') { const v = await link.get('/api/stocks/005930/market-calendar?venue=KRX'); if (v?.openDay == null) throw Error(link.why); return { output: [{ bass_dt: v.date.replaceAll('-', ''), opnd_yn: v.openDay ? 'Y' : 'N' }] }; }
  if (QUOTES.has(name)) throw Error(link.why || '백엔드에서 시세를 받지 못했어요.');
  throw new NoKey('아직 준비 중이에요.');
};
export class TeamLink {
  key = ''; // 지금 구독하는 '종목@거래소'
  state = 'off'; // off, wait(구독하는 중), on, none(백엔드가 이 종목을 못 줌), login(세션이 끝남)
  book = 'WAITING';
  revision = 0;
  fails = 0;
  quiet = 0; // REST가 안 될 때 다시 물어볼 시각
  why = '';
  constructor(feed) { this.feed = feed; }

  // ───────── REST. 안 되면 null을 주고 까닭을 why에 남김. 한꺼번에 셋까지만 물음 ─────────
  busy = 0;
  line = [];
  async get(path) {
    if (Date.now() < this.quiet) return null;
    if (this.busy >= 3) await new Promise((go) => this.line.push(go));
    this.busy++;
    try { return await this.load(path); } finally { this.busy--; this.line.shift()?.(); }
  }
  async load(path) {
    try {
      const r = await fetch(path, { signal: AbortSignal.timeout(8000) });
      if (r.ok) { this.why = ''; return (await r.json()).data ?? null; }
      if (r.status === 404 || r.status === 400) return null;
      this.why = r.status === 401 ? '백엔드에 로그인해야 해요.' : r.status === 503 ? '백엔드가 지금 시세를 줄 수 없어요. 1분쯤 뒤에 다시 불러와 주세요. 계속되면 백엔드의 시세 키를 확인해 주세요.' : '백엔드가 시세를 주지 못했어요.';
    } catch { this.why = '백엔드가 답하지 않아요.'; }
    this.quiet = Date.now() + 5_000;
    return null;
  }
  quote(k) { const { code, venue } = partOf(k); return this.get(`/api/stocks/${code}/quotes?venue=${venue}`); }
  async candles(k, period, from, to) {
    const { code, venue } = partOf(k);
    const v = await this.get(`/api/stocks/${code}/candles?${new URLSearchParams({ venue, period, basis: 'ADJUSTED', from: iso(from), to: iso(to) })}`);
    return v?.candles?.map((c) => ({ time: Date.parse(c.tradingDay), open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume })) ?? null;
  }

  // ───────── 실시간 ─────────
  pick(k) {
    if (this.key === k) return;
    this.key = k;
    this.book = 'WAITING';
    if (!k) { if (this.ws?.readyState === 1) this.ws.send('{"type":"unsubscribe"}'); this.state = 'off'; return; }
    if (this.ws?.readyState === 1) this.ask(); else this.open();
  }
  ask() {
    const { code, venue } = partOf(this.key);
    this.state = 'wait';
    this.revision = 0;
    this.ws.send(JSON.stringify({ type: 'subscribe', symbol: code, venue }));
  }
  open() {
    if (this.ws || this.state === 'login') return;
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/market`));
    ws.onopen = () => { this.fails = 0; if (this.key) this.ask(); };
    ws.onmessage = (e) => { try { this.read(JSON.parse(e.data)); } catch { /* 모양이 다른 글은 버림 */ } };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.state = e.code === 1008 ? 'login' : 'off';
      this.book = 'WAITING';
      this.tell();
      if (this.state !== 'login') this.later = setTimeout(() => this.open(), Math.min(30_000, 1000 * 2 ** this.fails++));
    };
  }
  close() { clearTimeout(this.later); const ws = this.ws; this.ws = null; ws?.close(); }
  tell() { if (this.key) this.feed.tell([partOf(this.key).code]); }
  // 지금 구독에서 온 것만 받음. 종목이나 거래소를 바꾸기 전에 보낸 것은 버림
  mine(m) { const p = partOf(this.key); return m.market?.symbol === p.code && m.market?.venue === p.venue && (m.type === 'subscribed' || m.revision === this.revision); }
  read(m) {
    if (m.type === 'error') { if (m.data?.code === 'SUBSCRIPTION_UNAVAILABLE') { this.state = 'none'; this.tell(); } return; }
    if (!this.key || !this.mine(m)) return;
    const v = this.feed.of(this.key), d = m.data ?? {};
    if (m.type === 'subscribed') { this.revision = m.revision; this.state = 'on'; if (d.latestTrade?.tick) this.trade(v, d.latestTrade.tick, false); }
    else if (m.type === 'status') this.book = d.book ?? 'WAITING';
    else if (m.type === 'trade') this.trade(v, d.tick, true);
    else if (m.type === 'book') {
      const L = (x) => (x ?? []).filter((r) => r.price > 0).map((r) => ({ price: r.price, qty: r.quantity }));
      v.book = { asks: L(d.book.asks), bids: L(d.book.bids), strength: v.strength };
      this.book = 'READY';
    } else if (m.type === 'history') { this.bars(v, m.tradingDay, d.candles); this.pages++; }
    else if (m.type === 'candle') this.bars(v, m.tradingDay, [d.candle]);
    else return;
    this.feed.heard = Date.now();
    this.tell();
  }
  trade(v, t, add) {
    if (!(t?.price > 0)) return;
    const q = v.quote;
    Object.assign(q, { price: t.price, high: Math.max(q.high || 0, t.price), low: q.low ? Math.min(q.low, t.price) : t.price, volume: Math.max(q.volume || 0, t.cumulativeVolume || 0) });
    if (t.tradeStrengthPercent != null) v.strength = t.tradeStrengthPercent;
    if (add) v.prints = [{ id: ++this.feed.pid, time: t.time, price: t.price, qty: t.quantity, buy: null }, ...v.prints.slice(0, 59)];
    this.feed.touchDay(this.key);
  }
  // 같은 분의 봉은 통째로 바꿈
  bars(v, day, L = []) {
    if (!L.length) return;
    const at = Date.parse(day), map = new Map(v.mins.map((b) => [b.time, b])), [open, shut] = partOf(this.key).venue === 'KRX' ? [540, 930] : [480, 1200];
    for (const c of L) { const [h, m] = c.start.split(':'), t = +h * 60 + +m, time = at + t * 60_000; if (t < open || t > shut) continue; /* 장이 끝난 뒤에도 값이 그대로인 봉이 옴 */ map.set(time, { time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume }); }
    v.mins = [...map.values()].sort((a, b) => a.time - b.time);
  }
  // 오늘의 분봉. 구독하면 최근 200개가 저절로 오고, 그보다 앞은 물어서 받음. 지난 날의 분봉은 백엔드에 아직 없음
  pages = 0;
  async minutes(k) {
    const v = this.feed.of(k), n = v.mins.length, p = this.pages, until = (f, ms) => new Promise((go) => { const end = Date.now() + ms, look = () => (f() || Date.now() > end ? go() : setTimeout(look, 100)); look(); });
    if (k !== this.key) { v.allMins = true; return false; }
    if (!n) await until(() => v.mins.length || this.pages > p || k !== this.key, 9000);
    else if (this.state === 'on') { this.ws.send(JSON.stringify({ type: 'history', before: new Date(v.mins[0].time).toISOString().slice(11, 16) })); await until(() => this.pages > p || k !== this.key, 6000); if (this.pages > p && v.mins.length === n) v.allMins = true; }
    return v.mins.length > n;
  }
  // KisFeed가 물어봄. 보고 있는 종목이 아니면 undefined
  bookOf(k) {
    if (k !== this.key) return { state: 'none', why: '호가는 보고 있는 종목만 받아요.' };
    if (this.state === 'none') return { state: 'none', why: '백엔드가 지금 이 종목의 실시간 시세를 줄 수 없어요.' };
    if (this.state === 'login') return { state: 'none', why: '백엔드에 다시 로그인해야 해요.' };
    if (this.book !== 'READY' && this.feed.status().word === '장 닫힘') return { state: 'none', why: '장이 닫혀 있어서 호가가 없어요.' };
    if (this.state === 'off') return { state: 'none', why: '백엔드와 실시간 연결을 다시 잇는 중이에요.' };
    const v = this.feed.of(k);
    return this.book === 'READY' && v.book ? { state: 'ok', data: v.book } : this.state === 'wait' || this.book === 'WAITING' ? { state: 'load' } : { state: 'none', why: SAY[this.book] ?? '호가를 받지 못했어요.' };
  }
  has(k) { return k === this.key && this.state === 'on'; }
  // 이 종목을 이 거래소로 보고 있고 호가까지 왔는지
  ready(code, venue) { return this.key === (venue === 'NXT' ? `${code}@NX` : venue === '통합' ? `${code}@UN` : code) && this.state === 'on' && this.book === 'READY'; }
}
