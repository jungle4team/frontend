// AI 서버가 고른 화면 조작(control_screen)을 말한 차례대로 함. 약속은 ai 레포의 app/agents/ui/schemas.py.
// 단추와 똑같은 함수만 부르고, 종목과 블록과 탭의 이름은 여기서 다시 확인함. 되돌리기는 ai.js의 run이 맡음.
// 주문 단추가 있는 블록, 거래소 바꾸기, 탭 지우기는 넣지 않음. 모르는 일이 오면 하지 않고 알림
import { findSyms, missedSym, sym } from '../src/market/index.js';
import { S, $, NAME, HANDS, STOCK, ALL, josa, pct, cls, p, go } from './core.js';
import { act, INAME, TYPES, maName } from './chart.js';
import { isOn, lay, myTabs, myOpen, myAdd, MYMAX, MIN } from './layout.js';
import { no, need, show, touch, glow, toMy, openTab, names, chartOn, versus, notFound, takeBack, BACK, fn, answer } from './ai.js';
import { usage, logOn, saw } from './log.js';

const flip = o => Object.fromEntries(Object.entries(o).map(([k, n]) => [n, k])), BLOCK = flip(NAME), IND = flip(INAME);
const PAGE = { home: ['home', '홈'], account: ['account', '내 계좌'], my_tab: ['my', '내 탭'], mypage: ['mypage', '마이페이지'], settings: ['settings', '설정'] };
const BIG = ['why', 'flow', 'cmp', 'info'], PANEL = { acSum: 'sum', acHold: 'hold' }; // BIG: 크게 보기 단추가 있는 블록
const ORDER = '주문 블록에는 주문 단추가 있어서 제가 넣지 않아요. 블록 목록에서 직접 넣어 주세요.';
const FEW = { times: 10, kinds: 3 }; // 맞춤 탭을 만들 만큼 썼는지. 임의로 정한 숫자라 기록이 쌓이면 다시 정함

/* 이름 하나에 종목 하나일 때만 받음. 비슷한 종목으로 짐작하지 않음 */
const codeOf = w => { const L = findSyms(String(w ?? '')); return L.length === 1 && !missedSym(String(w)) ? L[0] : null };
async function open(name) {
  const c = codeOf(name); if (!c) return notFound(name); if (c !== S.sym) { await go.sym(c); if (S.sym !== c) return no(`${josa(sym(c).name, '을')} 불러오지 못했어요.`) } return null;
}
const tabName = n => /탭$/.test(n) ? josa(`'${n}'`, '을') : `'${n}' 탭을`;
const list = L => L.join(', ');

