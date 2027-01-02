// AI 서버가 고른 화면 조작(control_screen)을 말한 차례대로 함. 약속은 ai 레포의 app/agents/ui/schemas.py.
// 단추와 똑같은 함수만 부르고, 종목과 블록과 탭의 이름은 여기서 다시 확인함. 되돌리기는 ai.js의 run이 맡음.
// 블록의 배치만 바꾼다. 주문 버튼, 거래소 변경, 탭 삭제는 제공하지 않는다.
import { uiAgent } from './ui-agent.js';
import { findSyms, known, missedSym, sym } from '../src/market/index.js';
import { S, A, $, NAME, HANDS, STOCK, ALL, josa, pct, cls, signed, won, money, times, p, q, go } from './core.js';
import { act, INAME, TYPES, maName } from './chart.js';
import { isOn, lay, myTabs, myOpen, myAdd, MYMAX, MIN } from './layout.js';
import { no, need, show, touch, glow, toMy, openTab, names, chartOn, versus, notFound, takeBack, BACK, fn, answer, asks, chose, listed, noPrice } from './ai.js';
import { confirming } from './order.js';
import { usage, logOn, saw } from './log.js';
import { TERM, LEAD } from './terms.js';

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
  workspace({ command }) {
    need();
    const result = uiAgent.execute(command);
    return result.ok ? { t: '내 탭에 적용했어요.', own: ['undo', 'redo'].includes(command.op) } : no(result.message);
  },
  go_page({ page }) {
    const z = PAGE[page]; if (!z) return null; if (z[0] === 'account' || z[0] === 'my') need(); if (S.tab === z[0]) return { t: `지금 보고 있는 화면이 ${josa(z[1], '이에요')}.` };
    if (z[0] === 'my' && !myTabs().length) return no('아직 만든 내 탭이 없어요.\n"차트랑 호가 담은 탭 만들어 줘"처럼 말해 주세요.'); go.tab(z[0]); return { t: `${josa(z[1], '으로')} 옮겼어요.` };
  },
  async show_stock({ stock_name }) {
    const bad = await open(stock_name); if (bad) return bad; if (S.tab === 'my' && !myTabs().some(t => t.on && t.follows)) go.tab('stock'); touch('chart'); return answer(`${sym(S.sym).name} 얼마야`);
  },
  compare_stocks({ stock_name, other_name }) {
    const a = stock_name == null ? S.sym : codeOf(stock_name), b = codeOf(other_name); if (!a || !b) return notFound(a ? other_name : stock_name); if (a === b) return no('같은 종목이라 견줄 수 없어요.'); listed([a, b]); return versus(a, b);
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
  set_block({ block, action }, said) {
    const k = BLOCK[block], my = S.tab === 'my';
    if (!k || !['show', 'hide', 'enlarge', 'restore'].includes(action)) return null;
    if ((my || HANDS.has(k) || !ALL.includes(k)) && ['show', 'hide'].includes(action))
      return DO.workspace({ command: action === 'show' ? { op: 'open', type: k } : { op: 'close', id: k } });
    if (HANDS.has(k) || !ALL.includes(k)) return no('이 블록은 내 탭에서 크기를 조절할 수 있어요.');
    if (PANEL[k] && !my) { if (action === 'hide') return no(`${josa(block, '은')} 내 탭에서만 뺄 수 있어요.`); need(); go.tab('account'); glow($(`.pn[data-p=${PANEL[k]}]`)); saw(k, 'show', 'ai'); return { t: `${josa(block, '을')} 내 계좌에 띄웠어요.` } }
    if (action === 'hide') { if (k === 'chart' && !my) return no('차트는 내 탭에서만 뺄 수 있어요.'); if (!isOn(k)) return { t: `${josa(block, '은')} 꺼져 있어요.` }; go.toggle(k, false, true); return { t: `${josa(block, '을')} 껐어요.` } }
    if (k === 'why' && action === 'show' && /왜|언제|이유|갑자기/.test(said)) return answer(/떨|내렸|내린|빠졌|빠진/.test(said) ? '가장 많이 내린 때는?' : /올랐|오른/.test(said) ? '가장 많이 오른 때는?' : '왜 움직였어'); // 블록만 켜지 않고 날과 크기를 말해 줌
    if (action === 'restore') { if (S.big !== k) return { t: `${josa(block, '은')} 원래 크기예요.` }; go.enlarge(k); return { t: `${josa(block, '을')} 원래 크기로 돌렸어요.` } }
    if (S.big && S.big !== k) go.enlarge(S.big); const was = show(k); if (was == null) return no(`자리가 없어서 ${josa(block, '을')} 켜지 못했어요. 다른 블록을 줄이거나 꺼 주세요.`);
    if (action === 'enlarge') { if (S.tab !== 'stock' || !BIG.includes(k)) return { t: `${josa(block, '을')} 띄웠어요.`, note: '이 블록에는 크게 보기가 없어요. 내 탭에서 크기를 직접 바꿀 수 있어요.' }; if (S.big !== k) go.enlarge(k); return { t: `${josa(block, '을')} 크게 띄웠어요.` } }
    return { t: was ? `${josa(block, '은')} 이미 켜져 있어요.` : `${josa(block, '을')} 켰어요.` };
  },
  open_tab({ name }) {
    need(); name = String(name).replace(/ ?탭$/, '') || name; const T = myTabs(), f = s => String(s).replace(/\s|탭$/g, ''), z = T.find(t => f(t.name) === f(name)) ?? T.find(t => f(t.name).includes(f(name))); if (!z) return no(`'${name}' 탭이 없어요.${T.length ? `\n지금 있는 탭은 ${josa(list(T.map(t => t.name)), '이에요')}.` : ''}`, { next: 1 });
    openTab(z.name); toMy(); return { t: `${tabName(z.name)} 열었어요.` };
  },
  make_tab({ name, blocks, from_usage }) {
    if (from_usage) return usageTab(name);
    const keys = [...new Set((blocks ?? []).map(b => BLOCK[b]))];
    if (!keys.length || !keys.every(k => ALL.includes(k))) return null;
    const tab = name || keys.slice(0, 2).map(k => NAME[k]).join('·');
    return DO.workspace({ command: { op: 'create', name: tab, blocks: keys } });
  },
  set_flow_term({ days }) { if (![1, 5, 20].includes(days)) return null; return answer(`최근 ${days}일 투자자 수급`) },
  sort_home({ key, descending }) {
    const k = { change: 'pct', volume: 'volume', value: 'value', market_cap: 'cap' }[key]; if (!k) return null; if (S.tab !== 'home') go.tab('home'); go.homeSort(k, !!descending); listed(go.homeFirst(5));
    return { t: `주요 종목을 ${go.homeKeys().say.replace(/ ?순$/, '')} 순으로 세웠어요.`, kv: go.homeFirst(5).map((c, i) => [`${i + 1}. ${sym(c).name}`, pct(p(c)), cls(p(c))]), note: '시장 전체의 순위는 백엔드에 아직 없어요.' };
  },
  async set_watchlist({ stock_name, on }) {
    const c = codeOf(stock_name); if (!c) return notFound(stock_name); const nm = sym(c).name; if (S.list.includes(c) === !!on) return { t: on ? `${josa(nm, '은')} 이미 관심종목에 있어요.` : `${josa(nm, '은')} 관심종목에 없어요.` };
    const why = await go.star(c, true); if (why) return no(why); saw('watch', 'star', 'ai', c); return { t: `${josa(nm, '을')} 관심종목${on ? '에 넣었어요' : '에서 뺐어요'}.`, acts: [['star', c, on ? '다시 빼기' : '다시 넣기']] };
  },
  set_theme({ theme }) { const n = { light: '밝은 화면으로', dark: '어두운 화면으로', system: '컴퓨터 설정에 맞춰' }[theme]; if (!n) return null; go.theme(theme); return { t: `${n} 바꿨어요.` } },
  async undo() { return await takeBack(false, true) ? BACK(false) : no('되돌릴 것이 없어요.', { next: 1 }) },
};
/* ───────── 처음 하는 사람의 말 ─────────
   되묻는 답은 asks()로 만듦: 고를 답을 단추로 보이고, 단추를 누르거나 말로 대답하면 그 차례의 일을 함. 대답한 말의 live를 받아 씀(되물었을 때의 것은 이미 지난 것) */
