// 한국투자증권 시세(와 open.mjs의 공시, 기준금리)를 받아 오는 작은 서버. 개발 서버(vite)에 붙어서 이 PC 안에서만 돌아감.
// 팀 백엔드(jungle4team/backend)의 시세 API가 나올 때까지 쓰는 임시용. /api 는 백엔드 몫이라 /local 을 씀
//
// 지키는 것
// - 열쇠(.env)와 토큰은 여기서만 쓰고, 화면이나 로그로 내보내지 않음
// - 아래 READ 표에 적은 "시세를 읽는 주소"만 부를 수 있음. 잔고와 주문은 account.mjs가 따로 맡음
// - 화면은 표의 이름과 정해진 값(종목 코드, 날짜 등)만 보낼 수 있고, 주소를 직접 고를 수 없음
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { loadEnv } from 'vite';
import { attachAccount } from './account.mjs';
import { Dart, Ecos, daily, unzipFirst } from './open.mjs';

const HOST = {
  real: { rest: 'https://openapi.koreainvestment.com:9443', live: 'ws://ops.koreainvestment.com:21000/tryitout', cap: 15 },
  mock: { rest: 'https://openapivts.koreainvestment.com:29443', live: 'ws://ops.koreainvestment.com:31000/tryitout', cap: 1 },
};
const MASTER = 'https://new.real.download.dws.co.kr/common/master/';

const KR = '/uapi/domestic-stock/v1/';
const US = '/uapi/overseas-price/v1/quotations/';
const j = (a) => ({ FID_COND_MRKT_DIV_CODE: 'J', FID_INPUT_ISCD: a.code });
// 지금 거래되는 곳의 값. KRX가 끝나고 NXT 애프터마켓(15시 40분~20시)이 열려 있으면 NXT
const after = () => { const d = new Date(Date.now() + 9 * 3_600_000); const m = d.getUTCHours() * 60 + d.getUTCMinutes(); return d.getUTCDay() % 6 > 0 && m >= 940 && m < 1200; };
const nowAt = (a) => ({ ...j(a), FID_COND_MRKT_DIV_CODE: after() ? 'NX' : 'J' });
const fin = (a) => ({ FID_DIV_CLS_CODE: a.kind, fid_cond_mrkt_div_code: 'J', fid_input_iscd: a.code });
const us = (a) => ({ AUTH: '', EXCD: a.ex, SYMB: a.code });
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

