// 내 실제 계좌: 잔고와 주문 내역, 주문과 취소. 한국투자증권에 진짜 주문을 보내는 곳은 이 파일 하나뿐임.
// 개발 서버(vite)에 붙어서 이 PC 안에서만 돌아감
//
// 지키는 것
// - 계좌번호, 열쇠, 토큰은 화면이나 로그로 내보내지 않음. 화면에는 가린 계좌번호만 감
// - 주문은 두 번에 나눔. check가 한도와 잔고를 확인하고 한 번만 쓰는 주문서를 만들고, send는 주문서 번호만 받아 확인한 그대로 보냄.
//   그래서 확인 화면에서 본 것과 다른 주문은 나갈 수 없고, 단추를 두 번 눌러도 한 번만 나감
// - 한 건 금액(KIS_ORDER_MAX)과 하루에 사는 금액(KIS_ORDER_DAY_MAX)을 .env에 적어야 주문이 켜짐. 화면에서는 바꿀 수 없음
// - 보낸 주문을 저절로 다시 보내지 않음. 답을 못 받으면 주문 내역에서 찾아보기만 하고, 그동안 새 주문을 막음
// - 국내 주식을 지정가로 내는 것만 됨. 9시~15시 30분은 KRX, 15시 40분~20시는 NXT 애프터마켓으로 나감. 가진 현금보다 많이 사는 주문(미수)은 막음
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';

const T = '/uapi/domestic-stock/v1/trading/';
const SEC = 1000;
const LIFE = 5 * 60 * SEC; // 주문서를 쓸 수 있는 시간. 화면의 확인 단계와 같음
const n = (v) => Number(v) || 0;
const won = (v) => Math.round(v).toLocaleString('ko-KR');
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const kst = (t) => new Date(t + 9 * 3600 * SEC);
const ymd = (t) => kst(t).toISOString().slice(0, 10).replaceAll('-', '');
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const wd = (side) => (side === 'buy' ? '매수' : '매도');
// 지금 주문을 받는 거래소. 없으면 ''. 쉬는 날은 화면이 거르고, 놓쳐도 한국투자증권이 받지 않음
const openAt = (t) => { const d = kst(t); const m = d.getUTCHours() * 60 + d.getUTCMinutes(); return !(d.getUTCDay() % 6) ? '' : m >= 540 && m < 930 ? 'KRX' : m >= 940 && m < 1200 ? 'NXT' : ''; };
const amountOf = (v) => { const s = String(v ?? '').replace(/[,_원\s]/g, ''); return /^\d+$/.test(s) ? Number(s) : 0; };

// 주문 내역 한 줄. 취소를 부탁한 줄은 빼고, 고쳐서 새로 나간 주문은 남김
export function readOrder(r) {
  const qty = n(r.ord_qty), done = n(r.tot_ccld_qty), left = n(r.rmn_qty);
  if (!qty || (!/^0*$/.test((r.orgn_odno ?? '').trim()) && !done && !left)) return [];
  const [d, t] = [r.ord_dt ?? '', (r.ord_tmd ?? '').padEnd(6, '0')];
  return [{
    no: String(r.odno).trim(), code: String(r.pdno).trim(), name: (r.prdt_name ?? '').trim(), side: r.sll_buy_dvsn_cd === '02' ? 'buy' : 'sell',
    kind: r.ord_dvsn_cd === '01' ? '시장가' : '지정가', price: n(r.ord_unpr), qty, left, done, avg: n(r.avg_prvs) || (done ? n(r.tot_ccld_amt) / done : 0),
    state: done >= qty ? '체결' : left > 0 ? '대기' : n(r.rjct_qty) > 0 && !done ? '거절' : '취소',
    day: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, time: `${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}`,
  }];
}

