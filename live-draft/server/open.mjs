// 공공 자료: 금융감독원 OpenDART(재무제표, 공시)와 한국은행 ECOS(기준금리).
// 열쇠는 여기서만 쓰고, 화면에는 정리한 숫자와 제목만 보냄
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DIR = path.join(os.tmpdir(), 'trading-kis');
const fault = (text, code = '') => Object.assign(Error(text), { kis: true, code });
const memo = (globalThis.__openMemo ??= new Map());
const once = (id, keep, load) => {
  const old = memo.get(id);
  if (old && Date.now() - old.at < keep) return old.got;
  const got = load();
  memo.set(id, { at: Date.now(), got });
  got.catch(() => memo.delete(id));
  return got;
};
// 하루에 한 번만 받으면 되는 것은 이 PC의 임시 폴더에도 둠
export const daily = (name, load) => once(name, 12 * HOUR, async () => {
  const file = path.join(DIR, `${name}.json`);
  try {
    if (Date.now() - fs.statSync(file).mtimeMs < 20 * HOUR) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch { /* 아직 없음 */ }
  const v = await load();
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(v));
  return v;
});
export function unzipFirst(b) {
  const i = b.lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2]));
  const off = b.readUInt32LE(i + 42);
  const from = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28);
  const d = b.subarray(from, from + b.readUInt32LE(i + 20));
  return b.readUInt16LE(i + 10) === 8 ? inflateRawSync(d) : d;
}

const num = (s) => (s == null || s === '' || s === '-' ? null : Number(String(s).replace(/[,\s]/g, '')));
const eok = (v) => (v == null || Number.isNaN(v) ? null : v / 1e8); // 원 → 억 원
const REPORT = { year: '11011', q3: '11014', half: '11012', q1: '11013' };

export class Dart {
  constructor(key) {
    this.key = key;
    this.next = 0;
  }

  async get(file, params) {
    const now = Date.now(); // 한꺼번에 몰리지 않게 조금씩 띄움
    const at = Math.max(now, this.next);
    this.next = at + 110;
    if (at > now) await new Promise((r) => setTimeout(r, at - now));
    const r = await fetch(`https://opendart.fss.or.kr/api/${file}?${new URLSearchParams({ crtfc_key: this.key, ...params })}`, { signal: AbortSignal.timeout(20 * SEC) });
    return r;
  }

  async json(file, params) {
    const v = await (await this.get(file, params)).json().catch(() => ({}));
    if (v.status === '013') return null; // 자료 없음
    if (v.status !== '000') throw fault(`금융감독원 공시: ${v.message ?? '답이 이상해요.'}`, v.status);
    return v;
  }

  // 종목 코드 → 금융감독원 회사 번호
  codes() {
    return daily('dart-codes', async () => {
      const b = Buffer.from(await (await this.get('corpCode.xml', {})).arrayBuffer());
      if (b[0] !== 0x50) throw fault(`금융감독원 열쇠를 확인해 주세요. ${(b.toString('utf8').match(/<message>(.*?)<\/message>/) ?? [])[1] ?? ''}`.trim());
      const out = {};
      for (const m of unzipFirst(b).toString('utf8').matchAll(/<corp_code>(\d{8})<\/corp_code>[\s\S]*?<stock_code>\s*([0-9A-Z]{0,6})\s*<\/stock_code>/g)) if (m[2]) out[m[2]] = m[1];
      return out;
    });
  }

  async corp(code) {
    const c = (await this.codes())[code];
    if (!c) throw fault('금융감독원 공시에 없는 종목이에요.', 'none');
    return c;
  }

  // 재무제표 한 벌. 연결이 없으면 개별로
  async sheet(corp, year, report) {
    for (const div of ['CFS', 'OFS']) {
      const v = await this.json('fnlttSinglAcntAll.json', { corp_code: corp, bsns_year: String(year), reprt_code: report, fs_div: div });
      if (v?.list?.length) return { div, list: v.list };
    }
    return null;
  }

  // 가장 최근 사업보고서의 보통주 배당수익률(%). 조건검색에 씀
  payout(code) {
    return daily(`dart-${code}-payout`, async () => {
      const corp = await this.corp(code), d = new Date(Date.now() + 9 * HOUR), year = d.getUTCFullYear() - (d.getUTCMonth() >= 3 ? 1 : 2);
      const v = await this.json('alotMatter.json', { corp_code: corp, bsns_year: String(year), reprt_code: REPORT.year });
      return { value: num(v?.list?.find((x) => /현금배당수익률/.test(x.se) && (!x.stock_knd || /보통/.test(x.stock_knd)))?.thstrm) ?? null };
    });
  }