// 이름: [주소, 거래 번호, 넣는 값, 같은 질문의 답을 기억해 두는 시간]
const READ = {
  price: [`${KR}quotations/inquire-price`, 'FHKST01010100', nowAt, SEC],
  many: [`${KR}quotations/intstock-multprice`, 'FHKST11300006', (a) => Object.fromEntries(a.codes.split('.').flatMap((c, i) => [[`FID_COND_MRKT_DIV_CODE_${i + 1}`, 'J'], [`FID_INPUT_ISCD_${i + 1}`, c]])), SEC],
  book: [`${KR}quotations/inquire-asking-price-exp-ccn`, 'FHKST01010200', nowAt, SEC],
  prints: [`${KR}quotations/inquire-ccnl`, 'FHKST01010300', nowAt, SEC],
  bars: [`${KR}quotations/inquire-daily-itemchartprice`, 'FHKST03010100', (a) => ({ ...j(a), FID_INPUT_DATE_1: a.from, FID_INPUT_DATE_2: a.to, FID_PERIOD_DIV_CODE: a.unit, FID_ORG_ADJ_PRC: '0' }), 10 * MIN],
  minutes: [`${KR}quotations/inquire-time-dailychartprice`, 'FHKST03010230', (a) => ({ ...j(a), FID_INPUT_HOUR_1: a.time, FID_INPUT_DATE_1: a.date, FID_PW_DATA_INCU_YN: 'Y', FID_FAKE_TICK_INCU_YN: '' }), 20 * SEC],
  today: [`${KR}quotations/inquire-time-itemchartprice`, 'FHKST03010200', (a) => ({ ...j(a), FID_INPUT_HOUR_1: a.time, FID_PW_DATA_INCU_YN: 'Y', FID_ETC_CLS_CODE: '' }), 20 * SEC],
  investors: [`${KR}quotations/inquire-investor`, 'FHKST01010900', j, MIN],
  guess: [`${KR}quotations/investor-trend-estimate`, 'HHPTJ04160200', (a) => ({ MKSC_SHRN_ISCD: a.code }), MIN],
  parts: [`${KR}quotations/investor-trade-by-stock-daily`, 'FHPTJ04160001', (a) => ({ ...j(a), FID_INPUT_DATE_1: a.date, FID_ORG_ADJ_PRC: '', FID_ETC_CLS_CODE: '' }), 5 * MIN],
  program: [`${KR}quotations/program-trade-by-stock`, 'FHPPG04650101', j, 20 * SEC],
  programDays: [`${KR}quotations/program-trade-by-stock-daily`, 'FHPPG04650201', (a) => ({ ...j(a), FID_INPUT_DATE_1: '' }), 5 * MIN],
  shorts: [`${KR}quotations/daily-short-sale`, 'FHPST04830000', (a) => ({ ...j(a), FID_INPUT_DATE_1: a.from, FID_INPUT_DATE_2: a.to }), 10 * MIN],
  lend: [`${KR}quotations/daily-loan-trans`, 'HHPST074500C0', (a) => ({ MRKT_DIV_CLS_CODE: '3', MKSC_SHRN_ISCD: a.code, START_DATE: a.from, END_DATE: a.to, CTS: '' }), 30 * MIN],
  credit: [`${KR}quotations/daily-credit-balance`, 'FHPST04760000', (a) => ({ ...j(a), FID_COND_SCR_DIV_CODE: '20476', FID_INPUT_DATE_1: a.date }), 30 * MIN],
  news: [`${KR}quotations/news-title`, 'FHKST01011800', (a) => ({ FID_NEWS_OFER_ENTP_CODE: '', FID_COND_MRKT_CLS_CODE: '', FID_INPUT_ISCD: a.code, FID_TITL_CNTT: '', FID_INPUT_DATE_1: a.date ? `00${a.date}` : '', FID_INPUT_HOUR_1: a.date ? '0000235959' : '', FID_RANK_SORT_CLS_CODE: '', FID_INPUT_SRNO: '' }), MIN],
  opinions: [`${KR}quotations/invest-opinion`, 'FHKST663300C0', (a) => ({ ...j(a), FID_COND_SCR_DIV_CODE: '16633', FID_INPUT_DATE_1: `00${a.from}`, FID_INPUT_DATE_2: `00${a.to}` }), HOUR],
  income: [`${KR}finance/income-statement`, 'FHKST66430200', fin, 6 * HOUR],
  balance: [`${KR}finance/balance-sheet`, 'FHKST66430100', fin, 6 * HOUR],
  ratio: [`${KR}finance/financial-ratio`, 'FHKST66430300', fin, 6 * HOUR],
  major: [`${KR}finance/other-major-ratios`, 'FHKST66430500', fin, 6 * HOUR],
  index: [`${KR}quotations/inquire-index-price`, 'FHPUP02100000', (a) => ({ FID_COND_MRKT_DIV_CODE: 'U', FID_INPUT_ISCD: a.code }), 5 * SEC],
  indexDays: [`${KR}quotations/inquire-daily-indexchartprice`, 'FHKUP03500100', (a) => ({ FID_COND_MRKT_DIV_CODE: 'U', FID_INPUT_ISCD: a.code, FID_INPUT_DATE_1: a.from, FID_INPUT_DATE_2: a.to, FID_PERIOD_DIV_CODE: 'D' }), 5 * MIN],
  sectors: [`${KR}quotations/inquire-index-category-price`, 'FHPUP02140000', (a) => ({ FID_COND_MRKT_DIV_CODE: 'U', FID_INPUT_ISCD: a.code, FID_COND_SCR_DIV_CODE: '20214', FID_MRKT_CLS_CODE: a.kind, FID_BLNG_CLS_CODE: '0' }), 20 * SEC],
  rank: [`${KR}ranking/fluctuation`, 'FHPST01700000', (a) => ({ fid_cond_mrkt_div_code: 'J', fid_cond_scr_div_code: '20170', fid_input_iscd: a.code, fid_rank_sort_cls_code: a.kind, fid_input_cnt_1: '0', fid_prc_cls_code: '1', fid_input_price_1: '', fid_input_price_2: '', fid_vol_cnt: '', fid_trgt_cls_code: '0', fid_trgt_exls_cls_code: '0', fid_div_cls_code: '0', fid_rsfl_rate1: '', fid_rsfl_rate2: '' }), 10 * SEC],
  value: [`${KR}quotations/volume-rank`, 'FHPST01710000', (a) => ({ FID_COND_MRKT_DIV_CODE: 'J', FID_COND_SCR_DIV_CODE: '20171', FID_INPUT_ISCD: a.code, FID_DIV_CLS_CODE: '0', FID_BLNG_CLS_CODE: '3', FID_TRGT_CLS_CODE: '111111111', FID_TRGT_EXLS_CLS_CODE: '0000000000', FID_INPUT_PRICE_1: '', FID_INPUT_PRICE_2: '', FID_VOL_CNT: '', FID_INPUT_DATE_1: '' }), 10 * SEC],
  volume: [`${KR}quotations/volume-rank`, 'FHPST01710000', (a) => ({ ...READ.value[2](a), FID_BLNG_CLS_CODE: '0' }), 10 * SEC],
  about: [`${KR}quotations/search-stock-info`, 'CTPF1002R', (a) => ({ PRDT_TYPE_CD: '300', PDNO: a.code }), 12 * HOUR],
  interest: [`${KR}quotations/comp-interest`, 'FHPST07020000', () => ({ FID_COND_MRKT_DIV_CODE: 'I', FID_COND_SCR_DIV_CODE: '20702', FID_DIV_CLS_CODE: '1', FID_DIV_CLS_CODE1: '' }), 10 * MIN],
  holiday: [`${KR}quotations/chk-holiday`, 'CTCA0903R', (a) => ({ BASS_DT: a.date, CTX_AREA_NK: '', CTX_AREA_FK: '' }), 12 * HOUR],
  usPrice: [`${US}price-detail`, 'HHDFS76200200', us, SEC],
  usBook: [`${US}inquire-asking-price`, 'HHDFS76200100', us, SEC],
  usPrints: [`${US}inquire-ccnl`, 'HHDFS76200300', (a) => ({ ...us(a), KEYB: '', TDAY: '1' }), 2 * SEC],
  usNews: [`${US}news-title`, 'HHPSTH60100C1', (a) => ({ INFO_GB: '', CLASS_CD: '', NATION_CD: 'US', EXCHANGE_CD: '', SYMB: a.code, DATA_DT: '', DATA_TM: '', CTS: '' }), MIN],
  usRank: ['/uapi/overseas-stock/v1/ranking/updown-rate', 'HHDFS76290000', (a) => ({ EXCD: a.ex, NDAY: '0', GUBN: a.kind, VOL_RANG: '5', AUTH: '', KEYB: '' }), 30 * SEC],
  usValue: ['/uapi/overseas-stock/v1/ranking/trade-pbmn', 'HHDFS76320010', (a) => ({ EXCD: a.ex, NDAY: '0', VOL_RANG: '0', AUTH: '', KEYB: '', PRC1: '', PRC2: '' }), 30 * SEC],
  usVolume: ['/uapi/overseas-stock/v1/ranking/trade-vol', 'HHDFS76310010', (a) => READ.usValue[2](a), 30 * SEC],
  usBars: [`${US}dailyprice`, 'HHDFS76240000', (a) => ({ ...us(a), GUBN: a.kind, BYMD: a.date ?? '', MODP: '1' }), 30 * SEC],
  usMinutes: [`${US}inquire-time-itemchartprice`, 'HHDFS76950200', (a) => ({ ...us(a), NMIN: a.n, PINC: '1', NEXT: a.at ? '1' : '', NREC: '120', FILL: '', KEYB: a.at ?? '' }), 20 * SEC],
  world: [`${US}inquire-daily-chartprice`, 'FHKST03030100', (a) => ({ FID_COND_MRKT_DIV_CODE: a.kind, FID_INPUT_ISCD: a.code, FID_INPUT_DATE_1: a.from, FID_INPUT_DATE_2: a.to, FID_PERIOD_DIV_CODE: 'D' }), 20 * SEC],
};
// 화면이 보낼 수 있는 값의 모양. 여기에 맞지 않으면 부르지 않음
const SHAPE = {
  code: /^[0-9A-Z.@/]{1,10}$/, codes: /^[0-9A-Z]{6}(\.[0-9A-Z]{6}){0,29}$/, from: /^\d{8}$/, to: /^\d{8}$/, date: /^\d{8}$/, time: /^\d{6}$/, at: /^\d{14}$/,
  unit: /^[DWMY]$/, kind: /^([0-4]|N|X|I|K|Q)$/, ex: /^(NAS|NYS|AMS)$/, n: /^\d{1,3}$/,
};

