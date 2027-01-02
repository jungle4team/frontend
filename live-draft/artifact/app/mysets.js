// 블록 모음: 여러 블록을 자리째로 한 번에 넣음. 정해 둔 것과 사용자가 저장한 것
import { BANK, key, load, save } from './core.js';
import { PRESETS, usable, valid } from './layout.js';

const KEY = key('draft4-mysets');
export const SETS = [
  { id: 'trade', name: '차트·호가·주문', about: '매매할 때 쓰는 세 블록', items: [['chart', 0, 0, 28, 16], ['book', 28, 0, 10, 16], ['order', 38, 0, 10, 16]] },
  { id: 'duo', name: '두 종목 비교', about: '차트와 호가를 나란히', items: [['chart~2', 0, 0, 23, 13, { s: '005930' }], ['line', 23, 0, 1, 24, { d: 'v' }], ['chart~3', 24, 0, 24, 13, { s: '000660' }], ['book', 0, 13, 23, 11, { s: '005930' }], ['book~2', 24, 13, 24, 11, { s: '000660' }]] },
  { id: 'tabbed', name: '탭으로 보는 종목 분석', about: '호가·체결, 투자자, 정보를 한자리에서', items: [['tabs', 0, 0, 24, 16, { n: ['호가·체결', '투자자', '종목 정보'] }], ['book', 0, 1, 12, 15, { p: 'tabs', g: 0 }], ['trades', 12, 1, 12, 15, { p: 'tabs', g: 0 }], ['flow', 0, 1, 24, 15, { p: 'tabs', g: 1 }], ['info', 0, 1, 24, 15, { p: 'tabs', g: 2 }]] },
  { id: 'crash', name: '급락 점검', about: '관심종목, 차트, 종목 정보, 움직임, 수급', items: PRESETS.crash.my() },
  { id: 'account', name: '내 계좌 모음', about: '자산, 보유, 주문 내역', items: PRESETS.account.my() },
];
export const userSets = () => { const L = BANK.userId ? load(KEY, []) : []; return Array.isArray(L) ? L.map(s => ({ ...s, items: usable(s?.items) })).filter(s => s.name && valid(s.items) && s.items.length) : [] };
/* tpl은 탭 나누기를 통째로 저장한 내 템플릿 */
export function saveSet(name, items, tpl) { if (BANK.userId) save(KEY, [{ id: 'u' + Date.now().toString(36), name: name.slice(0, 14), items, ...(tpl && { tpl: 1 }) }, ...userSets()].slice(0, 20)) }
export function dropSet(id) { if (BANK.userId) save(KEY, userSets().filter(s => s.id !== id)) }
