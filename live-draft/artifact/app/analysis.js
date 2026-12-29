// 내 계좌의 세부 탭인 성과 리포트, 포트폴리오 점검, 행동 로그(예전 '내 분석'). 세부 탭 줄도 여기서 그림. 계산과 기록은 history.js, 모양은 index.html의 '계좌 분석' 부분.
// 사실만 보여 주고 매매 의견은 내지 않음. 비중 조정 칸은 data-agent="off-limits"라 사람이 누른 것만 받음
import { sym, isUS } from '../src/market/index.js';
import { S, A, M, cv, esc, won, pct, cls, signed, q, fx, setAccount, go, load, save, key, pageNow, TEAM } from './core.js';
import { morph, showSym } from './layout.js';
import { user, setUser } from './user.js';
import { ready } from './account.js';
import { run } from './ai.js';
import * as H from './history.js';

const STORE = key('draft4-analysis');
const st = { kind: 'week', ...load(STORE, {}) };
const keep = () => save(STORE, st);
const picked = () => ({ who: st.who ?? 'hunter', calm: !!st.calm });
H.setDemo(picked());
const V = { sel: null, list: false, open: null, edit: null, comp: '종목', delta: {}, extra: [], filter: '전체', more: false, ask: false, strip: '', form: null };
/* 내 계좌의 세부 탭과 그 옆의 한 줄 설명. 첫 칸(잔고·주문)은 account.js, 나머지 셋은 여기서 그림 */
const SUBTABS = TEAM ? [['bal', '잔고·주문', '']] : [['bal', '잔고·주문', ''], ['report', '성과 리포트', '지난 기간에 팔아서 얼마를 벌었는지'], ['port', '포트폴리오 점검', '지금 계좌의 구성과 위험, 산 이유가 아직 맞는지'], ['log', '행동 로그', '지금까지의 내 행동, 나는 어떻게 투자하는 사람인지']];
const KINDS = [['week', '주간'], ['month', '월간'], ['quarter', '분기'], ['year', '연간']];