const seeing = () => S.tab === 'stock' || S.tab === 'my' && myTabs().some(t => t.on && t.follows), here = name => name == null ? seeing() ? S.sym : null : codeOf(name); // 화면에 떠 있는 종목이나 말한 종목
const which = verb => no(`어느 종목을 ${verb}?\n종목 이름이나 하는 일을 말해 주세요. "배 만드는 회사"처럼 말해도 돼요.`, { stay: 1 }), openOf = c => () => DO.show_stock({ stock_name: c });
const SPOT = {}; // 업종마다 어디까지 보여 줬는지. "다른 거"라고 하면 다음 회사들을 보여 줌
const TALK = {
  async pick({ number }, said, live) { const x = chose(number); return x ? x[1] ? x[1](live) : answer(x[0]) : no('어느 것인지 다시 말해 주세요.', { stay: 1 }) },
  list_sector({ sector }) {
    const L = (LEAD[sector] ?? []).filter(known); if (!L.length) return no('그 업종의 회사를 찾지 못했어요.'); const z = SPOT[sector], from = z && Date.now() - z.at < 18e4 && z.to < L.length ? z.to : 0, C = L.slice(from, from + 3); SPOT[sector] = { at: Date.now(), to: from + 3 }; listed(C);
    return asks(`${sector} 회사${from ? '가 더 있어요' : '는 여러 곳이에요'}. 어디를 볼까요?`, C.map(c => [sym(c).name, openOf(c)]), { note: '이름이 많이 알려진 회사예요. 권하는 것은 아니에요.' });
  },
  async summarize_stock({ stock_name }) {
    const c = here(stock_name); if (!c) return stock_name == null ? which('볼까요') : notFound(stock_name); const bad = stock_name == null ? null : await open(c); if (bad) return bad; if (!seeing()) go.tab('stock'); touch('chart', 'info'); const x = q(), y = sym(S.sym), d = p(), m = times();
    if (!x.price) return no('현재가를 아직 받지 못했어요. 잠시 뒤에 다시 물어봐 주세요.'); const how = m == null ? '' : `, 평소${m < .7 ? '보다 덜' : m <= 1.5 ? '만큼' : '보다 많이'} 움직였어요`;
    return { t: `${josa(y.name, '은')} ${y.sector === '기타' ? '' : `${y.sector} 회사예요. `}지금 한 주에 ${josa(money(S.sym, x.price), '이에요')}.\n${d ? `어제보다 ${Math.abs(d).toFixed(1)}% ${d > 0 ? '올랐' : '내렸'}${how ? '고' : '어요'}` : `어제와 같${how ? '고' : '아요'}`}${how}.`, kv: x.high52 ? [['최근 1년 중 가장 비쌀 때', money(S.sym, x.high52)], ['가장 쌀 때', money(S.sym, x.low52)]] : undefined };
  },
  explain({ term }) { const z = TERM[term]; if (!z) return null; if (z[1] && isOn(z[1]) && seeing()) { glow($(`.block[data-b=${z[1]}]`)); if (z[1] !== 'chart') saw(z[1], 'show', 'ai') } return { t: z[0], own: 1, term } },
  simplify() {
    if (!seeing()) return no('종목을 열면 차트를 쉽게 바꿔 드릴게요.', { stay: 1 }); act.off(); act.type('line'); if (S.big) go.enlarge(S.big); if (S.tab === 'stock') for (const k of STOCK) if (isOn(k) && !HANDS.has(k) && !['chart', 'info'].includes(k)) go.toggle(k, false, true);
    touch('chart'); return { t: `지표를 끄고 가격만 선으로 그렸어요.${S.tab === 'stock' ? '\n차트와 종목 정보만 남겼어요.' : ''}`, note: '마음에 안 들면 "원래대로"라고 말해 주세요.' };
  },
  show_account({ about }) {
    need(); if (about === 'cash') return answer('예수금 얼마야'); if (about === 'holdings') return answer('잔고 보여줘'); if (about !== 'profit') return null; const R = Object.entries(A.now.holdings).filter(([c]) => q(c).price).map(([c, h]) => [c, h.qty * (q(c).price - h.avg), h.qty * h.avg]);
    if (!R.length) return { t: '지금 가진 주식이 없어서 번 것도 잃은 것도 없어요.' }; const g = R.reduce((s, r) => s + r[1], 0), b = R.reduce((s, r) => s + r[2], 0);
    return { t: g ? `지금 가진 주식은 산 값보다 ${won(Math.abs(g))}원 ${g > 0 ? '올라' : '내려'} 있어요.` : '지금 가진 주식은 산 값과 같아요.', kv: [['모두', `${signed(g)}원, ${pct(g / b * 100, 1)}`, cls(g)], ...R.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 3).map(r => [sym(r[0]).name, `${signed(r[1])}원`, cls(r[1])])], note: '팔기 전까지는 계속 바뀌어요. 수수료와 세금은 빼지 않은 값이에요.' };
  },
  guide({ topic }) {
    const movers = () => DO.sort_home({ key: 'change', descending: true });
    if (topic === 'start') return asks('무엇부터 해 볼까요?', [...(S.linked ? [['내 주식 보기', () => TALK.show_account({ about: 'holdings' })]] : []), ['많이 오른 종목', movers], ['차트 보는 법', () => ({ t: `${TERM['차트'][0]}\n${TERM['빨간 봉과 파란 봉'][0].split('\n')[0]}`, own: 1 })]]);
    if (topic === 'no_advice') {
      const x = seeing() ? q() : null; if (!x?.high52) return asks('살지 말지나 오를지는 말씀드릴 수 없어요.\n대신 오늘 움직임을 볼까요?', [['많이 오른 종목', movers], ['많이 내린 종목', () => DO.sort_home({ key: 'change', descending: false })]]);
      show('info'); const at = (x.price - x.low52) / (x.high52 - x.low52 || 1), where = at < .2 ? '가장 쌀 때에 가까워요' : at < .4 ? '가운데보다 조금 아래예요' : at <= .6 ? '가운데쯤이에요' : at <= .8 ? '가운데보다 조금 위예요' : '가장 비쌀 때에 가까워요'; return { t: `살지 말지나 오를지는 말씀드릴 수 없어요.\n지금 가격은 최근 1년 가격에서 ${where}.`, kv: [['지금', money(S.sym, x.price)], ['최근 1년 중 가장 비쌀 때', money(S.sym, x.high52)], ['가장 쌀 때', money(S.sym, x.low52)]] };
    }
    if (topic !== 'order_safe') return null; const O = S.linked ? A.now.orders : [], wait = O.filter(o => o.state === '대기' || o.state === '확인 중').length, done = O.filter(o => o.fills?.length).length; if (confirming()) glow($('.block[data-b=order]'));
    return { t: `${confirming() ? '이 주문은 아직 나가지 않았어요.\n직접 누르지 않으면 아무 일도 없어요. 그만두려면 "돌아가기"를 눌러 주세요.' : '주문은 직접 단추를 눌러야만 나가요.\n제가 대신 사거나 팔지는 않아요.'}`, note: wait || done ? `오늘 넣은 주문 가운데 ${[wait && `기다리는 것이 ${wait}건`, done && `체결된 것이 ${done}건`].filter(Boolean).join(', ')} 있어요.` : '오늘 나간 주문은 없어요.', mine: 1 };
  },
  offer_order({ stock_name, side, quantity }, said) {
    if (!/^(BUY|SELL)$/.test(side)) return null; need(); const c = here(stock_name), way = side === 'BUY' ? '살까요' : '팔까요'; if (!c) return stock_name == null ? which(way) : notFound(stock_name); const nm = sym(c).name, x = q(c), have = A.now.holdings[c]?.qty ?? 0;
    if (side === 'SELL' && !have) return no(`${josa(nm, '은')} 갖고 있지 않아서 팔 수 없어요.`);
    if (quantity == null) return asks(`${josa(nm, '을')} 몇 주 ${way}?`, (side === 'SELL' ? [...new Set([1, Math.ceil(have / 2), have])] : [1, 2, 5]).map(n => [`${n}주`, () => TALK.offer_order({ stock_name: c, side, quantity: n }, said)]), { mine: 1 }); if (!Number.isSafeInteger(quantity) || quantity < 1) return null;
    return asks(`${nm} ${won(quantity)}주를 주문 칸에 채울까요?${x.price ? `\n한 주에 ${money(c, x.price)}쯤이에요.` : ''}`, [['네, 채워 주세요', (live = () => true) => noPrice({ code: c, side: side === 'BUY' ? 'buy' : 'sell', qty: quantity, venue: null }, said, live)], ['아니요', () => ({ t: '채우지 않았어요. 아무 주문도 나가지 않아요.' })]], { note: '채워도 직접 누르기 전에는 나가지 않아요.', yes: 0, no: 1 });
  },
  ask({ question, choices }) { return typeof question === 'string' && Array.isArray(choices) && choices.length ? asks(question.slice(0, 60), choices.slice(0, 3).map(c => [String(c).slice(0, 20), null])) : null },
};
/* said는 사용자가 한 말 */
export const control = async (z, said = '', live) => await (Object.hasOwn(DO, z?.kind) ? DO[z.kind](z, said) : Object.hasOwn(TALK, z?.kind) ? TALK[z.kind](z, said, live) : null) ?? no('화면에서 할 수 없는 일이라 바꾸지 않았어요.');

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
