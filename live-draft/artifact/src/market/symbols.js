// 화면에서 쓰는 종목. 가격은 예시 시세가 시작하는 값이고, 실제 시세를 연결하면 쓰지 않음
const NOBUY = '레버리지와 인버스 ETF는 사전교육이 필요해서 새로 살 수 없어요. 가진 것은 팔 수 있어요.';
// type Row = [code: string, name: string, base: number, sector: string, shares: number, about: string, alias?: string[], more?: Partial<Sym>];
const KR = [
  ['005930', '삼성전자', 72400, '반도체', 59.7, '메모리와 파운드리 반도체, 스마트폰, 가전을 만들어요.', ['삼성', '삼전']],
  ['000660', 'SK하이닉스', 186600, '반도체', 7.28, 'D램과 낸드 메모리, HBM을 만들어요.', ['하이닉스', '닉스', '하닉']],
  ['035420', 'NAVER', 198100, '인터넷', 1.58, '검색, 커머스, 핀테크, 콘텐츠 서비스를 해요.', ['네이버', '네버']],
  ['035720', '카카오', 39850, '인터넷', 4.42, '메신저를 바탕으로 콘텐츠와 핀테크 서비스를 해요.'],
  ['373220', 'LG에너지솔루션', 340000, '2차전지', 2.34, '전기차와 에너지 저장장치용 배터리를 만들어요.', ['엘지에너지솔루션', '엘지엔솔', 'lg엔솔', '엔솔']],
  ['005380', '현대차', 242000, '자동차', 2.05, '완성차를 만들고 자동차 금융을 해요.', ['현대자동차', '현차']],
  ['000270', '기아', 98300, '자동차', 3.98, '완성차를 만들어요.', ['기아차']],
  ['105560', 'KB금융', 96400, '금융', 3.82, '은행, 증권, 보험, 카드를 가진 금융지주예요.', ['kb금융지주', '국민은행']],
  ['055550', '신한지주', 54900, '금융', 5.0, '은행, 카드, 증권을 가진 금융지주예요.'],
  ['017670', 'SK텔레콤', 57200, '통신', 2.15, '이동통신과 AI 데이터센터 사업을 해요.', ['skt']],
  ['015760', '한국전력', 28500, '유틸리티', 6.42, '전기를 사서 전국에 공급해요.', ['한전']],
  ['033780', 'KT&G', 128000, '필수소비재', 1.1, '담배와 건강기능식품을 만들어요.', ['케이티앤지']],
  ['000100', '유한양행', 127900, '바이오', 0.8, '의약품을 만들고 신약을 개발해요.'],
  ['068270', '셀트리온', 176300, '바이오', 2.17, '바이오의약품을 개발하고 만들어요.'],
  ['196170', '알테오젠', 362000, '바이오', 0.53, '바이오의약품 기술을 개발해요.', [], { board: '코스닥' }],
  ['012450', '한화에어로스페이스', 412000, '방산', 0.51, '항공 엔진과 지상 방산 장비를 만들어요.', ['한화에어로']],
  ['272210', '한화시스템', 31250, '방산', 1.89, '방산 전자 장비와 정보기술 서비스를 해요.'],
  ['064350', '현대로템', 98700, '방산', 1.09, '철도 차량과 방산 장비를 만들어요.'],
  ['042660', '한화오션', 52800, '조선', 3.06, '선박과 해양 설비를 만들어요.'],
  ['010140', '삼성중공업', 15790, '조선', 8.8, 'LNG 운반선과 해양 플랜트를 만들어요.', ['삼성중공']],
  ['329180', 'HD현대중공업', 318500, '조선', 0.89, '선박과 엔진을 만들어요.', ['현대중공업']],
  ['034020', '두산에너빌리티', 24350, '원전', 6.4, '발전 설비와 원전 기자재를 만들어요.', ['두에빌', '두빌', '두산에너빌']],
  ['086520', '에코프로', 71400, '2차전지', 1.33, '2차전지 소재 회사를 거느린 지주회사예요.', [], { board: '코스닥' }],
  ['247540', '에코프로비엠', 118200, '2차전지', 0.98, '2차전지 양극재를 만들어요.', ['에코비엠', '에코프로bm'], { board: '코스닥' }],
  ['096770', 'SK이노베이션', 112400, '정유·화학', 1.51, '정유, 석유화학, 배터리 사업을 해요.', ['sk이노']],
  ['900001', '한빛테크', 8410, 'IT 부품', 0.31, '화면을 확인하려고 넣은 가상 종목이에요.', [], { board: '코스닥', warn: '투자주의', demo: true }],
  ['122630', 'KODEX 레버리지', 18950, 'ETF', 1.2, '코스피200의 하루 등락을 두 배로 따라가는 ETF예요.', ['레버리지'], { board: '코스피 ETF', noBuy: NOBUY }],
];
const US = [
  ['NVDA', '엔비디아', 132.4, '반도체', 244, 'GPU와 AI 가속기를 만들어요.', ['nvidia', '젠슨', '엔비']],
  ['AAPL', '애플', 228.1, '소비자 전자기기', 149, 'iPhone, Mac과 서비스를 만들어요.', ['apple']],
  ['TSLA', '테슬라', 251.3, '자동차', 32, '전기차와 에너지 저장장치를 만들어요.', ['tesla']],
];
const make = (region, board) => ([code, name, base, sector, shares, about, alias = [], more = {}]) => ({
  code, name, base, sector, shares, about, region, board,
  alias: [name.toLowerCase().replace(/\s/g, ''), ...alias],
  ...more,
});