const DO = {
  go_page({ page }) {
    const z = PAGE[page]; if (!z) return null; if (z[0] === 'account' || z[0] === 'my') need(); if (S.tab === z[0]) return { t: `지금 보고 있는 화면이 ${josa(z[1], '이에요')}.` };
    if (z[0] === 'my' && !myTabs().length) return no('아직 만든 내 탭이 없어요.\n"차트랑 호가 담은 탭 만들어 줘"처럼 말해 주세요.'); go.tab(z[0]); return { t: `${josa(z[1], '으로')} 옮겼어요.` };
  },
  async show_stock({ stock_name }) {
    const bad = await open(stock_name); if (bad) return bad; if (S.tab === 'my' && !myTabs().some(t => t.on && t.follows)) go.tab('stock'); touch('chart'); return answer(`${sym(S.sym).name} 얼마야`);
  },
  compare_stocks({ stock_name, other_name }) {
    const a = stock_name == null ? S.sym : codeOf(stock_name), b = codeOf(other_name); if (!a || !b) return notFound(a ? other_name : stock_name); return a === b ? no('같은 종목이라 견줄 수 없어요.') : versus(a, b);
  },
  async set_chart(z) {
    const bad = z.stock_name == null ? null : await open(z.stock_name); if (bad) return bad; const on = z.enable ?? [], off = z.disable ?? [], P = z.periods ?? [], did = [];
    if ([...on, ...off].some(n => !IND[n])) return no('없는 지표가 있어서 차트를 바꾸지 않았어요.');
    const have = S.look.on.includes('ma') && !z.clear_all ? S.look.ma : [], next = !P.length ? null : z.ma_mode === 'remove' ? have.filter(n => !P.includes(n)) : z.ma_mode === 'replace' ? P : [...new Set([...have, ...P])];
    if (next?.length > 5) return no(`이동평균선은 다섯 개까지 그릴 수 있어요. 지금은 ${josa(list(have.map(maName)), '이')} 있어요.`);
    chartOn(); touch('chart'); if (z.stock_name != null) did.push(`${josa(sym(S.sym).name, '을')} 띄웠어요`);
    if (z.frame) { act.frame(z.frame); if (S.look.frame !== z.frame) return no('그 봉으로는 바꿀 수 없어요.'); did.push(`${josa(fn(z.frame), '으로')} 바꿨어요`) }
    if (z.clear_all) { act.off(); did.push('지표를 모두 껐어요') }
    off.forEach(n => act.ind(IND[n], false)); if (off.length) did.push(`${josa(list(off), '을')} 껐어요`); on.forEach(n => act.ind(IND[n], true)); if (on.length) did.push(`${josa(list(on), '을')} 켰어요`);
    if (next) { next.length ? act.ma(next) : act.ind('ma', false); did.push(next.length ? `이동평균선은 ${josa(list(S.look.ma.map(maName)), '이에요')}` : '이동평균선을 껐어요') }
    return { t: did.join('. ') + '.' };
  },
  set_chart_style({ chart_type, support_lines }) {
    if (chart_type != null && !TYPES[chart_type]) return null; chartOn(); touch('chart'); const did = [];
    if (chart_type) { act.type(chart_type); did.push(`차트를 ${josa(TYPES[chart_type], '으로')} 바꿨어요`) } if (support_lines != null) { act.ind('sr', support_lines); did.push(`지지선과 저항선을 ${support_lines ? '그렸어요' : '지웠어요'}`) }
    return { t: did.join('. ') + '.' };
  },
  set_block({ block, action }) {
    const k = BLOCK[block], my = S.tab === 'my'; if (!k || !ALL.includes(k)) return null; if (HANDS.has(k)) return no('주문 단추가 있는 블록은 제가 만지지 않아요.\n켜고 끄는 단추를 직접 눌러 주세요.');
    if (PANEL[k] && !my) { if (action === 'hide') return no(`${josa(block, '은')} 내 탭에서만 뺄 수 있어요.`); need(); go.tab('account'); glow($(`.pn[data-p=${PANEL[k]}]`)); saw(k, 'show', 'ai'); return { t: `${josa(block, '을')} 내 계좌에 띄웠어요.` } }
    if (action === 'hide') { if (k === 'chart' && !my) return no('차트는 내 탭에서만 뺄 수 있어요.'); if (!isOn(k)) return { t: `${josa(block, '은')} 꺼져 있어요.` }; go.toggle(k, false, true); return { t: `${josa(block, '을')} 껐어요.` } }
    if (action === 'restore') { if (S.big !== k) return { t: `${josa(block, '은')} 원래 크기예요.` }; go.enlarge(k); return { t: `${josa(block, '을')} 원래 크기로 돌렸어요.` } }
    if (S.big && S.big !== k) go.enlarge(S.big); const was = show(k); if (was == null) return no(`자리가 없어서 ${josa(block, '을')} 켜지 못했어요. 다른 블록을 줄이거나 꺼 주세요.`);
    if (action === 'enlarge') { if (S.tab !== 'stock' || !BIG.includes(k)) return { t: `${josa(block, '을')} 띄웠어요.`, note: '이 블록에는 크게 보기가 없어요. 내 탭에서 크기를 직접 바꿀 수 있어요.' }; if (S.big !== k) go.enlarge(k); return { t: `${josa(block, '을')} 크게 띄웠어요.` } }
    return { t: was ? `${josa(block, '은')} 이미 켜져 있어요.` : `${josa(block, '을')} 켰어요.` };
  },
  open_tab({ name }) {
    need(); name = String(name).replace(/ ?탭$/, '') || name; const T = myTabs(), f = s => String(s).replace(/\s|탭$/g, ''), z = T.find(t => f(t.name) === f(name)) ?? T.find(t => f(t.name).includes(f(name))); if (!z) return no(`'${name}' 탭이 없어요.${T.length ? `\n지금 있는 탭은 ${josa(list(T.map(t => t.name)), '이에요')}.` : ''}`, { next: 1 });
    openTab(z.name); toMy(); return { t: `${tabName(z.name)} 열었어요.` };
  },
  make_tab({ name, blocks, from_usage }, said) {
    if (from_usage) return usageTab(name); need(); const all = [...new Set((blocks ?? []).map(b => BLOCK[b]))], K = all.filter(k => ALL.includes(k) && !HANDS.has(k)); return K.length && K.length === all.length ? add(name || K.slice(0, 2).map(k => NAME[k]).join('·'), K, { note: /주문/.test(said) && ORDER }) : null;
  },
  set_flow_term({ days }) { if (![1, 5, 20].includes(days)) return null; return answer(`최근 ${days}일 투자자 수급`) },
  sort_home({ key, descending }) {
    const k = { change: 'pct', volume: 'volume', value: 'value', market_cap: 'cap' }[key]; if (!k) return null; if (S.tab !== 'home') go.tab('home'); go.homeSort(k, !!descending);
    return { t: `주요 종목을 ${go.homeKeys().say.replace(/ ?순$/, '')} 순으로 세웠어요.`, kv: go.homeFirst(5).map((c, i) => [`${i + 1}. ${sym(c).name}`, pct(p(c)), cls(p(c))]), note: '시장 전체의 순위는 백엔드에 아직 없어요.' };
  },
  async set_watchlist({ stock_name, on }) {
    const c = codeOf(stock_name); if (!c) return notFound(stock_name); const nm = sym(c).name; if (S.list.includes(c) === !!on) return { t: on ? `${josa(nm, '은')} 이미 관심종목에 있어요.` : `${josa(nm, '은')} 관심종목에 없어요.` };
    const why = await go.star(c, true); if (why) return no(why); saw('watch', 'star', 'ai', c); return { t: `${josa(nm, '을')} 관심종목${on ? '에 넣었어요' : '에서 뺐어요'}.`, acts: [['star', c, on ? '다시 빼기' : '다시 넣기']] };
  },
  set_theme({ theme }) { const n = { light: '밝은 화면으로', dark: '어두운 화면으로', system: '컴퓨터 설정에 맞춰' }[theme]; if (!n) return null; go.theme(theme); return { t: `${n} 바꿨어요.` } },
  async undo() { return await takeBack(false, true) ? BACK(false) : no('되돌릴 것이 없어요.', { next: 1 }) },
};
/* said는 사용자가 한 말 */
export const control = async (z, said = '') => await (Object.hasOwn(DO, z?.kind) ? DO[z.kind](z, said) : null) ?? no('화면에서 할 수 없는 일이라 바꾸지 않았어요.');