  // full이면 분기 실적과 배당까지
  company(code, full) {
    return daily(`dart-${code}${full ? '-full' : ''}`, async () => {
      const corp = await this.corp(code);
      const d = new Date(Date.now() + 9 * HOUR);
      let year = d.getUTCFullYear() - (d.getUTCMonth() >= 3 ? 1 : 2); // 사업보고서는 3월 말에 나옴
      let A = await this.sheet(corp, year, REPORT.year);
      if (!A) A = await this.sheet(corp, --year, REPORT.year);
      if (!A) throw fault('아직 낸 사업보고서가 없어요.', 'none');
      const base = read(A.list);
      const years = ['bfefrmtrm', 'frmtrm', 'thstrm'].map((k, i) => ({ label: String(year - 2 + i), ...base(`${k}_amount`) })).filter((y) => y.net != null || y.op != null);
      const l = years[years.length - 1];
      const out = { div: A.div, years: years.map(({ equity, total, liab, ...y }) => y), equity: l?.equity ?? null, debtRatio: l?.liab != null && l?.total ? (l.liab / l.total) * 100 : null, dividend: null, quarters: [] };
      if (!full) return out;
      const [q3, half, q1, div] = await Promise.all([this.sheet(corp, year + 1, REPORT.q3), this.sheet(corp, year + 1, REPORT.half), this.sheet(corp, year + 1, REPORT.q1), this.json('alotMatter.json', { corp_code: corp, bsns_year: String(year), reprt_code: REPORT.year }).catch(() => null)]);
      const y2 = String(year + 1).slice(2);
      const pick = (s, k) => { const v = s && read(s.list)(k); return v && (v.op != null || v.net != null) ? { sales: v.sales, op: v.op, net: v.net } : null; };
      const add = (label, v) => v && out.quarters.push({ label, ...v });
      // 작년 4분기 = 작년 전체 - 작년 3분기까지. 작년 3분기까지의 값은 올해 3분기 보고서에 나란히 적혀 있음
      const upto = q3 ? pick(q3, 'frmtrm_add_amount') : pick(await this.sheet(corp, year, REPORT.q3), 'thstrm_add_amount');
      if (upto && l) add(`${String(year).slice(2)}.4Q`, Object.fromEntries(['sales', 'op', 'net'].map((k) => [k, l[k] == null || upto[k] == null ? null : l[k] - upto[k]])));
      add(`${y2}.1Q`, pick(q1, 'thstrm_amount'));
      add(`${y2}.2Q`, pick(half, 'thstrm_amount'));
      add(`${y2}.3Q`, pick(q3, 'thstrm_amount'));
      const dv = div?.list?.find((x) => /현금배당수익률/.test(x.se) && (!x.stock_knd || /보통/.test(x.stock_knd)));
      out.dividend = num(dv?.thstrm);
      return out;
    });
  }

  filings(code, from, to) {
    return once(`filings ${code} ${from} ${to}`, 3 * MIN, async () => {
      const v = await this.json('list.json', { corp_code: await this.corp(code), bgn_de: from, end_de: to, page_count: '100', sort: 'date', sort_mth: 'desc' });
      return (v?.list ?? []).map((x) => ({ id: x.rcept_no, title: x.report_nm.trim().replace(/\s+/g, ' '), who: x.flr_nm, day: x.rcept_dt }));
    });
  }
}