export const SYMS = [...KR.map(make('KR', '코스피')), ...US.map(make('US', 'NASDAQ'))];
const map = new Map(SYMS.map((s) => [s.code, s]));
const BASE = new Set(map.keys()); // 처음부터 있던 종목. map에는 한 번 찾아본 종목도 쌓이므로 둘을 섞지 않음

// 모든 종목 목록 (실제 시세를 쓸 때만). 한 줄은 [코드, 이름, 시장, 종류, 업종 번호, 상장주식수(억 주)]
// type Line = [code: string, name: string, board: string, group: string, sector: string, shares?: number];
let lines = new Map();
let sectors = {};
export function setMaster(v) {
  lines = new Map(v.list.map((x) => [x[0], x]));
  sectors = v.names;
  for (const s of SYMS) { const x = lines.get(s.code); if (x) Object.assign(s, s.region === 'US' ? { ex: x[2] } : { sectorCode: x[4] || undefined, board: s.sector === 'ETF' ? s.board : x[2], ...(x[5] && { shares: x[5] }) }); }
}
const US_EX = { NAS: 'NASDAQ', NYS: 'NYSE', AMS: 'AMEX' };
const GEAR = /레버리지|인버스|2X|곱버스/i;
// 팀 백엔드를 쓸 때는 백엔드의 종목 마스터(GET /api/stocks)만 씀. 위에 적어 둔 예시 종목은 모두 잊고, 줄여 부르는 이름만 마스터에 있는 종목에 붙임
let strict = false;
const VAGUE = new Set(['삼성', '레버리지', '국민은행']); // 여러 회사를 뜻할 수 있는 말
const NICK = new Map(SYMS.filter((s) => !s.demo).map((s) => [s.code, s.alias.filter((a) => !VAGUE.has(a) && a !== s.name.toLowerCase().replace(/\s/g, ''))]));
export function useMaster(rows, extra = new Map()) { // extra: 채우기를 켰을 때 증권사 목록에서 온 [업종 번호, 상장주식수(억 주)]
  strict = true;
  SYMS.splice(0);
  map.clear();
  BASE.clear();
  sectors = Object.fromEntries(rows.filter((r) => r.sector).map((r) => [r.sector.code, r.sector.name]));
  lines = new Map(rows.map((r) => [r.symbol, [r.symbol, r.name, r.market === 'KOSDAQ' ? '코스닥' : '코스피', { ETF: 'EF', REIT: 'RT', OTHER: 'FS' }[r.stockType] ?? 'ST', r.sector?.code ?? '', extra.get(r.symbol)?.[1] ?? 0, extra.get(r.symbol)?.[0] ?? '']]));
}
// 마스터에 없는 코드. 다른 종목으로 바꿔 보여 주지 않음
const lost = (code) => ({ code, name: code, base: 0, shares: 0, region: 'KR', board: '', sector: '기타', about: '', alias: [], lost: true });
// 두 글자 이름(기아, 농심)은 낱말로 따로 있을 때만. 흔한 말과 같은 이름은 빼 둠
const COMMON = new Set(['대상', '미래', '선진', '진도', '한국', '대한', '세기', '동방', '화신', '국보', '보해', '하이']);
const spoken = (text) => {
  const t = plain(text), out = [];
  for (const [code, a] of NICK) if (lines.has(code)) for (const x of a) if (t.includes(x)) out.push([x, code]);
  for (const [code, name, , group] of lines.values()) {
    const a = name.toLowerCase().replace(/\s/g, '');
    if (t.includes(code.toLowerCase())) out.push([code.toLowerCase(), code]);
    if (a.length > (group === 'EF' ? 4 : 2) ? t.includes(a) : group === 'ST' && a.length === 2 && !COMMON.has(a) && new RegExp(`(^|\\s)${a}(은|는|이|가|을|를|도|의|랑|와|과)?(\\s|$)`).test(text)) out.push([a, code]);
  }
  return out;
};
const fromLine = ([code, name, board, group, sector, shares = 0, kis]) => {
  const us = board in US_EX;
  const etf = group === 'EF';
  return {
    code, name, base: 0, shares, region: us ? 'US' : 'KR', board: us ? US_EX[board] : etf ? `${board} ETF` : board, sector: etf ? 'ETF' : us ? '미국 주식' : sectors[sector] ?? '기타', sectorCode: (strict ? kis : sector) || undefined, ...(us && { ex: board }),
    about: '', alias: [name.toLowerCase().replace(/\s/g, ''), ...(strict ? NICK.get(code) ?? [] : [])], ...(etf && GEAR.test(name) && { noBuy: NOBUY }),
  };
};
export const known = (code) => map.has(code) || lines.has(code);
export function sym(code) {
  const s = map.get(code);
  if (s) return s;
  const x = lines.get(code);
  if (!x) return strict ? lost(code) : map.get('005930');
  const v = fromLine(x);
  map.set(code, v);
  return v;
}
// 시세를 받다가 알게 된 것을 채워 넣음 (상장주식수, 경고 표시, 목록에 없던 종목)
export function learn(code, more, demo = false) {
  if (!known(code)) { if (!more.name) return; const us = more.region === 'US'; map.set(code, { code, name: more.name, base: 0, shares: 0, region: us ? 'US' : 'KR', board: us ? 'NASDAQ' : '코스피', sector: us ? '미국 주식' : '기타', about: '', alias: [more.name.toLowerCase().replace(/\s/g, '')], ...more }); return; }
  const s = sym(code);
  if (s.demo && !demo) return;
  for (const [k, v] of Object.entries(more)) if (k !== 'name' && (v !== undefined || k === 'warn' || k === 'blocked')) (s)[k] = v;
}
export const exchangeOf = (code) => sym(code).ex ?? 'NAS';
export const sectorOf = (code) => sym(code).sector;
export const isUS = (code) => sym(code).region === 'US';
export const WATCH_KR = ['005930', '000660', '373220', '035420', '035720', '105560', '005380', '000100', '017670', '015760', '033780', '900001'];
export const WATCH_US = ['NVDA', 'AAPL', 'TSLA'];