// 지난 날짜의 봉과 기사는 바뀌지 않으므로 이 PC의 임시 폴더에 두고 다시 받지 않음 (프로젝트 폴더에는 두지 않음)
const shelf = {
  dir: path.join(os.tmpdir(), 'trading-kis', 'past'),
  file: (id) => path.join(shelf.dir, `${createHash('sha1').update(id).digest('hex').slice(0, 24)}.json`),
  async read(id, days) {
    try {
      const f = shelf.file(id);
      return Date.now() - (await fs.promises.stat(f)).mtimeMs < days * 24 * HOUR ? JSON.parse(await fs.promises.readFile(f, 'utf8')) : null;
    } catch { return null; }
  },
  write: (id, v) => fs.promises.mkdir(shelf.dir, { recursive: true }).then(() => fs.promises.writeFile(shelf.file(id), JSON.stringify(v))).catch(() => {}),
  // 두 주 넘게 안 쓴 것은 지움
  async tidy() {
    for (const f of await fs.promises.readdir(shelf.dir).catch(() => [])) {
      const p = path.join(shelf.dir, f);
      const t = await fs.promises.stat(p).catch(() => null);
      if (t && Date.now() - t.mtimeMs > 14 * 24 * HOUR) await fs.promises.rm(p).catch(() => {});
    }
  },
};