// 회사마다 계정 이름이 조금씩 달라서, 표준 번호로 먼저 찾고 없으면 이름으로 찾음
function read(list) {
  const find = (sheets, ids, name) => {
    const L = list.filter((x) => sheets.includes(x.sj_div));
    for (const id of ids) { const x = L.find((v) => v.account_id === id); if (x) return x; }
    return name ? L.find((v) => name.test(v.account_nm.replace(/\s/g, ''))) : undefined;
  };
  const IS = ['IS', 'CIS'];
  const at = {
    sales: find(IS, ['ifrs-full_Revenue', 'ifrs_Revenue'], /^(수익\(?매출액\)?|매출액|매출|영업수익|매출및지분법손익)$/),
    op: find(IS, ['dart_OperatingIncomeLoss'], /^영업이익(\(손실\))?$/),
    net: find(IS, ['ifrs-full_ProfitLossAttributableToOwnersOfParent', 'ifrs_ProfitLossAttributableToOwnersOfParent', 'ifrs-full_ProfitLoss', 'ifrs_ProfitLoss'], /^(연결)?(당|분|반)기순이익(\(손실\))?$/),
    equity: find(['BS'], ['ifrs-full_EquityAttributableToOwnersOfParent', 'ifrs_EquityAttributableToOwnersOfParent', 'ifrs-full_Equity', 'ifrs_Equity'], /^자본총계$/),
    total: find(['BS'], ['ifrs-full_Equity', 'ifrs_Equity'], /^자본총계$/),
    liab: find(['BS'], ['ifrs-full_Liabilities', 'ifrs_Liabilities'], /^부채총계$/),
    ppe: find(['BS'], ['ifrs-full_PropertyPlantAndEquipment', 'ifrs_PropertyPlantAndEquipment'], /^유형자산$/),
    recv: find(['BS'], ['ifrs-full_CurrentTradeReceivables', 'dart_ShortTermTradeReceivable', 'ifrs-full_TradeAndOtherCurrentReceivables'], /^매출채권(및기타(유동)?채권)?(,순액)?$/),
    cash: find(['BS'], ['ifrs-full_CashAndCashEquivalents', 'ifrs_CashAndCashEquivalents'], /^현금및현금성자산$/),
    cfo: find(['CF'], ['ifrs-full_CashFlowsFromUsedInOperatingActivities', 'ifrs_CashFlowsFromUsedInOperatingActivities'], /^영업활동(으로인한|에서창출된|의)?(순)?현금흐름$/),
    capex: find(['CF'], ['ifrs-full_PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities', 'ifrs_PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities'], /^유형자산의?(취득|증가)$/),
    dep: find(['CF', ...IS], ['ifrs-full_AdjustmentsForDepreciationExpense', 'ifrs-full_AdjustmentsForDepreciationAndAmortisationExpense', 'ifrs-full_DepreciationExpense'], /^(유형자산)?감가상각비$/),
  };
  const bs = list.filter((x) => x.sj_div === 'BS');
  const loans = bs.filter((x) => /차입금|사채|유동성장기부채/.test(x.account_nm) && !/할인|할증|자산|파생|전환권|총계|합계/.test(x.account_nm));
  const near = bs.filter((x) => /^(단기금융상품|단기금융자산|단기상각후원가금융자산|단기당기손익-?공정가치금융자산|단기투자자산)$/.test(x.account_nm.replace(/\s/g, '')));
  const gains = list.filter((x) => IS.includes(x.sj_div) && /(유형자산|투자부동산|매각예정|종속기업|관계기업).*처분이익/.test(x.account_nm));
  return (k) => {
    const v = (x) => eok(num(x?.[k]));
    const sum = (L) => (L.length ? L.reduce((a, x) => a + (v(x) ?? 0), 0) : null);
    const cash = v(at.cash);
    return {
      sales: v(at.sales), op: v(at.op), net: v(at.net), dep: v(at.dep) == null ? null : Math.abs(v(at.dep)), ppe: v(at.ppe), cfo: v(at.cfo), capex: v(at.capex) == null ? null : Math.abs(v(at.capex)), recv: v(at.recv),
      debt: cash == null ? null : (sum(loans) ?? 0) - cash - (sum(near) ?? 0), once: sum(gains), equity: v(at.equity), total: v(at.total), liab: v(at.liab),
    };
  };
}

export class Ecos {
  constructor(key) { this.key = key; }

  // 한국은행 기준금리: 가장 최근 값과 그 값이 된 날
  rate() {
    return daily('ecos-rate', async () => {
      const day = (t) => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');
      const now = Date.now() + 9 * HOUR;
      const r = await fetch(`https://ecos.bok.or.kr/api/StatisticSearch/${encodeURIComponent(this.key)}/json/kr/1/500/722Y001/D/${day(now - 400 * 24 * HOUR)}/${day(now)}/0101000`, { signal: AbortSignal.timeout(15 * SEC) });
      const v = await r.json().catch(() => ({}));
      const L = v.StatisticSearch?.row;
      if (!L?.length) throw fault(`한국은행 자료: ${v.RESULT?.MESSAGE ?? '답이 이상해요.'}`, v.RESULT?.CODE);
      const last = L[L.length - 1];
      let i = L.length - 1;
      while (i > 0 && L[i - 1].DATA_VALUE === last.DATA_VALUE) i--;
      return { value: Number(last.DATA_VALUE), since: L[i].TIME, before: i > 0 ? Number(L[i - 1].DATA_VALUE) : null };
    });
  }
}