export function attachAccount(server, kis, e, { say, symbols, now = Date.now, fake = false }) {
  const open = () => openAt(now());
  const ACCOUNT = /^\s*(\d{8})\s*-?\s*(\d{2})\s*$/, m = ACCOUNT.exec(e.KIS_ACCOUNT ?? '');
  const me = m && { CANO: m[1], ACNT_PRDT_CD: m[2] };
  const max = amountOf(e.KIS_ORDER_MAX), dayMax = amountOf(e.KIS_ORDER_DAY_MAX);
  const mask = fake ? '가짜 계좌' : m ? `${m[1].slice(0, 2)}****${m[1].slice(6)}-${m[2]}` : '';
  const off = !kis ? '.env 파일에 한국투자증권 열쇠가 없어요.' : kis.env !== 'real' ? '모의투자 열쇠로는 이 화면에서 주문할 수 없어요.' : !me ? '마이페이지에서 계좌번호를 넣으면 잔고와 주문을 쓸 수 있어요.' : '';
  const noOrder = off || (!max || !dayMax ? '.env 파일에 한 건 한도(KIS_ORDER_MAX)와 하루 한도(KIS_ORDER_DAY_MAX)를 적으면 주문할 수 있어요.' : '');
  // 개발 서버가 다시 켜져도 이미 보낸 주문서와 확인 중인 주문은 잊지 않음
  const mem = (globalThis.__jayAccount ??= { slips: new Map(), doubt: null, told: null });

  // ───────── 읽기 ─────────
  async function pages(path, tr, params, p = 0.9, who = me) {
    const all = [];
    let [fk, nk] = ['', ''];
    for (let i = 0; i < 20; i++) {
      const v = await kis.call(T + path, tr, { ...who, ...params, CTX_AREA_FK100: fk, CTX_AREA_NK100: nk }, { p, who: new Set(['account']) }, path, i ? 'N' : '');
      all.push(...list(v.output1 ?? v.output));
      if (!v.more) return { all, sum: list(v.output2)[0] ?? {} };
      [fk, nk] = [v.ctx_area_fk100 ?? '', v.ctx_area_nk100 ?? ''].map((s) => s.trim());
    }
    throw Object.assign(Error('자료가 너무 많아서 다 받지 못했어요.'), { kis: true });
  }
  const single = async (path, tr, params) => list((await kis.call(T + path, tr, { ...me, ...params }, { p: 0, who: new Set(['account']) }, path)).output)[0] ?? {};
  const history = async (from, to, only = '00', p) => (await pages('inquire-daily-ccld', 'TTTC0081R', { INQR_STRT_DT: from, INQR_END_DT: to, SLL_BUY_DVSN_CD: '00', CCLD_DVSN: only, INQR_DVSN: '00', INQR_DVSN_3: '00', INQR_DVSN_1: '', PDNO: '', ORD_GNO_BRNO: '', ODNO: '', EXCG_ID_DVSN_CD: 'ALL' }, p)).all.flatMap(readOrder);
  const todays = (p) => history(ymd(now()), ymd(now()), '00', p);
  const balance = async (who = me) => {
    const { all, sum } = await pages('inquire-balance', 'TTTC8434R', { AFHR_FLPR_YN: 'N', OFL_YN: '', INQR_DVSN: '02', UNPR_DVSN: '01', FUND_STTL_ICLD_YN: 'N', FNCG_AMT_AUTO_RDPT_YN: 'N', PRCS_DVSN: '00' }, 0.9, who);
    return { cash: n(sum.prvs_rcdl_excc_amt), holdings: all.filter((r) => n(r.hldg_qty) > 0).map((r) => ({ code: String(r.pdno).trim(), name: (r.prdt_name ?? '').trim(), qty: n(r.hldg_qty), can: n(r.ord_psbl_qty), avg: n(r.pchs_avg_pric) })) };
  };
  // 여러 창이 한꺼번에 물어도 한 번만 받음
  let last = null, asking = null;
  const state = () => {
    if (last && Date.now() - last.at < 1200) return Promise.resolve(last);
    asking ??= Promise.all([balance(), todays()]).then(([b, orders]) => (last = { ...b, orders, at: Date.now() })).finally(() => { asking = null; });
    return asking;
  };
  let old = null; // 지난 석 달 동안 체결된 주문
  const past = () => {
    if (!old || Date.now() - old.at > 10 * 60 * SEC) { const got = history(ymd(now() - 89 * 86400 * SEC), ymd(now() - 86400 * SEC), '01'); old = { at: Date.now(), got }; got.catch(() => { old = null; }); }
    return old.got;
  };

  // ───────── 보내기. 한 번만 보내고, 결과는 ok(접수), no(접수 안 됨), unknown(모름) 가운데 하나 ─────────
  async function post(path, tr, body) {
    let token;
    try { token = await kis.token(); await kis.turn({ p: 0, who: new Set(['order']) }); } catch (x) { return { state: 'no', why: say(x) }; }
    const text = JSON.stringify({ ...me, ...body }), url = `${kis.host.rest}${T}${path}`;
    return new Promise((done) => {
      let wired = false; // 서버와 이어진 적이 없으면 주문이 나갔을 수 없음
      const lost = () => done(wired ? { state: 'unknown' } : { state: 'no', why: '한국투자증권 서버에 연결하지 못해서 보내지 않았어요.' });
      const q = (url.startsWith('https') ? https : http).request(url, {
        method: 'POST', agent: false, timeout: 10 * SEC,
        headers: { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(text), authorization: `Bearer ${token}`, appkey: kis.key, appsecret: kis.secret, tr_id: tr, custtype: 'P' },
      }, (r) => {
        let s = '';
        r.setEncoding('utf8');
        r.on('data', (d) => { s += d; });
        r.on('error', lost);
        r.on('aborted', lost);
        r.on('end', () => {
          let v; try { v = JSON.parse(s); } catch { return lost(); }
          const no = String(v.output?.ODNO ?? v.output?.odno ?? '').trim();
          if (v.rt_cd === '0' && no) return done({ state: 'ok', no });
          if (v.rt_cd && v.rt_cd !== '0' && v.msg_cd && !no) return done({ state: 'no', why: String(v.msg1 ?? '한국투자증권이 받지 않았어요.').trim(), code: v.msg_cd });
          return lost();
        });
      });
      q.on('socket', (s) => { if (s.connecting) s.once(url.startsWith('https') ? 'secureConnect' : 'connect', () => { wired = true; }); else wired = true; });
      q.on('timeout', () => q.destroy(Error('timeout')));
      q.on('error', lost);
      q.end(text);
    });
  }

  // ───────── 주문 ─────────
  const bad = (why) => ({ ok: false, why });
  async function check(o) {
    if (noOrder) return bad(noOrder);
    const { code, side, qty, price } = o ?? {};
    if (!/^\d[0-9A-Z]{5}$/.test(code ?? '') || !['buy', 'sell'].includes(side) || !Number.isSafeInteger(qty) || !Number.isSafeInteger(price) || qty < 1 || price < 2) return bad('주문 내용이 맞지 않아요.');
    if (mem.doubt) return bad(`앞에 보낸 ${wd(mem.doubt.side)} 주문이 접수됐는지 확인하고 있어요. 끝난 뒤에 넣어 주세요.`);
    if (!open()) return bad('지금은 장이 닫혀 있어요. 주문은 평일 9시부터 15시 30분까지, 애프터마켓은 15시 40분부터 20시까지 돼요.');
    const amount = price * qty, venue = open();
    if (amount > max) return bad(`한 건 한도 ${won(max)}원을 넘어요.`);
    const [all, today, can] = await Promise.all([symbols(), todays(0),
      side === 'buy' ? single('inquire-psbl-order', 'TTTC8908R', { PDNO: code, ORD_UNPR: String(price), ORD_DVSN: '00', CMA_EVLU_AMT_ICLD_YN: 'N', OVRS_ICLD_YN: 'N' }) : single('inquire-psbl-sell', 'TTTC8408R', { PDNO: code })]);
    const row = all.list.find((x) => x[0] === code);
    if (!row) return bad('국내 주식 목록에 없는 종목이에요.');
    // 하루 한도는 사는 주문만 셈. 가진 것을 팔아야 할 때 한도 때문에 못 팔지 않게
    const used = today.reduce((s, x) => (x.side === 'buy' ? s + x.done * x.avg + x.left * x.price : s), 0);
    if (side === 'buy' && used + amount > dayMax) return bad(`하루에 살 수 있는 한도 ${won(dayMax)}원을 넘어요. 오늘 ${won(used)}원을 샀거나 주문했어요.`);
    if (side === 'buy') {
      const cash = n(can.ord_psbl_cash);
      if (amount * 1.0005 > cash || qty > n(can.nrcvb_buy_qty)) return bad(`주문할 수 있는 돈이 모자라요. 지금 ${won(cash)}원이 있어요.`);
    } else if (qty > n(can.ord_psbl_qty)) return bad(`팔 수 있는 수량은 ${won(n(can.ord_psbl_qty))}주예요.`);
    mem.slips.forEach((s, k) => { if (!s.out || s.until < Date.now() - LIFE) mem.slips.delete(k); }); // 쓰지 않은 주문서는 하나만 둠
    const id = randomBytes(16).toString('hex'), slip = { code, side, qty, price, venue, until: Date.now() + LIFE, before: today.map((x) => x.no) };
    mem.slips.set(id, slip);
    return { ok: true, id, code, name: row[1], side, qty, price, venue, until: slip.until, account: mask };
  }

  function send(id) {
    const s = mem.slips.get(id);
    if (!s) return { state: 'no', why: '이미 지난 주문서예요. 다시 확인해 주세요.' };
    return (s.out ??= deliver(s, id)); // 두 번 눌러도 처음 보낸 것의 답을 줌
  }
  async function deliver(s, id) {
    if (noOrder) return { state: 'no', why: noOrder };
    if (Date.now() > s.until) return { state: 'no', why: '확인한 지 5분이 지났어요. 다시 확인해 주세요.' };
    if (mem.doubt) return { state: 'no', why: '앞에 보낸 주문을 확인하고 있어요.' };
    if (open() !== s.venue) return { state: 'no', why: '확인하는 사이에 장이 닫혀서 보내지 않았어요.' };
    mem.doubt = { id, code: s.code, side: s.side, qty: s.qty, price: s.price, at: Date.now() }; // 답이 올 때까지 다른 주문을 막음
    const buy = s.side === 'buy';
    const r = await post('order-cash', buy ? 'TTTC0012U' : 'TTTC0011U', { PDNO: s.code, ORD_DVSN: '00', ORD_QTY: String(s.qty), ORD_UNPR: String(s.price), EXCG_ID_DVSN_CD: s.venue, SLL_TYPE: buy ? '' : '01', CNDT_PRIC: '' });
    last = null;
    if (r.state !== 'unknown') mem.doubt = null; else void look(s, id);
    return r;
  }
  // 답을 못 받은 주문을 내역에서 찾음. 다시 보내지는 않음. 내역을 네 번 제대로 받았는데도 없으면 접수되지 않은 것으로 봄
  async function look(s, id) {
    for (let seen = 0, i = 0; seen < 4; i++) {
      await wait(Math.min(30, 2 ** i) * 1.5 * SEC);
      try {
        const z = (await todays(0)).find((x) => !s.before.includes(x.no) && x.code === s.code && x.side === s.side && x.qty === s.qty && x.price === s.price);
        if (z) { mem.told = { id, state: 'ok', no: z.no }; mem.doubt = null; last = null; return; }
        seen++;
      } catch { /* 내역을 못 받았으면 세지 않고 다시 물어봄 */ }
    }
    mem.told = { id, state: 'none' };
    mem.doubt = null;
  }

  const leaving = new Map(); // 지금 취소를 보내고 있는 주문
  const cancel = (no) => {
    if (off) return { state: 'no', why: off };
    if (!/^\d{1,10}$/.test(no ?? '')) return { state: 'no', why: '주문 번호가 맞지 않아요.' };
    if (!leaving.has(no)) leaving.set(no, takeBack(no).finally(() => { leaving.delete(no); last = null; }));
    return leaving.get(no);
  };
  async function takeBack(no) {
    const z = (await pages('inquire-psbl-rvsecncl', 'TTTC0084R', { INQR_DVSN_1: '0', INQR_DVSN_2: '0' }, 0)).all.find((r) => String(r.odno).trim() === no && n(r.psbl_qty) > 0);
    if (!z) return { state: 'no', why: '이미 체결됐거나 끝난 주문이에요.' };
    return post('order-rvsecncl', 'TTTC0013U', { KRX_FWDG_ORD_ORGNO: z.ord_gno_brno, ORGN_ODNO: z.odno, ORD_DVSN: '00', RVSE_CNCL_DVSN_CD: '02', ORD_QTY: String(n(z.psbl_qty)), ORD_UNPR: '0', QTY_ALL_ORD_YN: 'Y', EXCG_ID_DVSN_CD: z.excg_id_dvsn_cd || 'KRX' });
  }

  // 마이페이지에서 적은 계좌번호. 잔고를 한 번 받아 보고 맞으면 .env의 빈 자리(KIS_ACCOUNT=)에 적음. 이미 적힌 번호는 여기서 바꾸지 않음
  async function setup(b) {
    const x = ACCOUNT.exec(String(b?.account ?? ''));
    if (!x) return bad('계좌번호 10자리를 적어 주세요. 예: 12345678-01');
    if (!kis || fake || kis.env !== 'real') return bad(off || '여기서는 계좌를 바꿀 수 없어요.');
    const file = path.join(server.config.envDir || server.config.root, '.env'), slot = /^KIS_ACCOUNT=[ \t]*$/m, had = fs.readFileSync(file, 'utf8');
    if (me || !slot.test(had)) return bad('이미 계좌번호가 있어요. 바꾸려면 .env 파일의 KIS_ACCOUNT를 고쳐 주세요.');
    try { await balance({ CANO: x[1], ACNT_PRDT_CD: x[2] }); } catch (err) { return bad(`이 계좌의 잔고를 받지 못했어요. ${say(err)}`); }
    fs.writeFileSync(file, had.replace(slot, `KIS_ACCOUNT=${x[1]}-${x[2]}`)); // 개발 서버가 바뀐 것을 보고 스스로 다시 켜짐
    return { ok: true };
  }

  // ───────── 이 PC의 이 화면에서 온 것만 받음 ─────────
  const mine = (req, write) => {
    const h = req.headers, host = h.host ?? '';
    return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) && h['sec-fetch-site'] === 'same-origin'
      && (!write || (h.origin === `http://${host}` && /^application\/json\b/.test(h['content-type'] ?? '')));
  };
  const body = async (req) => { let s = ''; for await (const c of req) { s += c; if (s.length > 2000) throw Error('너무 길어요.'); } return JSON.parse(s); };
  const GET = { status: () => ({ ready: !off, fake, why: off || noOrder, order: !noOrder, account: mask, max, dayMax }), state: async () => (off ? { why: off } : { ...(await state()), doubt: mem.doubt, told: mem.told }), past };
  const POST = { check, setup, send: (b) => send(String(b?.id ?? '')), cancel: (b) => cancel(String(b?.no ?? '')) };
  server.middlewares.use('/local/account', async (req, res) => {
    const reply = (code, v) => { res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(v)); };
    const write = req.method === 'POST', name = new URL(req.url, 'http://x').pathname.slice(1), API = write ? POST : req.method === 'GET' ? GET : {};
    if (!mine(req, write)) return reply(403, { why: '허용하지 않은 요청이에요.' });
    if (!Object.hasOwn(API, name)) return reply(404, { why: '없는 주소예요.' });
    if (name === 'past' && off) return reply(200, []);
    try { return reply(200, await API[name](write ? await body(req) : undefined)); } catch (x) { return reply(502, { why: x?.kis || x?.name === 'TimeoutError' ? say(x) : '한국투자증권에서 답을 받지 못했어요.' }); }
  });
}