// 말에 섞인 종목 찾기. 긴 이름부터 맞춰서 "한화시스템"이 다른 이름에 걸리지 않게 함.
// 전체 목록에서는 다른 말과 헷갈리지 않게 세 글자가 넘는 국내 회사 이름만 찾음
// 이름 뒤에 이런 말이 바로 붙으면 다른 회사임. '삼성중공업'의 앞 두 글자만 듣고 삼성전자로 정하지 않게 함.
// 전체 목록이 있으면 긴 이름이 먼저 맞아서 여기까지 오지 않음
const KIN = '중공업|생명|화재|물산|카드|증권(?!사|가)|투자증권|전기(?!차)|sdi|sds|에스디아이|에스디에스|바이오(?!주)|에피스|엔지니어링|e&a|이앤에이|제약|공조|뱅크|페이|게임즈|모빌리티|머티|에이치엔|기술(?!적|주)|kps|산업(?!용)';
const OTHER = Object.fromEntries(['삼성', '현대차', '현대자동차', '카카오', '에코프로', '셀트리온', '한전', '한국전력'].map((a) => [a, new RegExp(`${a}(?:${KIN})`)]));
const plain = (text) => text.toLowerCase().replace(/차트/g, '|').replace(/\s/g, ''); // "현대 차트"가 현대차로 들리지 않게
// 종목 이름 같은데 목록에서 못 찾은 말. 없으면 ''
export function missedSym(text) {
  let t = plain(text);
  for (const c of findSyms(text)) for (const a of [sym(c).name.toLowerCase().replace(/\s/g, ''), ...sym(c).alias]) if (!OTHER[a]?.test(t)) t = t.replaceAll(a, '|');
  for (const re of Object.values(OTHER)) { const m = re.exec(t); if (m) return m[0]; }
  return (strict && /삼성|현대|한화|롯데|두산|포스코/.exec(t)?.[0]) || ''; // 회사 묶음 이름만 말하면 어느 회사인지 되물음
}
export function findSyms(text) {
  let t = plain(text);
  const out = [];
  const names = strict ? spoken(text) : SYMS.flatMap((s) => [...s.alias, s.code.toLowerCase()].map((a) => [a, s.code]));
  if (!strict) for (const [code, name, , group] of lines.values()) if (group === 'ST' && /^\d/.test(code) && !BASE.has(code) && name.length > 2) { const a = name.toLowerCase().replace(/\s/g, ''); if (t.includes(a)) names.push([a, code]); }
  for (const [a, code] of names.sort((x, y) => y[0].length - x[0].length))
    if (t.includes(a) && !OTHER[a]?.test(t)) {
      if (!out.includes(code)) out.push(code);
      t = t.replaceAll(a, '|');
    }
  return out;
}
export const search = (q) => {
  const t = q.trim().toLowerCase().replace(/\s/g, '');
  if (!t) return [];
  const mine = SYMS.filter((s) => !(lines.size && s.demo) && (s.code.toLowerCase().startsWith(t) || s.alias.some((a) => a.includes(t))));
  const rest = [];
  for (const x of lines.values()) if (!mine.some((s) => s.code === x[0]) && (x[0].toLowerCase().startsWith(t) || x[1].toLowerCase().replace(/\s/g, '').includes(t) || (strict && NICK.get(x[0])?.some((a) => a.includes(t))))) rest.push(x);
  const rank = (name, code, group = 'ST') => (name === t || code.toLowerCase() === t ? 0 : name.startsWith(t) ? 1 : 2) + (group === 'ST' ? 0 : 3);
  return [...mine.map((s) => [rank(s.alias[0], s.code) - 0.5, s.code]), ...rest.map((x) => [rank(x[1].toLowerCase().replace(/\s/g, ''), x[0], x[3]) + x[1].length / 100, x[0]])].sort((a, b) => a[0] - b[0]).slice(0, 40).map((x) => sym(x[1]));
};
