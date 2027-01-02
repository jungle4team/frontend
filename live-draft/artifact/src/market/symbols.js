// 종목. 목록은 백엔드의 종목 마스터(GET /api/stocks)만 씀. 여기에 종목을 적어 두지 않음.
// 마스터에 없는 코드는 다른 종목으로 바꾸지 않고 모르는 종목으로 둠
let lines = new Map(); // 코드 → [코드, 이름, 시장, 종류, 섹터 이름, 백엔드 종목 id]
const map = new Map(); // 한 번 찾아본 종목. 시세를 받으며 알게 된 것(경고, 상장주식수)을 붙여 둠
/* 사람이 줄여 부르는 이름. 마스터에 있는 종목에만 붙음 */
const NICK = new Map([
  ['005930', ['삼전']],
  ['000660', ['하이닉스', '닉스', '하닉']],
  ['035420', ['네이버', '네버']],
  ['373220', ['엘지에너지솔루션', '엘지엔솔', 'lg엔솔', '엔솔']],
  ['005380', ['현대자동차', '현차']],
  ['000270', ['기아차']],
  ['105560', ['kb금융지주']],
  ['017670', ['skt']],
  ['015760', ['한전']],
  ['033780', ['케이티앤지']],
  ['012450', ['한화에어로']],
  ['010140', ['삼성중공']],
  ['329180', ['현대중공업']],
  ['034020', ['두에빌', '두빌', '두산에너빌']],
  ['247540', ['에코비엠', '에코프로bm']],
  ['096770', ['sk이노']],
]);
const NOBUY = '레버리지·인버스 상품은 교육을 마친 사람만 살 수 있어요.';
const GEAR = /레버리지|인버스|2X|곱버스/i;

export function useMaster(rows) {
  map.clear();
  lines = new Map(rows.map((r) => [r.symbol, [r.symbol, r.name, r.market === 'KOSDAQ' ? '코스닥' : '코스피', { ETF: 'EF', REIT: 'RT', OTHER: 'FS' }[r.stockType] ?? 'ST', r.sector?.name ?? '', r.id]]));
}
export const known = (code) => lines.has(code);
export function sym(code) {
  const s = map.get(code), x = lines.get(code);
  if (s) return s;
  if (!x) return { code, name: code, region: 'KR', board: '', sector: '기타', alias: [], lost: true };
  const [, name, board, group, sector, id] = x, etf = group === 'EF';
  const v = { code, id, name, region: 'KR', board: etf ? `${board} ETF` : board, sector: etf ? 'ETF' : sector || '기타', alias: [name.toLowerCase().replace(/\s/g, ''), ...(NICK.get(code) ?? [])], ...(etf && GEAR.test(name) && { noBuy: NOBUY }) };
  map.set(code, v);
  return v;
}
/* 시세나 잔고를 받다가 알게 된 것을 채움. 목록에 없던 종목은 이름을 알 때만 넣음 */
export function learn(code, more) {
  if (!lines.has(code)) { if (!more.name) return; lines.set(code, [code, more.name, '', 'ST', '', null]); }
  Object.assign(sym(code), Object.fromEntries(Object.entries(more).filter(([k, v]) => k !== 'name' && (v !== undefined || k === 'warn' || k === 'blocked'))));
}
/* 같은 섹터의 주식 n개. 코드가 앞선 것부터 (오래전에 상장한 회사가 앞에 옴) */
export function sameSector(code, n) {
  const mine = lines.get(code)?.[4]; if (!mine) return [];
  return [...lines.values()].filter((x) => x[4] === mine && x[3] === 'ST' && x[0] !== code && x[0].endsWith('0')).sort((a, b) => a[0].localeCompare(b[0])).slice(0, n).map((x) => x[0]);
}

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
// 말에 섞인 종목 찾기. 긴 이름부터 맞춰서 "한화시스템"이 다른 이름에 걸리지 않게 함.
// 전체 목록에서는 다른 말과 헷갈리지 않게 세 글자가 넘는 국내 회사 이름만 찾음
// 이름 뒤에 이런 말이 바로 붙으면 다른 회사임. '삼성중공업'의 앞 두 글자만 듣고 삼성전자로 정하지 않게 함.
// 긴 이름이 먼저 맞아서 여기까지 오지 않음
const KIN = '중공업|생명|화재|물산|카드|증권(?!사|가)|투자증권|전기(?!차)|sdi|sds|에스디아이|에스디에스|바이오(?!주)|에피스|엔지니어링|e&a|이앤에이|제약|공조|뱅크|페이|게임즈|모빌리티|머티|에이치엔|기술(?!적|주)|kps|산업(?!용)';
const OTHER = Object.fromEntries(['삼성', '현대차', '현대자동차', '카카오', '에코프로', '셀트리온', '한전', '한국전력'].map((a) => [a, new RegExp(`${a}(?:${KIN})`)]));
const plain = (text) => text.toLowerCase().replace(/차트/g, '|').replace(/\s/g, ''); // "현대 차트"가 현대차로 들리지 않게
// 종목 이름 같은데 목록에서 못 찾은 말. 없으면 ''
export function missedSym(text) {
  let t = plain(text);
  for (const c of findSyms(text)) for (const a of [sym(c).name.toLowerCase().replace(/\s/g, ''), ...sym(c).alias]) if (!OTHER[a]?.test(t)) t = t.replaceAll(a, '|');
  for (const re of Object.values(OTHER)) { const m = re.exec(t); if (m) return m[0]; }
  return /삼성|현대|한화|롯데|두산|포스코/.exec(t)?.[0] ?? ''; // 회사 묶음 이름만 말하면 어느 회사인지 되물음
}
export function findSyms(text) {
  let t = plain(text);
  const out = [];
  const names = spoken(text);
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
  const rank = (name, code, group) => (name === t || code.toLowerCase() === t ? 0 : name.startsWith(t) ? 1 : 2) + (group === 'ST' ? 0 : 3), out = [];
  for (const [code, name, , group] of lines.values()) { const a = name.toLowerCase().replace(/\s/g, ''); if (code.toLowerCase().startsWith(t) || a.includes(t) || NICK.get(code)?.some((x) => x.includes(t))) out.push([rank(a, code, group) + name.length / 100, code]); }
  return out.sort((a, b) => a[0] - b[0]).slice(0, 40).map((x) => sym(x[1]));
};