const today = () => new Date(Date.now() + 9 * HOUR).toISOString().slice(0, 10).replaceAll('-', '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (e) => (e?.name === 'TimeoutError' ? '한국투자증권 서버의 답이 늦어요.' : e?.kis ? e.message : '한국투자증권 서버에 연결하지 못했어요.');
const fault = (text, code = '') => Object.assign(Error(text), { kis: true, code });

// 정해 둔 연결(agent)로 보냄
const get = (url, agent, headers) => new Promise((ok, no) => {
  const q = (url.startsWith('https') ? https : http).get(url, { agent, headers, timeout: 9000 }, (r) => {
    let s = '';
    r.setEncoding('utf8');
    r.on('data', (d) => { s += d; });
    r.on('end', () => { let body = {}; try { body = JSON.parse(s); } catch { /* 빈 답 */ } ok({ status: r.statusCode, body, more: /^[FM]$/.test(r.headers.tr_cont ?? '') }); });
    r.on('error', no);
  });
  q.on('timeout', () => q.destroy(Object.assign(Error('timeout'), { name: 'TimeoutError' })));
  q.on('error', no);
});

class Kis {
  constructor(key, secret, env, host = HOST[env]) {
    Object.assign(this, { key, secret, env, host });
    this.cap = host.cap;
    this.lanes = []; // 한투로 가는 연결. 하나에 1초에 한 번씩만 보냄
    this.log = []; // 최근에 부른 것의 이름과 결과. 느릴 때 이유를 찾으려고 남김 (열쇠나 토큰은 적지 않음)
    this.line = [];
    this.memo = (globalThis.__kisMemo ??= new Map()); // 개발 서버가 다시 켜져도 받은 것은 남겨 둠
    this.file = path.join(os.tmpdir(), 'trading-kis', `${env}-${createHash('sha256').update(key).digest('hex').slice(0, 12)}.json`);
    this.live = new Live(this);
    void shelf.tidy();
  }

  // 하루짜리 토큰. 1분에 한 번만 새로 받을 수 있어서, 이 PC의 임시 폴더에 두고 다시 씀 (프로젝트 폴더에는 두지 않음)
  token(fresh = false) {
    if (!fresh && this.tok && this.tok.until > Date.now() + MIN) return Promise.resolve(this.tok.value);
    this.asking ??= (async () => {
      if (!fresh) {
        try {
          const t = JSON.parse(fs.readFileSync(this.file, 'utf8'));
          if (t.cap) { this.cap = t.cap; this.calm = Date.now(); }
          if (t.until > Date.now() + MIN) return (this.tok = t).value;
        } catch { /* 아직 없음 */ }
      }
      if (this.askedAt && Date.now() - this.askedAt < 61 * SEC) throw fault('토큰은 1분에 한 번만 받을 수 있어요. 잠시 뒤에 다시 이어질 거예요.');
      this.askedAt = Date.now();
      const r = await fetch(`${this.host.rest}/oauth2/tokenP`, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ grant_type: 'client_credentials', appkey: this.key, appsecret: this.secret }), signal: AbortSignal.timeout(10_000) });
      const v = await r.json().catch(() => ({}));
      if (!v.access_token) throw fault(`열쇠로 들어가지 못했어요. ${v.error_description ?? v.msg1 ?? ''}`.trim(), v.error_code);
      this.keepTok({ value: v.access_token, until: Date.now() + (Number(v.expires_in) || 86_400) * SEC - 5 * MIN, cap: this.cap });
      return this.tok.value;
    })().finally(() => { this.asking = null; });
    return this.asking;
  }

  // 1초에 부를 수 있는 횟수(cap)가 정해져 있음. 한투 서버는 여러 대라서 같은 연결로 연달아 보내면 횟수가 남아도 거절함(재 봤음).
  // 그래서 연결을 cap개 열어 두고 돌아가며 하나에 1초에 한 번씩만 보냄. 모두 합쳐 1초에 cap번을 넘지 않음.
  // 급한 것(p가 작은 것)부터 보내고, p가 1 이상이면 고르게 띄워서 방금 누른 것이 끼어들 자리가 금방 나게 함.
  // 새로 만든 열쇠는 사흘 동안 1초에 3번, 그 뒤에는 18번까지라서, 거절되면 낮추고 한동안 괜찮으면 올려 봄
  turn(job) {
    return new Promise((go, no) => {
      this.line.push({ job, go, no });
      this.pump();
    });
  }

  pump() {
    clearTimeout(this.ticking);
    while (this.lanes.length < this.cap) this.lanes.push({ free: 0, agent: new (this.host.rest.startsWith('https') ? https : http).Agent({ keepAlive: true, maxSockets: 1 }) });
    let wait = 0;
    while (this.line.length && !wait) {
      const now = Date.now();
      const i = this.line.reduce((a, x, k, L) => (x.job.p < L[a].job.p ? k : a), 0);
      const lane = this.lanes.slice(0, this.cap).reduce((a, x) => (x.free < a.free ? x : a));
      const calm = this.line[i].job.p >= 1 ? (this.last ?? 0) + 1050 / this.cap : 0;
      const at = Math.max(lane.free, calm);
      if (at > now) { wait = at - now; break; }
      lane.free = now + 1050;
      this.last = now;
      this.line.splice(i, 1)[0].go(lane.agent);
    }
    if (this.line.length) this.ticking = setTimeout(() => this.pump(), Math.max(5, wait));
  }

  // 이미 줄 선 것을 누가 더 급하게 찾으면 앞으로 당김
  hurry(job, p, who) {
    if (!job) return;
    job.who.add(who);
    if (p < job.p) { job.p = p; this.pump(); }
  }

  hurryBy(who, p) { for (const x of this.line) if (x.job.who.has(who) && p < x.job.p) { x.job.p = p; this.pump(); return; } }

  // 아무도 찾지 않게 된 것은 줄에서 뺌
  leave(who) {
    for (let i = this.line.length - 1; i >= 0; i--) {
      const { job } = this.line[i];
      if (job.who.delete(who) && !job.who.size) this.line.splice(i, 1)[0].no(fault('더 볼 필요가 없어서 받지 않았어요.', 'drop'));
    }
  }

  ask(name, args, p = 1, who = '') {
    const [url, tr, make, keep] = READ[name];
    const id = `${this.env} ${name}?${JSON.stringify(args)}`;
    const day = args.to ?? args.date;
    const past = !!day && day < today();
    const old = this.memo.get(id);
    if (old?.job) { this.hurry(old.job, p, who); return old.got; } // 아직 받는 중이면 같이 기다림
    if (old && Date.now() - old.at < (past ? 12 * HOUR : keep)) return old.got;
    const m = { at: 0, job: { p, who: new Set([who]) } };
    m.got = (async () => {
      const kept = past ? await shelf.read(id, name === 'bars' ? 1 : 14) : null;
      if (kept) return kept;
      const v = await this.call(url, tr, make(args), m.job, `${name} ${args.code ?? args.codes?.slice(0, 6) ?? ''} ${day ?? ''}`.trim());
      if (past) void shelf.write(id, v);
      return v;
    })();
    this.memo.delete(id);
    this.memo.set(id, m);
    m.got.then(() => { m.at = Date.now(); m.job = null; }, () => { if (this.memo.get(id) === m) this.memo.delete(id); });
    if (this.memo.size > 900) for (const [k, x] of [...this.memo].slice(0, 300)) if (!x.job) this.memo.delete(k);
    return m.got;
  }

  pace(cap) {
    this.cap = cap;
    this.calm = Date.now();
    if (this.tok) this.keepTok({ ...this.tok, cap });
  }

  keepTok(t) {
    this.tok = t;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(t), { mode: 0o600 });
  }

  // page를 주면 답을 통째로 돌려줌. 첫 장은 '', 이어서 받을 때는 'N'
  async call(url, tr, params, job, label = '', page = null) {
    for (let n = 0; ; n++) {
      const token = await this.token();
      const agent = await this.turn(n ? { p: 0.5, who: job.who } : job);
      const t0 = Date.now();
      let r;
      try {
        r = await get(`${this.host.rest}${url}?${new URLSearchParams(params)}`, agent, { 'content-type': 'application/json; charset=utf-8', authorization: `Bearer ${token}`, appkey: this.key, appsecret: this.secret, tr_id: tr, custtype: 'P', tr_cont: page ?? '' });
      } catch (e) {
        if (e.code === 'ECONNRESET' && n < 2) continue; // 쉬던 연결이 그 사이에 끊겨 있었음. 읽기만 하는 것이라 다시 보내도 됨
        throw e;
      }
      const v = r.body;
      this.delay = Date.now() - t0;
      this.log.push([t0, this.delay, job.p, label, v.msg_cd ?? r.status]);
      if (this.log.length > 200) this.log.splice(0, 100);
      if (v.msg_cd === 'EGW00201' && n < 5) {
        this.refused = (this.refused ?? 0) + 1;
        if (Date.now() - (this.calm ?? 0) > 2 * SEC) this.pace(Math.max(this.env === 'real' ? 3 : 1, Math.floor(this.cap / 2)));
        await sleep(300 * (n + 1));
        continue;
      }
      if ((v.msg_cd === 'EGW00123' || v.msg_cd === 'EGW00121') && n < 1) {
        await this.token(true);
        continue;
      }
      if (this.cap < this.host.cap && Date.now() - this.calm > 20 * MIN) this.pace(Math.min(this.host.cap, this.cap * 2));
      if (v.rt_cd !== '0') throw fault((v.msg1 ?? `답이 이상해요 (${r.status})`).trim(), v.msg_cd);
      if (page !== null) return { ...v, more: r.more };
      return Object.fromEntries(Object.entries(v).filter(([k]) => /^out/.test(k)));
    }
  }

  async approval() {
    const r = await fetch(`${this.host.rest}/oauth2/Approval`, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ grant_type: 'client_credentials', appkey: this.key, secretkey: this.secret }), signal: AbortSignal.timeout(10_000) });
    const v = await r.json().catch(() => ({}));
    if (!v.approval_key) throw fault('실시간 접속 허가를 받지 못했어요.');
    return v.approval_key;
  }

  close() { this.live.close(); }
}