const add = (name, K, more = {}) => {
  const my = lay(K); if (myAdd(String(name).slice(0, 14), my) == null) return no(`내 탭은 ${MYMAX}개까지 만들 수 있어요.\n안 쓰는 탭을 지우고 다시 말해 주세요.`);
  toMy(); const put = my.map(i => i[0]), out = K.filter(k => !put.includes(k)), note = [more.note, out.length && `${josa(names(out), '은')} 자리가 모자라 넣지 못했어요.`].filter(Boolean).join(' ');
  return { t: `${tabName(myTabs().find(x => x.on).name)} 만들었어요.${more.t ?? ''}`, kv: more.kv ? more.kv(put) : [['블록', names(put)]], note: note || undefined };
};
/* 이 브라우저에 쌓인 행동 기록으로 탭을 만듦. 기록은 AI 서버로 보내지 않음. 팀의 행동 분석 API가 생기면 usage()만 바꾸면 됨 */
export function usageTab(name) {
  need(); if (!logOn()) return no('행동 기록이 꺼져 있어서 만들 수 없어요.\n설정에서 켜면 그때부터 쌓여요.', { acts: [['tab', 'settings', '설정 열기']] });
  const U = usage(), K = U.blocks.map(b => b[0]).filter(k => ALL.includes(k) && MIN[k] && !HANDS.has(k)).slice(0, 6), times = new Map(U.blocks);
  if (U.n < FEW.times || K.length < FEW.kinds) return no(`아직 기록이 모자라서 맞춤 탭을 만들 수 없어요.\n블록을 ${FEW.kinds}가지, ${FEW.times}번 넘게 쓰면 만들 수 있어요. 지금은 ${K.length}가지, ${U.n}번이에요.`, { stay: 1 });
  const C = U.chart.slice(0, 3).map(x => x[0]), hands = U.blocks.some(b => HANDS.has(b[0]));
  return add(name || '맞춤 탭', K, { t: '\n최근 30일 동안 자주 쓴 블록을 담았어요.', kv: put => put.map(k => [NAME[k], `${times.get(k)}번`]), note: [C.length && `차트에서는 ${josa(list(C), '을')} 자주 썼어요.`, hands && ORDER].filter(Boolean).join(' ') });
}