const wons = v => signed(v) + '원';
const man = v => { const a = Math.abs(v); return (v > .5 ? '+' : v < -.5 ? '−' : '') + (a >= 1e4 ? (a / 1e4).toFixed(1) + '만' : won(a)) };
const d2 = t => { const d = new Date(t); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}` };
const one = v => (v < -.05 ? '−' : '') + Math.abs(v).toFixed(1) + '%';
const amount = v => (v < -.5 ? '−' : '') + won(Math.abs(v));
const none = t => `<div class="void">${t}</div>`;
const pn = (title, body, meta = '', attr = '') => `<section class="pn" ${attr}><h2>${title}<span class="meta">${meta}</span></h2>${body}</section>`;
const title = t => `<b>${t}</b>`, aiTitle = t => `<i class="mark"></i><b>${t}</b>`;
const seg = (x, L, now) => `<span class="seg" style="--n:${L.length};--i:${Math.max(0, L.findIndex(a => a[0] === now))}"><i></i>${L.map(([v, t]) => `<button data-x="${x}" data-v="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</span>`;
const nameBtn = (c, t = sym(c).name) => `<button class="nm" data-x="go" data-v="${c}">${esc(t)}</button>`;

/* ═════════ 성과 리포트 ═════════ */
/* 한 기간의 결과 숫자 */
function kpis(s) {
  const item = (k, v, c = '', small = '') => `<div><span class="sub">${k}</span><b class="${c}">${v}</b><small class="sub">${small}</small></div>`;
  return `<div class="kpis">${item('실현손익', wons(s.realized), cls(s.realized), '판 종목의 차익')}${item('실현 수익률', pct(s.rate), cls(s.rate), '확정 손익 ÷ 투자금')}${item('승률', s.win == null ? '–' : s.win.toFixed(0) + '%', '', `${s.sells.length}번 판 것 중 이익`)}${item('체결 건수', s.count + '건')}${item('배당·이자', wons(s.div + s.interest))}${item('수수료·세금', s.cost ? '−' + won(s.cost) + '원' : '0원')}</div>`;
}
function strip(R, sel) {
  const peak = Math.max(.01, ...R.map(x => Math.abs(x.s.rate))), best = R.reduce((m, x) => x.s.rate > m.s.rate ? x : m), worst = R.reduce((m, x) => x.s.rate < m.s.rate ? x : m);
  return `<div class="an-strip">${R.map(x => { const v = x.s.rate, on = x.p === sel, h = (Math.abs(v) / peak * 100).toFixed(1); return `<button data-x="sel" data-v="${x.p.key}" aria-pressed="${on}" title="${H.label(x.p)} ${pct(v)}, ${wons(x.s.confirmed)}"><span class="v ${cls(v)}${on || x === best || x === worst ? '' : ' off'}">${pct(v)}</span><span class="u">${v > 0 ? `<i style="height:${h}%"></i>` : ''}</span><span class="d">${v < 0 ? `<i style="height:${h}%"></i>` : ''}</span><span class="w">${H.label(x.p, 1)}</span></button>` }).join('')}</div>`;
}
function reports(R, sel, next) {
  const win = R.filter(x => x.s.confirmed > 0).length, lose = R.filter(x => x.s.confirmed < 0).length, on = !!st.alert?.[st.kind];
  const rows = !V.list ? '' : `<div class="list"><table class="tb an-tb"><tr><th>리포트</th><th>발행일</th><th>실현 수익률</th><th>실현손익</th><th>승률</th><th>체결</th><th>계좌 전체 변화</th></tr>${[...R].reverse().map(x => { const all = x.s.confirmed + x.s.unreal + x.s.fxd; return `<tr${x.p === sel ? ' class="on"' : ''}><td><button class="nm" data-x="sel" data-v="${x.p.key}">${H.label(x.p)}</button></td><td>${d2(x.p.pub)}</td><td class="${cls(x.s.rate)}">${pct(x.s.rate)}</td><td class="${cls(x.s.realized)}">${wons(x.s.realized)}</td><td>${x.s.win == null ? '–' : x.s.win.toFixed(0) + '%'}</td><td>${x.s.count}건</td><td class="${cls(all)}">${wons(all)}</td></tr>` }).join('')}</table></div>`;
  return pn(title('리포트 모아보기'), `<p class="sub">${R.length}개 가운데 이익 ${win}개, 손실 ${lose}개. 막대는 실현 수익률이에요.</p>${strip(R, sel)}${rows}
    <div class="an-foot"><button data-x="list" aria-expanded="${V.list}">${V.list ? '목록 접기' : '목록으로 비교하기'}</button><span class="sub">다음 리포트는 ${H.label(next)}, ${d2(next.pub)} ${st.kind === 'week' ? '장 마감 뒤' : ''} 발행 예정</span><button data-x="alert" aria-pressed="${on}">${on ? '알림 신청됨' : '새 리포트 알림 받기'}</button></div>`, seg('kind', KINDS, st.kind));
}
function summary(s, prev, sel, before) {
  const L = [], by = H.byStock(s.F);
  if (before) { const d = s.rate - prev.rate; L.push(`직전 ${H.label(before)}보다 실현 수익률이 ${Math.abs(d) < .005 ? '같고' : `${Math.abs(d).toFixed(2)}%p ${d > 0 ? '높고' : '낮고'}`}, 체결은 ${prev.count}건에서 ${s.count}건이 됐어요.`) }
  if (by.length) { const hi = by[0], lo = by.at(-1); L.push([hi.v > 0 && `가장 많이 번 종목은 ${esc(hi.name)}(<span class="up">${man(hi.v)}원</span>)`, lo.v < 0 && `가장 많이 잃은 종목은 ${esc(lo.name)}(<span class="dn">${man(lo.v)}원</span>)`].filter(Boolean).join(', ') + '이에요.') }
  else L.push('이 기간에는 판 종목이 없어요.');
  const day = new Map(); for (const f of s.sells) day.set(f.day, (day.get(f.day) ?? 0) + f.gross - f.cost);
  const low = [...day].sort((a, b) => a[1] - b[1])[0]; if (low) L.push(low[1] < 0 ? `팔아서 가장 크게 잃은 날은 ${d2(low[0])}(<span class="dn">${man(low[1])}원</span>)이에요.` : '팔아서 잃은 날은 없었어요.');
  return pn(aiTitle(`${H.label(sel)} 요약`), `<ul class="an-say">${L.map(t => `<li>${t}</li>`).join('')}</ul><p class="sub">주문과 잔고 기록으로 뽑았고, 매매 의견은 드리지 않아요.</p>`, 'AI, 기록 기반');
}
function curve(steps) {
  const n = steps.length, lo = Math.min(0, ...steps.map(x => x.cum)), hi = Math.max(0, ...steps.map(x => x.cum)), span = hi - lo || 1;
  const X = i => n > 1 ? i / (n - 1) * 100 : 50, Y = v => 6 + (hi - v) / span * 88;
  const line = steps.map((x, i) => `${(X(i) * 6).toFixed(1)},${(Y(x.cum) * 1.5).toFixed(1)}`).join(' ');
  const last = steps.at(-1), yl = (v, t) => `<span class="yl" style="top:${Y(v).toFixed(1)}%">${t}</span>`;
  return pn(title('누적 실현 수익률'), `<div class="an-curve"><div class="an-plot">${hi / span > .15 ? yl(hi, pct(hi)) : ''}${-lo / span > .15 ? yl(lo, pct(lo)) : ''}${yl(0, '0%')}<svg viewBox="0 0 600 150" preserveAspectRatio="none" aria-hidden="true"><path d="M0 ${Y(0) * 1.5}H600"/><polyline points="${line}"/></svg>${steps.map((x, i) => `<i style="left:${X(i).toFixed(2)}%;top:${Y(x.cum).toFixed(2)}%" title="${x.name} ${pct(x.cum)}, ${wons(x.cumWon)}"></i>`).join('')}</div>
    <div class="xs"><span>${steps[0].name}</span>${n > 4 ? `<span>${steps[n >> 1].name}</span>` : ''}<span>${n > 1 ? last.name : ''}</span></div></div>`, `<b class="${cls(last.cum)}">${pct(last.cum)}</b>`);
}
function calendar(steps, kind) {
  return pn(title(kind === 'week' || kind === 'month' ? '일별 실현손익' : '월별 실현손익'), `<ul class="an-days">${steps.map(x => `<li class="${x.sold ? cls(x.pnl) : x.bought ? 'buy' : 'no'}" title="${x.name} ${x.sold ? wons(x.pnl) : x.bought ? '사기만 함' : '거래 없음'}${x.count ? `, 체결 ${x.count}건` : ''}"><span>${x.name}</span>${x.sold ? `<b>${man(x.pnl)}</b>` : ''}${x.count ? `<small>${x.count}건</small>` : ''}</li>`).join('')}</ul>`, '회색은 사기만 한 날');
}
/* 이익만 있거나 손실만 있으면 한쪽 칸만 써서 막대를 길게 */
const bars = L => { const max = Math.max(1, ...L.map(x => Math.abs(x.v))), up = L.some(x => x.v > 0), dn = L.some(x => x.v < 0); return `<ul class="an-dv${up && dn ? '' : ' one'}">${L.map(x => `<li><span title="${esc(x.name)}">${esc(x.name)}</span>${dn ? `<em class="l">${x.v < 0 ? `<i class="dn" style="width:${(-x.v / max * 100).toFixed(1)}%"></i>` : ''}</em>` : ''}${up || !dn ? `<em>${x.v > 0 ? `<i class="up" style="width:${(x.v / max * 100).toFixed(1)}%"></i>` : ''}</em>` : ''}<b class="${cls(x.v)}">${man(x.v)}</b></li>`).join('')}</ul>` };
function breakdown(s) {
  const row = (k, v, c = cls(v)) => `<div><dt>${k}</dt><dd class="${c}">${wons(v)}</dd></div>`, by = H.byStock(s.F), all = s.confirmed + s.unreal + s.fxd;
  return pn(title('손익 분해'), `<div class="an-split"><div><h4>확정된 손익</h4><dl class="an-kv">${row('주식 실현손익', s.realized)}${row('배당(세후)', s.div)}${row('예탁금 이자', s.interest)}${row('수수료·세금', -s.cost)}<div class="sum"><dt>확정 손익</dt><dd class="${cls(s.confirmed)}">${wons(s.confirmed)}</dd></div></dl>
    <h4>아직 확정되지 않은 변화</h4><dl class="an-kv">${row('평가손익 변화', s.unreal)}${row('달러 환율 변화', s.fxd)}<div class="sum"><dt>계좌 전체 변화</dt><dd class="${cls(all)}">${wons(all)}</dd></div></dl><p class="sub">평가손익은 지금 가진 수량으로 계산한 예시예요.</p></div>
    <div><h4>종목별 실현손익</h4>${by.length ? bars(by) : none('이 기간에 판 종목이 없어요')}<h4>업종별 실현손익</h4>${by.length ? bars(H.bySector(by)) : none('판 종목이 없어요')}</div></div>`);
}
function swing() {
  const w = H.swing(), tile = (k, v, small, c = '') => `<div><span class="sub">${k}</span><b class="${c}">${v}</b><small class="sub">${small}</small></div>`;
  return pn(title('실제로 출렁인 기록'), `<div class="kpis an-inkpi">${tile('최대 낙폭', pct(w.mdd), '고점에서 가장 많이 빠진 폭', cls(w.mdd))}${tile('가장 크게 빠진 하루', wons(w.worst), d2(w.worstDay), cls(w.worst))}${tile('손실 한도 도달·근접', `${w.hit}일 · ${w.near}일`, `한도 ${won(w.lim)}원, 근접은 80% 이상`)}${tile('일간 변동성', w.vol.toFixed(2) + '%', '하루 손익의 흔들림')}</div>`, `${d2(w.from)} ~ ${d2(w.to)}, 안 판 종목 포함`);
}
function report() {
  const { list, next } = H.periods(st.kind);
  if (!list.length) return pn(title('성과 리포트'), none('아직 발행한 리포트가 없어요. 체결이 생기면 기간이 끝난 뒤에 만들어져요.'));
  const sel = list.find(p => p.key === V.sel) ?? list.at(-1), i = list.indexOf(sel), R = list.map(p => ({ p, s: H.change(p.start, p.last) })), s = R[i].s, before = list[i - 1], prev = before && R[i - 1].s, steps = H.steps(sel);
  return reports(R, sel, next)
    + `<div class="an-head"><h3>${H.label(sel)} 리포트</h3><span class="sub">${d2(sel.start)} ~ ${d2(sel.last)}, ${d2(sel.pub)} 발행</span><span class="an-nav"><button data-x="move" data-v="-1"${i ? '' : ' disabled'}>이전</button><button data-x="move" data-v="1"${i < list.length - 1 ? '' : ' disabled'}>다음</button></span></div>`
    + `<section class="pn an-kpi">${kpis(s)}<p class="an-note sub">평가손익 변화 <b class="${cls(s.unreal)}">${wons(s.unreal)}</b>은 확정 전이라 위 숫자에 넣지 않았어요.</p></section>`
    + summary(s, prev, sel, before) + `<div class="an-two">${curve(steps)}${calendar(steps, st.kind)}</div>` + breakdown(s) + swing();
}

/* ═════════ 포트폴리오 점검 ═════════ */
/* 코스피의 업종 비중(예시) */
const KOSPI = [['반도체', 31], ['금융', 11], ['2차전지', 7], ['자동차', 7], ['바이오', 6], ['인터넷', 5], ['방산', 5], ['조선', 5], ['정유·화학', 3], ['원전', 2], ['필수소비재', 2], ['통신', 2], ['유틸리티', 1], ['IT 부품', 0]];
const EXTRA = ['005380', '000270', '055550', '068270', '012450', '042660', '034020', '096770'];
const limits = () => ({ weight: 30, sector: 40, cash: 20, ...A.now.limits });
function group(rows, all, rc) {
  const m = new Map(); for (const r of rows) { const g = m.get(r.sector) ?? m.set(r.sector, { name: r.sector, value: 0, rc: 0, list: [] }).get(r.sector); g.value += r.value; g.rc += rc[r.c] ?? 0; g.list.push(r) }
  return [...m.values()].map(g => ({ ...g, w: g.value / all * 100 })).sort((a, b) => b.value - a.value);
}
/* 내 기준. 벗어나도 주문은 막지 않고 표시만 */
function rules(rows, cash, usdV, all) {
  const L = limits(), top = [...rows].sort((a, b) => b.value - a.value)[0], sec = group(rows, all, {})[0], cw = (cash + usdV) / all * 100;
  return [['weight', '한 종목 최대 비중', top ? `${top.name} ${one(top.value / all * 100)}` : '–', !top || top.value / all * 100 <= L.weight, '이하'], ['sector', '한 업종 최대 비중', sec ? `${sec.name} ${one(sec.w)}` : '–', !sec || sec.w <= L.sector, '이하'], ['cash', '현금 최소 비중', `원화와 달러 ${one(cw)}`, cw >= L.cash, '이상']].map(([k, label, now, ok, unit]) => ({ k, label, now, ok, unit, limit: L[k] }));
}
const badge = (t, c = '') => `<em class="an-badge ${c}">${t}</em>`;
const card = (t, v, cap, rows) => `<div class="an-card"><span class="sub">${t}</span><b>${v}</b><small class="sub">${cap}</small><dl class="an-kv">${rows.map(([k, x]) => `<div><dt>${k}</dt><dd>${x}</dd></div>`).join('')}</dl></div>`;
function status(c) { return A.now.memos[c] ? H.check(c)[0] : null }
/* 이유 적는 칸에 지금 고르고 적은 것. 5초마다 다시 그려도 그대로 있게 따로 들고 있음. 태그로만 적은 이유는 글 칸을 비워 둠 */
const formOf = c => { const why = A.now.why?.[c], tags = [...(why?.tags ?? [])], memo = A.now.memos[c] ?? ''; return { goal: why?.goal ?? H.GOALS[0], tags, text: memo === tags.join(', ') ? '' : memo, empty: false } };
function reason(r) {
  const c = r.c, memo = A.now.memos[c], why = A.now.why?.[c], [verdict, say, ev] = H.check(c), day = (q(c).price / q(c).prev - 1) * 100, on = !!st.why?.[c];
  const left = V.edit === c
    ? `<div class="an-edit" data-code="${c}"><p class="sub">목적</p><div class="an-chips">${H.GOALS.map(g => `<label><input type="radio" name="goal" value="${g}"${V.form.goal === g ? ' checked' : ''}><span>${g}</span></label>`).join('')}</div><p class="sub">이유</p><div class="an-chips">${H.TAGS.map(t => `<label><input type="checkbox" name="tag" value="${t}"${V.form.tags.includes(t) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div><textarea data-k="why" rows="2" maxlength="300" placeholder="직접 적어도 돼요. Enter로 저장, Shift+Enter로 줄바꿈">${esc(V.form.text)}</textarea><p><button class="an-main" data-x="save" data-v="${c}">저장</button><button data-x="cancel">취소</button>${V.form.empty ? '<small class="sub">이유를 하나 고르거나 직접 적어 주세요</small>' : ''}</p></div>`
    : `<p class="q">“${esc(memo)}”</p><p class="sub">${why ? `목적 ${why.goal}${why.tags?.length ? `, ${why.tags.join(', ')}` : ''}, ${why.at}에 적음` : '내가 적은 이유'} <button class="an-link" data-x="edit" data-v="${c}">수정</button></p><p><button class="an-ghost" data-x="whyalert" data-v="${c}" aria-pressed="${on}">${on ? '알림 신청됨' : '이유가 바뀌면 알림 받기'}</button></p>`;
  const right = `<p>${badge(verdict, verdict === '사라짐' ? 'bad' : verdict === '강해짐' ? 'good' : '')} ${say}</p>${ev.map(([kind, t, at, body], i) => { const k = c + i, open = V.open === k; return `<button class="an-ev" data-x="ev" data-v="${k}" aria-expanded="${open}"><em>${kind}</em>${esc(t)}<small class="sub">${at}, 예시</small></button>${open ? `<p class="an-evbody sub">${esc(body)}</p>` : ''}` }).join('')}`;
  return `<li><div><p class="nmline">${nameBtn(c)} <span class="${cls(day)}">${pct(day)}</span></p>${left}</div><div>${right}</div></li>`;
}
function whyPanel(rows) {
  const have = rows.filter(r => A.now.memos[r.c] || V.edit === r.c), no = rows.filter(r => !A.now.memos[r.c] && V.edit !== r.c);
  const count = v => have.filter(r => A.now.memos[r.c] && H.check(r.c)[0] === v).length, all = have.length && have.every(r => st.why?.[r.c]);
  have.sort((a, b) => ['사라짐', '강해짐', '유지'].indexOf(status(a.c)) - ['사라짐', '강해짐', '유지'].indexOf(status(b.c)));
  return pn(aiTitle('구매 이유 점검'), `<p class="sub">살 때 적은 이유를 최근 뉴스·공시와 견줘요. 근거를 눌러 원문을 볼 수 있어요.</p>${have.length ? `<ul class="an-why">${have.map(reason).join('')}</ul>` : none('적어 둔 구매 이유가 없어요')}${no.length ? `<p class="an-miss"><span class="sub">이유를 안 적은 종목</span>${no.map(r => `<span>${esc(r.name)} <button class="an-link" data-x="edit" data-v="${r.c}">적기</button></span>`).join('')}</p>` : ''}<p class="sub">AI 판정은 틀릴 수 있어요. 근거를 눌러 확인해 주세요.</p>`, `<span>사라짐 ${count('사라짐')} · 강해짐 ${count('강해짐')} · 유지 ${count('유지')}</span><button class="an-ghost" data-x="whyall" aria-pressed="${!!all}">${all ? '전체 알림 신청됨' : '전체 알림 신청'}</button>`, 'id="an-why"');
}
function rebalance(rows, all, usdV) {
  const price = c => q(c).price || A.now.holdings[c]?.avg || 0;
  const list = [...rows.map(r => r.c), ...V.extra], qty = c => (A.now.holdings[c]?.qty ?? 0) + (V.delta[c] ?? 0);
  let cash = A.now.cash, usd = A.now.usd;
  for (const c of list) { const d = V.delta[c] ?? 0; if (!d) continue; if (isUS(c)) usd -= d * price(c); else cash -= d * price(c) }
  const after = list.map(c => ({ c, name: sym(c).name, sector: sym(c).sector, value: qty(c) * price(c) * H.rate(c) })).filter(r => r.value > 0);
  const num = (before, afterRows, cashV, usdW) => {
    const tot = cashV + usdW + afterRows.reduce((s, r) => s + r.value, 0) || 1, m = H.measure(afterRows, usdW, tot), top = Math.max(0, ...afterRows.map(r => r.value / tot * 100)), sec = group(afterRows, tot, {})[0];
    return [['원화 현금', amount(cashV) + '원'], ['달러 예수금(원화)', amount(usdW) + '원'], ['현금 비중', one((cashV + usdW) / tot * 100)], ['가장 큰 종목 비중', one(top)], ['가장 큰 업종 비중', sec ? one(sec.w) : '0%'], ['베타', m.beta.toFixed(2)], ['예상 연 변동성', one(m.vol)], ['비중만 본 종목 수', m.nW.toFixed(1)], ['같이 움직임까지 본 종목 수', m.nC.toFixed(1)], ['하루 VaR 95%', won(m.var95) + '원'], ['벗어난 내 기준', rules(afterRows, cashV, usdW, tot).filter(x => !x.ok).length + '개']];
  };
  const a = num(0, rows, A.now.cash, usdV), b = num(0, after, cash, usd * fx());
  const changed = list.filter(c => V.delta[c]).length, short = cash < 0 || usd < 0;
  return pn(title('비중 조정해 보기'), `<div class="an-split wide"><div class="list"><table class="tb an-tb"><tr><th>종목</th><th>수량 바꾸기</th><th>조정 뒤</th><th>비중</th></tr>${list.map(c => { const d = V.delta[c] ?? 0, tot = cash + usd * fx() + after.reduce((s, r) => s + r.value, 0) || 1; return `<tr><td>${esc(sym(c).name)}</td><td><span class="an-step"><button data-x="less" data-v="${c}" aria-label="${esc(sym(c).name)} 한 주 줄이기"${qty(c) > 0 ? '' : ' disabled'}>−</button><b>${d > 0 ? '+' : ''}${d}주</b><button data-x="more" data-v="${c}" aria-label="${esc(sym(c).name)} 한 주 늘리기">+</button></span></td><td>${qty(c)}주</td><td>${one(qty(c) * price(c) * H.rate(c) / tot * 100)}</td></tr>` }).join('')}</table></div>
    <div class="list"><table class="tb an-tb"><tr><th>지표</th><th>지금</th><th>조정 뒤</th></tr>${a.map(([k, v], i) => `<tr><td>${k}</td><td>${v}</td><td><b${v === b[i][1] ? ' class="sub"' : ''}>${b[i][1]}</b></td></tr>`).join('')}</table></div></div>
    ${short ? '<p class="an-warn">현금이 모자라요. 수량을 줄여 주세요.</p>' : ''}
    <div class="an-foot"><label class="an-add">다른 종목 넣어 보기<select data-k="add"><option value="">고르기</option>${EXTRA.filter(c => !A.now.holdings[c] && !V.extra.includes(c)).map(c => `<option value="${c}">${esc(sym(c).name)}</option>`).join('')}</select></label><button class="an-ghost" data-x="reset"${changed || V.extra.length ? '' : ' disabled'}>되돌리기</button><button class="an-main" data-x="draft"${changed && !short ? '' : ' disabled'}>주문 초안 ${changed}건 만들기</button></div>
    <p class="sub">현재가로 계산하고 수수료와 세금은 뺐어요. 초안은 내 계좌에 생기고, 제출은 직접 해요.</p>`, '수량을 바꿔도 주문은 나가지 않아요', 'data-agent="off-limits"');
}
/* 점검 화면과 내 탭의 블록이 함께 쓰는 값. 가진 종목이 없으면 null */
function basis() {
  const rows = H.held(), all = H.total(), usdV = A.now.usd * fx(); if (!rows.length) return null;
  const m = H.measure(rows, usdV, all), sec = group(rows, all, m.rc), stock = rows.reduce((s, r) => s + r.value, 0), usdAll = usdV + rows.filter(r => isUS(r.c)).reduce((s, r) => s + r.value, 0);
  return { rows, all, usdV, usdAll, m, sec, stock, R: rules(rows, A.now.cash, usdV, all), topRisk: [...sec].sort((a, b) => b.rc - a.rc)[0] };
}
/* 먼저 볼 것: [갈 칸, 글] */
function firstPanel({ rows, m, R, topRisk }) {
  const bad = R.filter(x => !x.ok), gone = rows.filter(r => status(r.c) === '사라짐');
  const first = [...gone.map(r => ['why', `${r.name}: 적어 둔 구매 이유가 사라졌어요.`]), ...(topRisk && topRisk.rc > topRisk.w * 1.3 ? [['sector', `${topRisk.name}는 총자산의 ${topRisk.w.toFixed(0)}%인데 위험의 ${topRisk.rc.toFixed(0)}%를 차지해요.`]] : []), ['corr', `비중만 보면 ${m.nW.toFixed(1)}종목인데, 같이 움직이는 정도까지 보면 ${m.nC.toFixed(1)}종목이에요.`], ...(bad.length ? [['rule', `내 기준을 벗어난 항목이 ${bad.length}개 있어요.`]] : [])];
  return pn(title('먼저 볼 것'), `<ul class="an-first">${first.map(([to, t]) => `<li><button data-x="jump" data-v="${to}">${esc(t)}<span aria-hidden="true">↓</span></button></li>`).join('')}</ul>`, '누르면 해당 칸으로 가요');
}
/* 자산 구성: 종목, 업종, 자산군으로 나눠 봄 */
function mixPanel({ rows, sec, all, stock, usdV, usdAll }) {
  const assets = [['국내 주식', stock - (usdAll - usdV)], ['해외 주식', usdAll - usdV], ['원화 현금', A.now.cash], ['달러 예수금', usdV]].filter(x => x[1] > 0);
  const comp = V.comp === '종목' ? [...rows.map(r => [r.name, r.value]), ['원화 현금', A.now.cash], ['달러 예수금', usdV]] : V.comp === '업종' ? [...sec.map(g => [g.name, g.value]), ['원화 현금', A.now.cash], ['달러 예수금', usdV]] : assets;
  const hbar = L => { const max = Math.max(1, ...L.map(x => x[1])); return `<ul class="an-hb">${L.filter(x => x[1] > 0).map(([k, v]) => `<li><span>${esc(k)}</span><em><i style="width:${(v / max * 100).toFixed(1)}%"></i></em><span class="sub">${won(v)}원</span><b>${one(v / all * 100)}</b></li>`).join('')}</ul>` };
  return pn(title('자산 구성'), hbar(comp), seg('comp', [['종목', '종목'], ['업종', '업종'], ['자산군', '자산군']], V.comp));
}
function portfolio() {
  const base = basis();
  if (!base) return pn(title('포트폴리오 점검'), none('가진 종목이 없어요. 종목을 사면 여기에서 점검해 드려요.'));
  const { rows, all, usdV, usdAll, m, sec, stock, R, topRisk } = base, info = Object.fromEntries(rows.map(r => [r.c, H.one(r.c, r.price)])), w = r => r.value / all * 100;
  /* 진단 카드 */
  const pairs = rows.flatMap((a, i) => rows.slice(i + 1).map(b => [a, b, H.corr(a.c, b.c)])).sort((x, y) => y[2] - x[2]), avg = pairs.length ? pairs.reduce((s, x) => s + x[2], 0) / pairs.length : 0, names = p => p ? `${esc(p[0].name)}·${esc(p[1].name)} ${p[2].toFixed(2)}` : '–';
  const harm = k => { const L = rows.filter(r => info[r.c]?.[k] > 0); return L.length ? L.reduce((s, r) => s + r.value, 0) / L.reduce((s, r) => s + r.value / info[r.c][k], 0) : null };
  const wavg = k => { const L = rows.filter(r => info[r.c]?.[k] != null); return L.length ? L.reduce((s, r) => s + r.value * info[r.c][k], 0) / L.reduce((s, r) => s + r.value, 0) : null };
  const per = rows.filter(r => info[r.c]?.per).sort((a, b) => info[b.c].per - info[a.c].per), pay = rows.map(r => [r, r.value * (info[r.c]?.yield ?? 0) / 100]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), yearPay = pay.reduce((s, x) => s + x[1], 0);
  const hl = rows.map(r => [r, H.health(r.c)]).filter(x => x[1]), sick = hl.filter(x => x[1].bad.length), watch = hl.filter(x => x[1].watch);
  const top3 = rows.slice(0, 3).reduce((s, r) => s + w(r), 0), top = rows[0];
  const cards = card('집중도', one(top3), '상위 3종목 비중', [['가장 큰 종목', `${esc(top.name)} ${one(w(top))}`], ['가장 큰 업종', `${sec[0].name} ${one(sec[0].w)}`], ['보유 종목·업종', `${rows.length}개·${sec.length}개`], ['비중만 본 종목 수', m.nW.toFixed(1) + '개'], ['움직임까지 본 종목 수', m.nC.toFixed(1) + '개']])
    + card('변동 위험', one(m.vol), '예상 연 변동성', [['베타(코스피 대비)', m.beta.toFixed(2)], ['하루 VaR 95%', won(m.var95) + '원'], ['위험 기여 1위', (x => `${esc(x.name)} ${one(m.rc[x.c])}`)([...rows].sort((a, b) => m.rc[b.c] - m.rc[a.c])[0])], ['위험 기여 1위 업종', `${topRisk.name} ${one(topRisk.rc)}`]])
    + card('같이 움직이는 정도', avg.toFixed(2), '종목 사이 평균 상관계수', [['가장 높은 조합', names(pairs[0])], ['가장 낮은 조합', names(pairs.at(-1))], ['각 종목 변동성의 합', one(m.wsd)], ['분산으로 줄어든 폭', (m.wsd - m.stockVol).toFixed(1) + '%p']])
    + card('가격 수준', harm('per') ? harm('per').toFixed(1) + '배' : '–', '주식 전체 PER', [['PBR', harm('pbr') ? harm('pbr').toFixed(2) + '배' : '–'], ['영업이익률(금액 가중)', wavg('margin') != null ? one(wavg('margin')) : '–'], ['PER 최고', per[0] ? `${esc(per[0].name)} ${info[per[0].c].per.toFixed(1)}배` : '–'], ['PER 최저', per.at(-1) ? `${esc(per.at(-1).name)} ${info[per.at(-1).c].per.toFixed(1)}배` : '–']])
    + card('배당(예시)', stock ? one(yearPay / stock * 100) : '–', '주식 전체 배당수익률', [['1년 예상 배당(세전)', won(yearPay) + '원'], ['월평균', won(yearPay / 12) + '원'], ['배당이 가장 큰 종목', pay[0] ? `${esc(pay[0][0].name)} ${won(pay[0][1])}원` : '–'], ['배당 있는 종목', `${pay.length}/${rows.length}개`]])
    + card('자산·통화', one(stock / all * 100), '주식 비중', [['원화 현금', one(A.now.cash / all * 100)], ['달러 예수금', one(usdV / all * 100)], ['적용 환율', fx().toLocaleString('ko-KR') + '원'], ['환율 1%에 바뀌는 금액', won(usdAll * .01) + '원']]);
  const unit = c => isUS(c) ? '백만 달러' : '억', amt = (c, v) => `${won(v)}${unit(c)}`;
  const health = `<div class="an-card wide"><span class="sub">재무 건강</span><b>${sick.length}종목</b><small class="sub">영업이익이 이자비용보다 적거나, 순손실이 났거나, 흑자인데 영업현금흐름이 마이너스인 종목</small>${sick.map(([r, h]) => `<p>${nameBtn(r.c)} ${h.bad.join(', ')} <small class="sub">영업이익 ${amt(r.c, h.y.op)}, 순이익 ${amt(r.c, h.y.net)}, 영업현금흐름 ${amt(r.c, h.y.cfo)}, 이자비용 ${amt(r.c, h.interest)}(예시)</small></p>`).join('') || '<p class="sub">해당하는 종목이 없어요.</p>'}${watch.map(([r, h]) => `<p><small class="sub">참고</small> ${nameBtn(r.c)} 순이익보다 영업현금흐름이 크게 적어요 <small class="sub">순이익 ${amt(r.c, h.y.net)}, 영업현금흐름 ${amt(r.c, h.y.cfo)}</small></p>`).join('')}</div>`;
  /* 업종별 비교 */
  const sectorTable = `<div class="list"><table class="tb an-tb"><tr><th>업종</th><th class="names">종목</th><th>비중</th><th>위험 기여</th><th>베타</th><th>PER</th><th>배당수익률</th></tr>${sec.map(g => { const v = g.value, p = g.list.filter(r => info[r.c]?.per), hp = p.length ? p.reduce((s, r) => s + r.value, 0) / p.reduce((s, r) => s + r.value / info[r.c].per, 0) : null; return `<tr><td>${g.name}</td><td class="names">${g.list.map(r => esc(r.name)).join(', ')}</td><td>${one(g.w)}</td><td>${one(g.rc)}</td><td>${(g.list.reduce((s, r) => s + r.value * H.coef(r.c)[0], 0) / v).toFixed(2)}</td><td>${hp ? hp.toFixed(1) + '배' : '–'}</td><td>${one(g.list.reduce((s, r) => s + r.value * (info[r.c]?.yield ?? 0), 0) / v)}</td></tr>` }).join('')}</table></div>`;
  const mine = new Map(sec.map(g => [g.name, g.value / (stock || 1) * 100])), names2 = [...new Set([...mine.keys(), ...KOSPI.map(x => x[0])])], kk = Object.fromEntries(KOSPI);
  const vs = names2.filter(n => mine.has(n) && n !== 'ETF').sort((a, b) => mine.get(b) - mine.get(a)), miss = names2.filter(n => !mine.has(n) && kk[n] > 0), mx = Math.max(1, ...vs.map(n => Math.max(mine.get(n), kk[n] ?? 0)));
  const kospi = `<p class="an-legend"><span class="me"></span>내 주식 <span class="ko"></span>코스피(예시)</p><ul class="an-pair">${vs.map(n => `<li><span>${n}</span><em><i class="me" style="width:${(mine.get(n) / mx * 100).toFixed(1)}%"></i><i class="ko" style="width:${((kk[n] ?? 0) / mx * 100).toFixed(1)}%"></i></em><b>${mine.get(n).toFixed(1)}%<small class="sub">${(kk[n] ?? 0).toFixed(1)}%</small></b></li>`).join('')}</ul>${miss.length ? `<p class="sub">갖고 있지 않은 업종: ${miss.map(n => `${n} ${kk[n]}%`).join(', ')}</p>` : ''}`;
  /* 상관관계와 위험 기여 */
  const corrTable = `<div class="an-scroll"><table class="an-corr"><tr><th></th>${rows.map(r => `<th>${esc(r.name)}</th>`).join('')}</tr>${rows.map(a => `<tr><th>${esc(a.name)}</th>${rows.map(b => { const v = H.corr(a.c, b.c); return `<td class="${a.c === b.c ? 'self' : v >= .6 ? 'hi' : ''}" style="--v:${Math.max(0, v).toFixed(2)}" title="${esc(a.name)}·${esc(b.name)} ${v.toFixed(2)}">${a.c === b.c ? '1' : v.toFixed(2)}</td>` }).join('')}</tr>`).join('')}</table></div><p class="sub">진할수록 같이 움직여요. 실제 서비스는 최근 1년 주가로 계산해요.</p>`;
  const rcRows = [...rows.map(r => [r.name, w(r), m.rc[r.c]]), ['달러 예수금', usdV / all * 100, m.rc.USD ?? 0]].sort((a, b) => b[2] - a[2]), rcMax = Math.max(1, ...rcRows.map(x => Math.max(x[1], x[2])));
  const rc = `<p class="an-legend"><span class="ko"></span>비중 <span class="me"></span>위험 기여</p><ul class="an-pair">${rcRows.map(([k, a, b]) => `<li><span>${esc(k)}</span><em><i class="ko" style="width:${(a / rcMax * 100).toFixed(1)}%"></i><i class="me" style="width:${(Math.max(0, b) / rcMax * 100).toFixed(1)}%"></i></em><b>${one(b)}<small class="sub">${one(a)}</small></b></li>`).join('')}</ul><p class="sub">위험 기여는 계좌 전체 흔들림에서 그 자산이 차지하는 몫이에요. 음수는 다른 자산과 반대로 움직인 것이에요.</p>`;
  /* 종목별 계산값 */
  const pc = v => v == null ? '–' : `<span class="${cls(v)}">${pct(v, 1)}</span>`;
  const calc = `<div class="list"><table class="tb an-tb"><tr><th>종목</th><th class="names">업종</th><th>비중</th><th>베타</th><th>연 변동성</th><th>위험 기여</th><th>PER</th><th>EV/EBITDA</th><th>매출 증감</th><th>영업이익 증감</th><th>배당수익률</th></tr>${rows.map(r => { const x = info[r.c]; return `<tr><td>${nameBtn(r.c)}</td><td class="names">${r.sector}</td><td>${one(w(r))}</td><td>${H.coef(r.c)[0].toFixed(2)}</td><td>${one(H.coef(r.c)[1])}</td><td>${one(m.rc[r.c])}</td><td>${x?.per ? x.per.toFixed(1) + '배' : '–'}</td><td>${x?.ev ? x.ev.toFixed(1) + '배' : '–'}</td><td>${pc(x?.sales)}</td><td>${pc(x?.op)}</td><td>${x ? one(x.yield) : '–'}</td></tr>` }).join('')}<tr class="sum"><td>주식 전체</td><td></td><td>${one(stock / all * 100)}</td><td>${m.beta.toFixed(2)}</td><td>${one(m.stockVol)}</td><td>${one(rows.reduce((s, r) => s + m.rc[r.c], 0))}</td><td>${harm('per') ? harm('per').toFixed(1) + '배' : '–'}</td><td></td><td></td><td></td><td>${one(stock ? yearPay / stock * 100 : 0)}</td></tr></table></div><p class="sub">매출·영업이익 증감은 최근 연도를 그 앞 해와 견준 값이에요. 종목을 누르면 상세 화면이 열려요.</p>`;
  const rule = `<ul class="an-rules">${R.map(x => `<li><div><b>${x.label}</b><small class="sub">지금 ${x.now}</small></div><label><input data-k="limit" data-v="${x.k}" inputmode="numeric" value="${x.limit}" aria-label="${x.label}"><span>% ${x.unit}</span></label>${badge(x.ok ? '지킴' : '벗어남', x.ok ? '' : 'bad')}</li>`).join('')}</ul><p class="sub">숫자를 적고 Enter를 누르면 바로 바뀌어요. 기준을 벗어나도 주문은 막지 않아요.</p>`;
  return firstPanel(base)
    + pn(title('포트폴리오 진단'), `<p class="an-total"><span class="sub">총자산</span><b>${won(all)}원</b></p><div class="an-cards">${cards}${health}</div>`, '지금 값, 지어낸 예시')
    + whyPanel(rows)
    + pn(title('업종별 비교'), sectorTable, '비중은 총자산 대비', 'id="an-sector"')
    + `<p class="an-ask"><i class="mark"></i><span class="sub">이럴 땐 어떻게 될까요</span>${['반도체 20% 빠지면?', '코스피 10% 내리면?', '환율 5% 떨어지면?'].map(t => `<button data-x="ask" data-v="${t}">${t}</button>`).join('')}</p>`
    + `<div class="an-two">${mixPanel(base)}${pn(title('코스피와 업종 비교'), kospi, '주식 안에서의 비중')}</div>`
    + `<div class="an-two">${pn(title('상관관계'), corrTable, '1에 가까울수록 같이 움직임', 'id="an-corr"')}${pn(title('비중과 위험 기여'), rc)}</div>`
    + pn(title('종목별 계산값'), calc)
    + pn(title('내 기준 점검'), rule, '숫자는 직접 바꿔요', 'id="an-rule"')
    + rebalance(rows, all, usdV);
}

/* ═════════ 행동 로그 ═════════ */
const RECS = [['views', '종목·섹터 조회'], ['screens', '주문 전에 본 화면'], ['surge', '급등락 때 접속·주문'], ['why', '적어 둔 매수 이유']];
/* 가입할 때 동의한 만큼 켜 둠. 적어 둔 이유는 직접 쓴 글이라 처음부터 켬 */
export const recording = () => ({ views: !!user.terms?.views, screens: !!user.terms?.acts, surge: !!user.terms?.acts, why: true, ...st.rec });
/* 이번에 본 종목을 조회 기록에 남김. main.js가 종목을 바꿀 때 부름 */
/* 지금은 꺼도, 켜져 있던 동안 모은 기록은 지우기 전까지 남아 있어서 분석에 계속 보여 줌. 적어 둔 이유는 직접 쓴 글이라 늘 있음 */
export const kept = k => k === 'why' || recording()[k] || !!st.had?.[k] || !!(k === 'views' ? user.terms?.views : user.terms?.acts);
export function recordView(code) { if (!recording().views) return; st.views = [{ code, t: Date.now() }, ...(st.views ?? [])].slice(0, 100); keep() }
const bar1 = (k, v, label, alt) => `<li><span>${k}</span><em><i${alt ? ' class="alt"' : ''} style="width:${Math.min(100, v).toFixed(0)}%"></i></em><b>${label ?? v.toFixed(0) + '%'}</b></li>`;
function sectors(rows) {
  const V2 = H.views(st.cleared ? [] : st.views ?? []), all = V2.reduce((s, x) => s + x.n, 0) || 1, by = new Map(); for (const x of V2) by.set(x.sector, (by.get(x.sector) ?? 0) + x.n);
  const stock = rows.reduce((s, r) => s + r.value, 0) || 1, mine = new Map(); for (const r of rows) mine.set(r.sector, (mine.get(r.sector) ?? 0) + r.value);
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 5), miss = V2.find(x => !A.now.holdings[x.c]), few = rows.map(r => [r, V2.find(x => x.c === r.c)?.n ?? 0]).sort((a, b) => a[1] - b[1])[0];
  const share = n => (by.get(n) ?? 0) / all * 100, hold = n => (mine.get(n) ?? 0) / stock * 100;
  return `<p class="an-lead">조회의 ${share(top[0][0]).toFixed(0)}%가 ${top[0][0]}이고, 보유 주식은 ${hold(top[0][0]).toFixed(0)}%가 ${top[0][0]}예요</p><p class="an-legend"><span class="me"></span>조회 비중 <span class="ko"></span>보유 비중</p><ul class="an-pair">${top.map(([n]) => `<li><span>${n}</span><em><i class="me" style="width:${share(n).toFixed(1)}%"></i><i class="ko" style="width:${hold(n).toFixed(1)}%"></i></em><b>${share(n).toFixed(0)}%<small class="sub">${hold(n).toFixed(0)}%</small></b></li>`).join('')}</ul>
    <dl class="an-kv"><div><dt>많이 봤지만 사지 않은 종목</dt><dd>${miss ? `${esc(miss.name)} ${miss.n}회` : '–'}</dd></div><div><dt>들고 있지만 거의 안 본 종목</dt><dd>${few ? `${esc(few[0].name)} ${few[1]}회` : '–'}</dd></div></dl>`;
}
function screens(B) {
  const rate = f => B.filter(f).length / B.length * 100, win = (k, label) => bar1(label, rate(b => b[k.split('.')[0]][k.split('.')[1]]));
  const fin = w => bar1('재무·공시', rate(b => b[w].fin || b[w].file));
  const none2 = rate(b => !b.seenFin);
  const n10 = Math.round(none2 / 10);
  return `<p class="an-lead">${n10 ? `매수 10번 중 ${n10}번은 재무·공시를 안 보고 샀어요` : '거의 매번 재무·공시를 보고 샀어요'}</p><h4>고를 때, 주문 7일 전부터 1시간 전까지</h4><ul class="an-hb short">${win('far.news', '뉴스')}${win('far.chart', '차트')}${fin('far')}${win('far.ai', 'AI 분석')}</ul><h4>들어갈 때, 주문 직전 1시간</h4><ul class="an-hb short">${win('near.chart', '차트')}${win('near.book', '호가')}${win('near.news', '뉴스')}${fin('near')}${win('near.ai', 'AI 분석')}</ul><p class="sub">앱에서 산 ${B.length}건 기준이에요.</p>`;
}
function surge(B) {
  const bk = [['5% 이상 하락', -99, -5], ['2~5% 하락', -5, -2], ['±2% 안', -2, 2], ['2~5% 상승', 2, 5], ['5% 이상 상승', 5, 99]].map(([k, a, b]) => [k, B.filter(x => x.chg >= a && x.chg < b).length]), max = Math.max(1, ...bk.map(x => x[1]));
  const v = H.visits(), early = B.filter(b => b.time < '09:30').length / B.length * 100;
  return `<p class="an-lead">매수의 ${(B.filter(b => b.chg >= 5).length / B.length * 100).toFixed(0)}%는 그날 5% 이상 오른 종목이었어요</p><ul class="an-hb short">${bk.map(([k, n]) => bar1(k, n / max * 100, n + '건')).join('')}</ul><p class="sub">살 때 그 종목의 당일 등락률</p><dl class="an-kv"><div><dt>하루 접속, 평소 / 코스피 급등락일</dt><dd>${v.usual.toFixed(1)}회 / ${v.big.toFixed(1)}회</dd></div><div><dt>장 시작 30분 안에 낸 주문</dt><dd>${early.toFixed(0)}%</dd></div></dl>`;
}
function perf(B) {
  const row = (name, L) => { const e5 = L.filter(b => b.ex5 != null), e20 = L.filter(b => b.ex20 != null), m = (A2, k) => A2.length ? A2.reduce((s, b) => s + b[k], 0) / A2.length : null, v = x => x == null ? '–' : `<span class="${cls(Math.abs(x) < .05 ? 0 : x)}">${pct(Math.abs(x) < .05 ? 0 : x, 1).replace('%', '%p')}</span>`; return `<tr><td>${name} <small class="sub">${L.length}건</small></td><td>${v(m(e5, 'ex5'))}</td><td>${v(m(e20, 'ex20'))}</td><td>${e20.length ? (e20.filter(b => b.ex20 > 0).length / e20.length * 100).toFixed(0) + '%' : '–'}</td><td class="sub">${L.length - e20.length}건</td></tr>` };
  return `<div class="list"><table class="tb an-tb"><tr><th>산 뒤 코스피보다</th><th>5일 뒤</th><th>20일 뒤</th><th>더 오른 비율</th><th>집계 전</th></tr>${row('재무·공시를 보고 산', B.filter(b => b.seenFin))}${row('안 보고 산', B.filter(b => !b.seenFin))}${row('5% 이상 올랐을 때 산', B.filter(b => b.chg >= 5))}${row('그 밖에 산', B.filter(b => b.chg < 5))}</table></div><p class="sub">'더 오른 비율'은 20거래일 기준이에요. 건수가 적으면 우연일 수 있고, 그 행동 때문이라는 뜻은 아니에요.</p>`;
}
function holding(B) {
  const med = L => { const v = H.median(L.map(b => b.hold)); return v == null ? '–' : v.toFixed(0) + '일' };
  const lose = B.filter(b => b.sold && b.pnl < 0), win = B.filter(b => b.sold && b.pnl > 0), stop = A.now.limits.stop ?? 5, k = H.stopKept(stop);
  return `<table class="tb an-tb"><tr><th>적어 둔 목적</th><th>건수</th><th>보유 기간(가운데 값)</th></tr>${H.GOALS.map(g => { const L = B.filter(b => b.goal === g); return `<tr><td>${g}</td><td>${L.length}건</td><td>${med(L)}</td></tr>` }).join('')}</table><dl class="an-kv"><div><dt>전체 보유 기간</dt><dd>${med(B)}</dd></div><div><dt>수익 난 종목</dt><dd>${med(win)}</dd></div><div><dt>손실 난 종목</dt><dd>${med(lose)}</dd></div></dl><div class="an-stop"><label>손절 기준 −<input data-k="stop" inputmode="numeric" value="${stop}" aria-label="손절 기준 퍼센트">%</label><span>${k.hit ? `기준에 닿은 ${k.hit}번 가운데 ${k.kept}번은 바로 팔았어요 <b>(${(k.kept / k.hit * 100).toFixed(0)}%)</b>` : '기준에 닿은 매수가 없어요'}</span></div><p class="sub">'바로'는 그날이나 다음 거래일이에요. 아직 안 판 종목의 보유 기간은 오늘까지로 셌어요.</p>`;
}
function recent(B) {
  const mark = x => x ? '<span class="y" aria-label="봄">✓</span>' : '<span class="sub" aria-label="안 봄">·</span>';
  return `<div class="list"><table class="tb an-tb an-checks"><tr><th>날짜</th><th>종목</th><th>살 때 등락</th><th>차트</th><th>호가</th><th>뉴스</th><th>재무</th><th>공시</th><th>AI 분석</th></tr>${B.slice(0, 10).map(b => `<tr><td>${d2(b.day)}</td><td>${nameBtn(b.code)}</td><td class="${cls(b.chg)}">${pct(b.chg, 1)}</td>${['chart', 'book', 'news', 'fin', 'file', 'ai'].map(k => `<td>${mark(b.near[k] || b.far[k])}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
const FILTERS = ['전체', '종목 조회', '주문 전에 본 화면', '급등락 때 접속·주문', '매수 이유'];
function records(B, rec) {
  const at = t => `${d2(t)}`, NAMES = { chart: '차트', book: '호가', news: '뉴스', fin: '재무', file: '공시', ai: 'AI 분석' };
  const L = [];
  if (rec.views) for (const v of (st.views ?? []).slice(0, 20)) L.push({ t: v.t, when: new Date(v.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }), k: '종목 조회', tag: '조회', text: `${sym(v.code).name} 화면을 봄` });
  if (!st.cleared) for (const b of B.slice(0, 40)) {
    const seen = Object.keys(NAMES).filter(k => b.near[k]).map(k => NAMES[k]);
    if (rec.screens) L.push({ t: b.day, when: `${at(b.day)} ${b.time.slice(0, 5)}`, k: '주문 전에 본 화면', tag: '주문 전', text: `${sym(b.code).name} 매수, ${seen.length ? seen.join(', ') : '아무 화면도'} 보고 주문` });
    if (rec.surge && Math.abs(b.chg) >= 5) L.push({ t: b.day + 1, when: `${at(b.day)} ${b.time.slice(0, 5)}`, k: '급등락 때 접속·주문', tag: '급등락', text: `${sym(b.code).name} ${pct(b.chg, 1)}일 때 매수` });
  }
  if (rec.why) for (const [c, w] of Object.entries(A.now.why ?? {})) if (A.now.memos[c]) L.push({ t: Date.parse(`2026-${w.at.replace('.', '-')}`) || 0, when: w.at, k: '매수 이유', tag: '매수 이유', text: `${sym(c).name}에 “${A.now.memos[c]}”라고 적음` });
  L.sort((a, b) => b.t - a.t);
  const F = V.filter === '전체' ? L : L.filter(x => x.k === V.filter), show = V.more ? F : F.slice(0, 8);
  return pn(title('기록 원본'), `<div class="an-chips btn">${FILTERS.map(f => `<button data-x="filter" data-v="${f}" aria-pressed="${V.filter === f}">${f}</button>`).join('')}</div>${show.length ? `<ul class="an-rec">${show.map(x => `<li><span class="sub">${x.when}</span><em>${x.tag}</em><span>${esc(x.text)}</span></li>`).join('')}</ul>` : none('이 종류의 기록이 없어요')}${F.length > 8 ? `<button class="an-more" data-x="allrec">${V.more ? '접기' : `더 보기 ${F.length - 8}개`}</button>` : ''}`, '위 분석이 나온 근거, 최근순');
}
function manage(on) {
  return pn(title('기록 관리'), `<p class="sub">본인만 볼 수 있고 내 계좌의 분석에만 써요. 끄면 그때부터 모으지 않아요.</p><ul class="an-toggles">${RECS.map(([k, t]) => `<li><label>${t}<input type="checkbox" data-k="rec" data-v="${k}"${on[k] ? ' checked' : ''}></label></li>`).join('')}</ul><button class="an-ghost${V.ask ? ' bad' : ''}" data-x="clear"${st.cleared ? ' disabled' : ''}>${st.cleared ? '쌓인 기록을 지웠어요' : V.ask ? '한 번 더 누르면 지워요' : '쌓인 기록 지우기'}</button>`, '', 'data-agent="off-limits"');
}
function log() {
  const on = recording(), rec = Object.fromEntries(RECS.map(([k]) => [k, kept(k)])), B = st.cleared ? [] : H.buys(), rows = H.held(), T = st.cleared ? null : H.style(), off = k => on[k] ? '' : '지금은 모으지 않아요';
  if (!rec.views && !rec.screens && !rec.surge) return pn(title('행동 로그'), `${none('행동 기록에 동의하지 않아 모으지 않고 있어요. 켜면 그때부터 모아서 분석해요.')}<button class="an-main" data-x="recon">기록 켜기</button>`) + manage(on);
  if (!T) return pn(title('행동 로그'), none(st.cleared ? '쌓인 기록을 지웠어요. 지금부터 다시 모아요.' : '매수 기록이 모자라 아직 성향을 알 수 없어요.')) + records([], rec) + manage(on);
  const head = `<section class="pn an-style"><h2><b>${T.name}</b><span class="meta">매일 장 마감 뒤 갱신, 체결 ${T.filled}건 누적</span></h2><p class="an-lead">${T.line}</p><p>근거: 매수 ${T.total}번 가운데 재무·공시를 본 건 ${T.fin.toFixed(0)}%, 뉴스를 본 건 ${T.news.toFixed(0)}%예요. 보유 기간은 가운데 값으로 ${T.hold.toFixed(0)}거래일이에요.</p><p class="sub">닮은 투자자 <b>${T.who}</b>. ${T.fact}<br>다른 점: ${T.diff}</p></section>`;
  return head
    + `<div class="an-two">${rec.views ? pn(title('종목·섹터 조회'), sectors(rows), off('views')) : ''}${rec.screens ? pn(title('주문 전에 본 화면'), screens(B), off('screens')) : ''}</div>`
    + `<div class="an-two">${rec.surge ? pn(title('급등락 때 접속·주문'), surge(B), off('surge')) : ''}${rec.why ? pn(title('매수 이유와 보유 기간'), holding(B)) : ''}</div>`
    + (rec.screens ? pn(title('매수 후 성과 비교'), perf(B)) + pn(title('최근 매수 10번, 사기 전에 본 것'), recent(B), '주문 전 7일 안에 본 화면') : '')
    + records(B, rec) + manage(on)
    + '<p class="sub an-tail">기록에서 계산한 사실만 보여 주고 매매 의견은 드리지 않아요. 조회, 본 화면, 살 때 등락률은 지어낸 예시예요.</p>';
}

/* ═════════ 그리기와 누르기 ═════════ */
const VIEW = { report, port: portfolio, log };
let el = null;
const typing = () => el.contains(document.activeElement) && !!document.activeElement.closest('input:not([type=checkbox]):not([type=radio]),textarea,select');
function draw() {
  if (!el || el.hidden) return;
  morph(el, VIEW[S.acct]());
  for (const i of el.querySelectorAll('input[type=checkbox],input[type=radio]')) i.checked = i.hasAttribute('checked');
  for (const s of el.querySelectorAll('select')) s.value = '';
  /* 고른 막대가 보이게. 고른 것이나 너비가 바뀔 때만 옮겨서, 직접 넘겨 본 자리는 그대로 둠 */
  const bar = el.querySelector('.an-strip'), on = bar?.querySelector('[aria-pressed=true]'); if (!on) return;
  const k = `${st.kind}|${on.dataset.v}|${bar.scrollWidth}|${bar.clientWidth}`; if (V.strip === k) return; V.strip = k;
  const a = on.getBoundingClientRect(), b = bar.getBoundingClientRect(); bar.scrollLeft += a.right > b.right ? a.right - b.right : a.left < b.left ? a.left - b.left : 0;
}
const jump = to => el.querySelector(`#an-${to}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
function saveReason(c) {
  const box = el.querySelector(`.an-edit[data-code="${c}"]`); if (!box) return;
  const text = box.querySelector('textarea').value.trim(), goal = box.querySelector('input[name=goal]:checked')?.value ?? H.GOALS[0], tags = [...box.querySelectorAll('input[name=tag]:checked')].map(x => x.value), now = new Date();
  if (!text && !tags.length && !A.now.memos[c]) { V.form = { ...V.form, goal, empty: true }; box.querySelector('textarea').blur(); return draw() }
  const memos = { ...A.now.memos }, why = { ...A.now.why };
  if (text || tags.length) { memos[c] = text || tags.join(', '); why[c] = { goal, tags, at: `${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}` } } else { delete memos[c]; delete why[c] }
  setAccount({ ...A.now, memos, why }); V.edit = null; draw();
}
function makeDrafts() {
  const at = Date.now(), L = Object.entries(V.delta).filter(([, d]) => d).map(([c, d], i) => ({ id: at + i, code: c, side: d > 0 ? 'buy' : 'sell', qty: Math.abs(d), price: q(c).price, at }));
  if (!L.length) return; setAccount({ ...A.now, drafts: [...(A.now.drafts ?? []), ...L] }); V.delta = {}; V.extra = []; go.note('초안', `주문 초안 ${L.length}건을 내 계좌에 만들었어요. 확인하고 직접 제출해 주세요`); draw();
}
function click(e) {
  const b = e.target.closest('[data-x]'); if (!b || b.disabled) return; const { x, v } = b.dataset; if (x !== 'clear') V.ask = false;
  if (x === 'kind') { st.kind = v; V.sel = null; keep() }
  else if (x === 'sel') V.sel = v
  else if (x === 'move') { const { list } = H.periods(st.kind), i = list.findIndex(p => p.key === V.sel), j = (i < 0 ? list.length - 1 : i) + +v; if (list[j]) V.sel = list[j].key }
  else if (x === 'list') V.list = !V.list
  else if (x === 'alert') { const on = !st.alert?.[st.kind]; st.alert = { ...st.alert, [st.kind]: on }; keep(); if (on) go.note('알림', `${KINDS.find(k => k[0] === st.kind)[1]} 리포트가 발행되면 알려 드릴게요`) }
  else if (x === 'jump') return jump(v)
  else if (x === 'go') return showSym(v)
  else if (x === 'ask') return run(v)
  else if (x === 'comp') V.comp = v
  else if (x === 'ev') V.open = V.open === v ? null : v
  else if (x === 'edit') { V.edit = v; V.form = formOf(v) }
  else if (x === 'cancel') V.edit = null
  else if (x === 'save') return saveReason(v)
  else if (x === 'whyalert') { const on = !st.why?.[v]; st.why = { ...st.why, [v]: on }; keep(); if (on) go.note('구매 이유', `${sym(v).name} 구매 이유에 대한 판단이 바뀌면 알림함과 텔레그램으로 알려 드릴게요`, v, undefined, 'port:why') }
  else if (x === 'whyall') { const L = H.held().filter(r => A.now.memos[r.c]), on = !L.every(r => st.why?.[r.c]); st.why = Object.fromEntries(L.map(r => [r.c, on])); keep(); if (on && L.length) go.note('구매 이유', `${L.length}개 종목의 구매 이유 판단이 바뀌면 알려 드릴게요`) }
  else if (x === 'less') V.delta[v] = (V.delta[v] ?? 0) - 1
  else if (x === 'more') V.delta[v] = (V.delta[v] ?? 0) + 1
  else if (x === 'reset') { V.delta = {}; V.extra = [] }
  else if (x === 'draft') return makeDrafts()
  else if (x === 'filter') { V.filter = v; V.more = false }
  else if (x === 'allrec') V.more = !V.more
  else if (x === 'recon') { st.rec = { views: true, screens: true, surge: true, why: true }; delete st.cleared; keep() }
  else if (x === 'clear') { if (!V.ask) V.ask = true; else { V.ask = false; st.cleared = Date.now(); st.views = []; keep() } }
  draw();
}
function change(e) {
  const t = e.target, k = t.dataset.k; if (!k) return;
  if (k === 'add') { if (t.value) V.extra = [...V.extra, t.value]; draw() }
  else if (k === 'limit') { const n = Math.round(+t.value.replace(/[^\d.]/g, '')); if (n >= 0 && n <= 100) setAccount({ ...A.now, limits: { ...A.now.limits, [t.dataset.v]: n } }); t.blur(); draw() }
  else if (k === 'stop') { const n = Math.round(+t.value.replace(/[^\d.]/g, '')); if (n >= 1 && n <= 50) setAccount({ ...A.now, limits: { ...A.now.limits, stop: n } }); t.blur(); draw() }
  else if (k === 'rec') { const on = recording(); st.had = { ...st.had, ...Object.fromEntries(Object.keys(on).filter(x => on[x]).map(x => [x, true])) }; st.rec = { ...on, [t.dataset.v]: t.checked }; keep(); draw() }
}
function build() {
  el = document.createElement('div'); el.className = 'ana-page'; el.hidden = true; cv.append(el);
  el.addEventListener('click', click); el.addEventListener('change', change);
  el.addEventListener('input', e => { const t = e.target, box = t.closest('.an-edit'); if (!box) return; V.form.empty = false; if (t.name === 'goal') V.form.goal = t.value; else if (t.name === 'tag') V.form.tags = [...box.querySelectorAll('input[name=tag]:checked')].map(x => x.value); else V.form.text = t.value });
  /* 이유 칸: Enter는 저장, Shift+Enter는 다음 줄. 한글을 합치는 중에 누른 Enter는 줄이 바뀌기 직전에 와서 글자가 잘리지 않음 */
  let shift = false; el.addEventListener('keydown', e => { shift = e.shiftKey; if (e.key === 'Escape' && e.target.dataset.k === 'why') { V.edit = null; draw() } });
  el.addEventListener('beforeinput', e => { if (shift || e.inputType !== 'insertLineBreak' || e.target.dataset.k !== 'why') return; e.preventDefault(); saveReason(e.target.closest('.an-edit').dataset.code) });
}
/* ───────── 내 탭의 블록: 점검 화면과 같은 칸. 고른 기간과 나누는 기준도 함께 씀 ───────── */
const latest = () => { const { list } = H.periods(st.kind); return list.find(p => p.key === V.sel) ?? list.at(-1) };
const empty = (t, why) => pn(title(t), none(why));
export const BLOCK = {
  anSum: () => { const sel = latest(); return sel ? pn(title(`${H.label(sel)} 성과`), kpis(H.change(sel.start, sel.last)), seg('kind', KINDS, st.kind)) : empty('성과 요약', '아직 발행한 리포트가 없어요.') },
  anCurve: () => { const sel = latest(); return sel ? curve(H.steps(sel)) : empty('누적 실현 수익률', '아직 발행한 리포트가 없어요.') },
  anFirst: () => { const b = basis(); return b ? firstPanel(b) : empty('먼저 볼 것', '가진 종목이 없어요.') },
  anMix: () => { const b = basis(); return b ? mixPanel(b) : empty('자산 구성', '가진 종목이 없어요.') },
};
export function blockClick(e) {
  const b = e.target.closest('[data-x]'); if (!b || b.disabled) return; const { x, v } = b.dataset;
  if (x === 'jump') return openAnalysis('port', { part: v });
  if (x === 'kind') { st.kind = v; V.sel = null; keep() } else if (x === 'comp') V.comp = v; else return;
  go.refresh(Object.keys(BLOCK));
}
/* 내 계좌의 세부 탭 줄. 세부 탭을 바꿔도 같은 자리에 있고, 고른 칸을 가리키는 바탕이 미끄러져 옮겨 감 */
let nav = null;
function syncNav() {
  const on = pageNow() === 'account' && S.linked; if (!nav) { if (!on) return; nav = document.createElement('div'); nav.className = 'acct-nav'; cv.prepend(nav) }
  nav.hidden = !on; if (!on) return;
  const i = SUBTABS.findIndex(a => a[0] === S.acct);
  morph(nav, `<div class="an-bar"><span class="seg" style="--n:${SUBTABS.length};--i:${i}"><i></i>${SUBTABS.map(([v, t]) => `<button data-act="acct" data-v="${v}" aria-pressed="${v === S.acct}">${t}</button>`).join('')}</span><span class="sub">${SUBTABS[i][2]}</span></div>`);
}
/* 탭이 바뀔 때마다 부름. 연결 전에는 잠겨 있어 보이지 않음 */
let shown = '';
export function syncAnalysis() {
  syncNav();
  const on = pageNow() === 'account' && S.acct !== 'bal' && S.linked; if (!el) { if (!on) return; build() }
  if (el.hidden === !on && (!on || shown === S.acct)) return;
  el.hidden = !on; if (on) { shown = S.acct; V.strip = ''; el.scrollTop = 0; draw(); ready().then(draw) }
}
/* 시연 도구(app/demo.js)가 읽고 바꾸는 것: 지어낸 성향과 한빛테크 판정, 행동 기록 동의. 실제 서비스에는 없음 */
export const demoState = () => { const r = recording(); return { ...picked(), consent: r.views || r.screens || r.surge, cleared: !!st.cleared } };
export function demoSet(next) { Object.assign(st, next); keep(); H.setDemo(picked()); V.sel = null; V.open = null; draw() }
export function demoConsent(on) {
  delete st.rec; delete st.had; delete st.cleared; keep(); V.more = false; V.filter = '전체'; V.ask = false;
  setUser({ ...user, terms: { ...user.terms, views: on, acts: on } }); draw();
}
export const redrawAnalysis = () => draw();
/* 노치의 AI가 해당 칸을 열어 줄 때 */
export function openAnalysis(tab, { part, kind, key } = {}) { if (kind) st.kind = kind; V.sel = key || null; keep(); go.acct(tab); draw(); if (part) requestAnimationFrame(() => jump(part)); else if (el) el.scrollTop = 0 }
setInterval(() => { if (el && !el.hidden && !typing() && !document.hidden) draw() }, 5000);