// 실시간: 한투 웹소켓 하나를 열고, 화면이 보고 있는 종목만 걸어 둠 (한 번에 40개까지)
class Live {
  constructor(kis) {
    this.kis = kis;
    this.screens = new Set();
    this.on = new Set();
    this.state = 'off';
    this.why = '';
    this.box = { t: [], b: null };
  }

  join(res, main, codes) {
    const s = { res, main, codes };
    this.screens.add(s);
    res.on('close', () => { this.screens.delete(s); this.sync(); });
    this.sync();
    this.tell(s, { s: this.state, why: this.why });
  }

  want() {
    const w = new Set();
    for (const s of this.screens) if (s.main) { w.add(`H0STCNT0|${s.main}`); w.add(`H0STASP0|${s.main}`); }
    for (const s of this.screens) for (const c of s.codes) if (w.size < 40) w.add(`H0STCNT0|${c}`);
    return w;
  }

  async sync() {
    if (!this.screens.size) { clearTimeout(this.idle); this.idle = setTimeout(() => { if (!this.screens.size) this.close(); }, 5000); return; }
    if (!this.ws) return this.open();
    if (this.state !== 'on' || this.busy) { this.again = true; return; }
    this.busy = true;
    const w = this.want();
    for (const k of [...this.on]) if (!w.has(k)) { this.send(k, '2'); this.on.delete(k); await sleep(60); }
    for (const k of w) if (!this.on.has(k)) { this.send(k, '1'); this.on.add(k); await sleep(60); }
    this.busy = false;
    if (this.again) { this.again = false; this.sync(); }
  }

  send(k, type) {
    const [tr_id, tr_key] = k.split('|');
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ header: { approval_key: this.pass, custtype: 'P', tr_type: type, 'content-type': 'utf-8' }, body: { input: { tr_id, tr_key } } }));
  }

  async open() {
    if (this.opening) return;
    this.opening = true;
    // 장중에는 호가가 쉬지 않고 옴. 45초 넘게 조용하면 끊긴 것으로 보고 다시 이음
    this.watch ??= setInterval(() => {
      const d = new Date(Date.now() + 9 * HOUR);
      const m = d.getUTCHours() * 60 + d.getUTCMinutes();
      if (this.state === 'on' && this.ws && Date.now() - this.beat > 45 * SEC && d.getUTCDay() % 6 && m > 540 && m < 930) this.ws.close();
    }, 10 * SEC).unref();
    try {
      this.pass = await this.kis.approval();
      const ws = (this.ws = new WebSocket(this.kis.host.live));
      ws.onopen = () => { this.on.clear(); this.fails = 0; this.beat = Date.now(); this.set('on'); this.sync(); };
      ws.onmessage = (e) => { this.beat = Date.now(); this.read(String(e.data)); };
      ws.onerror = () => {};
      ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; this.on.clear(); this.busy = false; if (this.state !== 'refused') this.set('off', '실시간 연결이 끊겨서 다시 잇는 중이에요.'); this.retry(); };
    } catch (e) {
      this.set('off', say(e));
      this.retry();
    } finally {
      this.opening = false;
    }
  }

  retry() {
    clearTimeout(this.later);
    this.fails = (this.fails ?? 0) + 1;
    if (this.screens.size) this.later = setTimeout(() => this.sync(), Math.min(60_000, 2000 * 2 ** Math.min(5, this.fails)));
  }

  read(raw) {
    if (raw[0] !== '0' && raw[0] !== '1') {
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (m.header?.tr_id === 'PINGPONG') return void this.ws?.send(raw);
      const msg = m.body?.msg1 ?? '';
      if (m.body?.rt_cd && m.body.rt_cd !== '0' && !/ALREADY IN SUBSCRIBE/i.test(msg)) {
        this.why = /ALREADY IN USE/i.test(msg) ? '이 열쇠가 다른 곳에서 실시간 시세를 받고 있어요.' : msg;
        if (/ALREADY IN USE|invalid approval/i.test(msg)) this.set('refused', this.why);
      }
      return;
    }
    const [, tr, count, body] = raw.split('|');
    const f = body.split('^');
    const n = Number(count) || 1;
    if (tr === 'H0STCNT0') {
      const size = Math.floor(f.length / n);
      for (let i = 0; i < n; i++) {
        const r = f.slice(i * size, (i + 1) * size);
        this.box.t.push([r[0], r[1], +r[2], +r[7], +r[8], +r[9], +r[12], +r[13], +r[14], +r[18], r[21]]); // 코드, 시각, 값, 시가, 고가, 저가, 수량, 누적 수량, 누적 대금, 체결강도, 1 매수 5 매도
      }
    } else if (tr === 'H0STASP0') {
      const pair = (p, q) => Array.from({ length: 10 }, (_, i) => [+f[p + i], +f[q + i]]);
      this.box.b = { ...this.box.b, [f[0]]: { asks: pair(3, 23), bids: pair(13, 33), hour: f[2] } };
    }
    this.flush ??= setTimeout(() => { this.flush = null; const m = this.box; this.box = { t: [], b: null }; for (const s of this.screens) this.tell(s, m); }, 120);
  }

  set(state, why = '') {
    this.state = state;
    this.why = why;
    for (const s of this.screens) this.tell(s, { s: state, why });
  }

  tell(s, m) { s.res.write(`data: ${JSON.stringify(m)}\n\n`); }

  close() {
    clearTimeout(this.later);
    const ws = this.ws;
    this.ws = null;
    this.on.clear();
    this.state = 'off';
    ws?.close();
  }
}

// 모든 종목의 이름과 업종. 누구나 받을 수 있는 공개 파일이라 열쇠가 필요 없음
async function unzip(name) {
  const r = await fetch(MASTER + name, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw Error(name);
  return new TextDecoder('euc-kr').decode(unzipFirst(Buffer.from(await r.arrayBuffer()))).split(/\r?\n/).filter(Boolean);
}
const symbols = () => daily('symbols', async () => {
  const [sectors, kospi, kosdaq, ...rest] = await Promise.all([unzip('idxcode.mst.zip'), unzip('kospi_code.mst.zip'), unzip('kosdaq_code.mst.zip'), unzip('nasmst.cod.zip'), unzip('nysmst.cod.zip'), unzip('amsmst.cod.zip')]);
  const names = Object.fromEntries(sectors.map((s) => [s.slice(1, 5), s.slice(5).trim()]));
  // 줄 끝의 칸 너비. 15칸짜리가 상장주식수(천 주)
  const W = { 227: [2, 1, 4, 4, 4, ...Array(26).fill(1), 9, 5, 5, 1, 1, 1, 2, 1, 1, 1, 2, 2, 2, 3, 1, 3, 12, 12, 8], 221: [2, 1, 4, 4, 4, ...Array(21).fill(1), 9, 5, 5, 1, 1, 1, 2, 1, 1, 1, 2, 2, 2, 3, 1, 3, 12, 12, 8] };
    const korea = (L, tail, board) => L.flatMap((s) => {
      const t = s.slice(-tail);
      const group = t.slice(0, 2);
      const code = s.slice(0, 9).trim();
      if (!/^\d[0-9A-Z]{5}$/.test(code) || !['ST', 'EF', 'RT', 'DR', 'FS'].includes(group)) return []; // 주식, ETF, 리츠, 외국 회사만
      const sector = [t.slice(7, 11), t.slice(3, 7)].find((c) => names[c] && !/^0*$/.test(c)) ?? '';
      const from = W[tail].reduce((a, b) => a + b, 0);
      return [[code, s.slice(21, -tail).trim(), board, group, sector, Number(t.slice(from, from + 15)) / 1e5]];
    });
    const america = rest.flatMap((L, k) => L.flatMap((s) => { const c = s.split('\t'); return c[8] === '2' || c[8] === '3' ? [[c[4], (c[6] || c[7]).trim(), ['NAS', 'NYS', 'AMS'][k], c[8] === '3' ? 'EF' : 'ST', '']] : []; }));
    return { names, list: [...korea(kospi, 227, '코스피'), ...korea(kosdaq, 221, '코스닥'), ...america] };
});

// 화면마다 답장 통로를 하나씩 둠. 브라우저는 한 곳에 여섯 개까지만 연결할 수 있어서,
// 질문은 모아서 짧게 보내고(ask) 답은 이 통로(answers)로 받음. 그래서 급하지 않은 질문이 급한 질문의 자리를 막지 않음
const rooms = new Map();
const readBody = async (req) => { let s = ''; for await (const c of req) { s += c; if (s.length > 300_000) throw Error('너무 길어요.'); } return JSON.parse(s); };

export function marketData(test = {}) {
  let one = null;
  let why = '';
  return {
    name: 'market-data-read-only',
    apply: 'serve',
    configureServer(server) {
      const e = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ['KIS_', 'DART_', 'ECOS_']), ...test.env };
      const dart = e.DART_API_KEY?.trim() ? new Dart(e.DART_API_KEY.trim()) : null;
      const ecos = e.ECOS_API_KEY?.trim() ? new Ecos(e.ECOS_API_KEY.trim()) : null;
      const [key, secret] = [(e.KIS_APP_KEY ?? '').trim(), (e.KIS_APP_SECRET ?? '').trim()];
      const env = e.KIS_ENV?.trim() === 'mock' ? 'mock' : 'real';
      if (key && secret) one = new Kis(key, secret, env, test.host);
      else why = '.env 파일에 한국투자증권 열쇠가 없어요.';
      server.httpServer?.on('close', () => one?.close());
      // test.account는 가짜 증권사로 주문을 시험할 때만 씀. 그때는 진짜 열쇠가 주문 쪽으로 가지 않음
      const t = test.account;
      attachAccount(server, t ? new Kis('test', 'test', 'real', t.host) : one, t ? { ...e, ...t.env } : e, { say, symbols, now: t?.now, fake: !!t });

      // 이름과 값으로 자료 하나를 받아 옴. 표에 있는 이름과 모양이 맞는 값만 받음
      const answer = async (name, args, p = 1, who = '') => {
        for (const [k, v] of Object.entries(args)) if (!Object.hasOwn(SHAPE, k) || typeof v !== 'string' || !SHAPE[k].test(v)) throw Object.assign(fault(`${k} 값이 맞지 않아요.`), { status: 400 });
        if (name === 'company' || name === 'filings') {
          if (!dart) throw Object.assign(fault('.env 파일에 금융감독원 열쇠(DART_API_KEY)가 없어요.', 'key'), { status: 503 });
          return name === 'company' ? dart.company(args.code, args.kind === '1') : { list: await dart.filings(args.code, args.from, args.to) };
        }
        if (name === 'rate') {
          if (!ecos) throw Object.assign(fault('.env 파일에 한국은행 열쇠(ECOS_API_KEY)가 없어요.', 'key'), { status: 503 });
          return ecos.rate();
        }
        if (!one) throw Object.assign(fault(why), { status: 503 });
        if (!Object.hasOwn(READ, name)) throw Object.assign(fault('없는 자료예요.'), { status: 404 });
        return { ...(await one.ask(name, args, p, who)), delay: one.delay };
      };

      server.middlewares.use('/local/market', async (req, res) => {
        const send = (code, body) => { res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)); };
        // 이 화면이 아닌 다른 사이트가 몰래 부르지 못하게 막음
        const site = req.headers['sec-fetch-site'];
        const url = new URL(req.url, 'http://x');
        const name = url.pathname.slice(1);
        const args = Object.fromEntries(url.searchParams);
        if (req.method !== (name === 'ask' ? 'POST' : 'GET') || (site && site !== 'same-origin' && site !== 'none')) return send(403, { why: '허용하지 않은 요청이에요.' });
        try {
          if (name === 'symbols') return send(200, await symbols());
          if (name === 'status') {
            const more = { dart: !!dart, ecos: !!ecos };
            if (!one) return send(200, { ready: false, why, ...more });
            try { await one.token(); } catch (x) { return send(200, { ready: false, env, why: say(x), ...more }); }
            if (args.log) more.log = one.log;
            return send(200, { ready: true, env, live: one.live.state, beat: one.live.beat ? Date.now() - one.live.beat : null, cap: one.cap, refused: one.refused ?? 0, waiting: one.line.length, ...more });
          }
          if (name === 'answers' || name === 'ask') {
            if (!/^[0-9a-f]{16}$/.test(args.sid ?? '')) return send(400, { why: '화면 번호가 맞지 않아요.' });
            const { sid } = args;
            const leave = (room) => { for (const id of room.open) one?.leave(`${sid} ${id}`); rooms.delete(sid); };
            if (name === 'answers') {
              const room = rooms.get(sid) ?? { open: new Set() };
              clearTimeout(room.end);
              room.res = res;
              rooms.set(sid, room);
              res.on('close', () => { if (room.res === res) { room.res = null; room.end = setTimeout(() => leave(room), 4000); } });
              res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
              return res.write('retry: 500\ndata: {"hi":1}\n\n');
            }
            const room = rooms.get(sid);
            if (!room) return send(409, { why: '답장 통로가 없어요.' });
            const { ask = [], up = [], off = [] } = await readBody(req);
            for (const id of off) { one?.leave(`${sid} ${id}`); room.open.delete(id); }
            for (const [id, p] of up) one?.hurryBy(`${sid} ${id}`, Number(p));
            for (const [id, what, a, p] of ask) {
              room.open.add(id);
              const done = (m) => { if (room.open.delete(id)) room.res?.write(`data: ${JSON.stringify({ id, ...m })}\n\n`); };
              answer(String(what), a ?? {}, Math.min(3, Math.max(0, Number(p) || 0)), `${sid} ${id}`).then((v) => done({ v }), (x) => done({ why: x.kis ? x.message : say(x), code: x?.code ?? '' }));
            }
            res.statusCode = 204; // 보낼 것이 없는 답이라 연결이 바로 빔
            return res.end();
          }
          if (name === 'live') {
            if (!one) return send(503, { why });
            const ok = (c) => /^\d[0-9A-Z]{5}$/.test(c);
            res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
            return one.live.join(res, ok(args.main ?? '') ? args.main : '', (args.codes ?? '').split('.').filter(ok));
          }
          const { p = '1', ...rest } = args;
          return send(200, await answer(name, rest, Number(p) || 0));
        } catch (x) {
          return send(x?.status ?? 502, { why: say(x), code: x?.code ?? '' });
        }
      });
    },
  };
}
