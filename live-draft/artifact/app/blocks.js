// 블록 안에 들어가는 내용. 무엇을 보여 줄지는 블록 크기가 정함. 값은 모두 백엔드에서 온 것이고, 없는 것은 없다고 적음.
// s.w와 s.h는 글자 크기로 잰 안쪽 너비와 높이. data-x가 큰 것부터 넘칠 때 빠짐
import { sym, search, sameSector } from '../src/market/index.js';
import { hasVenues } from '../src/market/venue.js';
import { S, A, M, BANK, NAME, esc, won, pct, cls, signed, big, shares, fp, moneyS, ms, span, q, p, got, worth, todayGain, stat, similar, movesOf, moveNow, daysOf, lim, dayOf, mark, badges, times, venueOf } from './core.js';
import { orderView } from './order.js';
import { marketStamp } from './market-stamp.js';

const sourceLine = data => `<p class="det sub" title="한국 시간 기준">${esc(marketStamp(data))}</p>`;

const venueNow = venueOf;
const more = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>', less = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7"/></svg>';
export const tabs = (act, L, cur, label) => `<span class="tx" role="group" aria-label="${label}">${L.map(x => `<button data-act="${act}" data-v="${x}" aria-pressed="${x === cur}">${x}</button>`).join('')}</span>`;
const grow = k => S.tab === 'my' ? '' : `<button class="ic" data-act="big" data-v="${k}" aria-label="${NAME[k]} ${S.big === k ? '원래 크기로' : '크게 보기'}" title="${S.big === k ? '원래 크기로' : '크게 보기'}">${S.big === k ? less : more}</button>`;
const T = (k, o = {}) => `<h2>${o.bare ? '' : `<b>${NAME[k]}</b>`}${o.tabs || ''}<span class="meta">${o.meta || ''}</span>${o.big ? grow(k) : ''}</h2>`;
/* 가운데에서 양쪽으로 뻗는 막대: 두께가 언제나 같고, 화면 배율이 바뀌어도 흔들리지 않게 줄무늬를 쓰지 않음 */
const bar2 = (n, v, w, t) => `<span>${n}</span><span class="bar two"><i class="${w < 0 ? 'l' : 'r'}" style="width:${(Math.abs(w) / 2).toFixed(1)}%;--c:${w < 0 ? 'var(--dn)' : 'var(--up)'}"></i></span><span class="${t}">${v}</span>`;
const cell = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
const table = (head, rows, o = {}) => `<table class="tb"${o.x ? ` data-x="${o.x}"` : ''}><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map((r, i) => `<tr${o.from != null ? ` data-x="${o.from + i}"` : ''}>${r.map(c => `<td${c[1] ? ` class="${c[1]}"` : ''}>${c[0]}</td>`).join('')}</tr>`).join('')}</table>`;
const days2 = x => x.from === x.to ? ms(x.from) : `${ms(x.from)}~${ms(x.to)}`;
const dot = s => s ? s.replaceAll('-', '.') : '';

export function watchList() {
  const W = S.watch; if (W.q.trim()) return search(W.q).map(s => s.code);
  return W.tab === '보유' ? S.linked ? Object.keys(A.now.holdings) : [] : W.tab === '최근' ? S.recent : S.list;
}
const noWatch = () => S.watch.q ? '찾는 종목이 없어요' : S.watch.tab === '최근' ? '종목을 열어 보면 여기에 쌓여요' : S.watch.tab === '보유' ? S.linked ? '가진 종목이 없어요' : '계좌를 연결하면 보유 종목이 보여요' : !BANK.userId ? '로그인하면 관심종목을 쓸 수 있어요' : esc(S.listWhy) || '관심종목이 없어요. 종목을 검색해서 별을 눌러 넣어 주세요.';

/* 비슷하게 움직였던 때: 이유가 아니라 숫자만 견줌 */
function past() {
  const Z = similar(), v = x => [pct(x, 1), cls(x)]; return `<div data-x="40"><h3>비슷하게 움직였던 때</h3><p class="sub">${Z.list.length ? `최근 ${Z.months}개월에 ${Z.list.length}번 있었어요. 다음 날 가운데 값은 ${pct(Z.d1, 1)}, 닷새 뒤는 ${pct(Z.d5, 1)}예요.` : `최근 ${Z.months}개월에는 이만큼 움직인 때가 없었어요.`}</p></div>${Z.list.length ? table(['언제', '움직임', '다음 날', '닷새 뒤'], Z.list.slice(0, 6).map(x => [[days2(x)], v(x.pct), v(x.d1), v(x.d5)]), { from: 41 }) : ''}`;
}
const WAIT = '<div class="wait"><i></i><i></i><i></i></div>';
/* 투자자별 순매수를 더하는 기간과 백엔드의 칸 이름 */
export const TERMS = { '1일': 'oneDay', '5일': 'fiveDays', '20일': 'twentyDays' }, WHO = [['외국인', 'foreign'], ['기관', 'institutional'], ['개인', 'individual']];
export const VIEW = {
  acct(s) {
    const g = S.linked ? todayGain() : 0, w = S.linked ? worth() : 0, L = S.linked ? [['내 자산', won(w) + '원', ''], ['오늘 손익', signed(g) + '원', pct(w - g ? g / (w - g) * 100 : 0), g], ['예수금', won(A.now.cash) + '원', '']] : [['내 계좌', '<button class="tlink" data-act="tab" data-v="mypage">계좌 연결</button>', '']];
    const d = x => `<dt>${x[0]}</dt><dd class="${x[0] === '오늘 손익' ? cls(x[3]) : ''}">${x[1]}${x[2] ? `<small class="${cls(x[3])}"> ${x[2]}</small>` : ''}</dd>`;
    const em = t => [...String(t).replace(/<[^>]*>/g, '')].reduce((a, c) => a + (c > '\u1100' ? .92 : /[.,\s]/.test(c) ? .3 : .6), 0); let room = s.w, n = 0; for (const x of L) { room -= em(x[0]) + em(x[1]) + em(x[2]) + 2.6; if (room < -1.6) break; n++ }
    return s.h < 4 ? L.slice(0, Math.max(2, n)).map(x => `<div>${d(x)}</div>`).join('') : T('acct') + `<dl class="cards">${L.map((x, i) => `<div data-x="${i}">${d(x)}</div>`).join('')}</dl>`;
  },
  watch(s) {
    const W = S.watch, L = watchList(), row = k => {
      const x = q(k), h = S.linked ? A.now.holdings[k] : null, g = h && (x.price - h.avg) * h.qty, mine = S.list.includes(k), y = sym(k);
      return `<li ${k === S.sym ? 'class="on"' : ''}><button data-act="sym" data-v="${k}" ${k === S.sym ? 'aria-current="true"' : ''} ${k === S.wait ? 'aria-busy="true"' : ''}><span class="nm">${esc(y.name)}${badges(y).slice(0, 1).map(b => `<em>${b[0].replace('투자', '')}</em>`).join('')}<small class="sub">${h && x.price ? `${h.qty}주 <span class="${cls(g)}">${moneyS(k, g).replace('원', '')}</span>` : esc(y.sector)}</small></span><i></i><span class="pr">${x.price ? `${fp(k, x.price)}<small class="${cls(p(k))}">${pct(p(k))}</small>` : '<i class="no"></i><i class="no"></i>'}</span></button><button class="star" data-act="star" data-v="${k}" aria-pressed="${mine}" aria-label="${esc(y.name)} ${mine ? '관심에서 빼기' : '관심에 넣기'}" title="${mine ? '관심에서 빼기' : '관심에 넣기'}">${mine ? '★' : '☆'}</button></li>`;
    };
    M.feed.peek(L.slice(0, W.q ? 8 : Math.ceil(s.h / 2.9) + 1));
    return `<h2>${tabs('watchTab', ['관심', '보유', '최근'], W.q ? '' : W.tab, '목록 고르기')}<span class="meta"></span></h2>`
      + `<label class="find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/></svg><input data-f="find" value="${esc(W.q)}" placeholder="종목 이름이나 코드" aria-label="종목 검색" autocomplete="off"></label>`
      + `<ul class="wl list">${L.map(row).join('') || `<li class="none">${noWatch()}</li>`}</ul>`;
  },
  book(s) {
    const g0 = M.feed.book(S.sym, venueNow()), sg = g0.state === 'ok' ? g0.data.strength : null; return T('book', { meta: (venueNow() === 'KRX' ? '' : venueNow() + ' ') + (sg == null ? '' : `체결강도 <b class="${sg >= 100 ? 'up' : 'dn'}">${sg.toFixed(0)}%</b>`) }) + got(g0, b => {
      const n = lim(Math.floor((s.h - 5) / 2.3), 2, 10), rows = [...b.asks.slice(0, n).map(r => ({ ...r, ask: true })).reverse(), ...b.bids.slice(0, n)], m = Math.max(...rows.map(r => r.qty)), x = M.feed.quote(S.sym, venueNow()), sum = L => L.reduce((a, r) => a + r.qty, 0), at = sum(b.asks), bt = sum(b.bids), part = at + bt ? Math.round(at / (at + bt) * 100) : 50, edge = v => v === x.top ? '상한' : v === x.floor ? '하한' : '';
      const mine = new Map(); for (const o of S.linked ? A.now.orders : []) if (o.code === S.sym && o.state === '대기') mine.set(o.price, (mine.get(o.price) || 0) + o.left);
      return `<div class="ob rows${(s.h - 5) / rows.length < 1.36 ? ' tight' : ''}" style="--n:${rows.length}">${rows.map(r => { const z = `<u style="width:${(r.qty / m * 100).toFixed(0)}%"></u><s>${won(r.qty)}</s>`, o = mine.get(r.price); return `<button data-act="px" data-v="${r.price}" data-agent="off-limits" class="${r.price === x.price ? 'now' : ''}" aria-label="${fp(S.sym, r.price)}, ${r.ask ? '매도' : '매수'} 잔량 ${won(r.qty)}주"><span class="q">${r.ask ? z : ''}</span><span class="p ${cls(r.price - x.prev)}">${edge(r.price) ? `<em>${edge(r.price)}</em>` : ''}${fp(S.sym, r.price)}${o ? `<i title="내 대기 주문 ${o}주">${o}</i>` : ''}</span><span class="q">${r.ask ? '' : z}</span></button>` }).join('')}</div><div class="tot" title="팔려는 수량과 사려는 수량의 합계"><span class="dn">${won(at)} <b>${part}%</b></span><span class="up"><b>${100 - part}%</b> ${won(bt)}</span><i style="--p:${part}%"></i></div>`;
    });
  },
  trades(s) { const n = lim(Math.floor((s.h - 3.7) / 1.55), 1, 60); return T('trades', { meta: venueNow() === 'KRX' ? '' : venueNow() }) + got(M.feed.prints(S.sym, venueNow()), L => `<div class="list">${table([...(s.w > 14 ? ['시간'] : []), '가격', '수량'], L.slice(0, n).map(x => [...(s.w > 14 ? [[x.time]] : []), [fp(S.sym, x.price)], [won(x.qty)]]))}</div>`) },
  /* 크게 움직인 날. 날과 크기는 백엔드의 일봉으로 계산하고, 이유는 뉴스와 공시가 백엔드에 생긴 뒤에 붙임 */
  why(s) {
    if (!S.rg?.[0]) return T('why', { big: 1 }) + (['fail', 'none'].includes(M.feed.bars(S.sym, 'day', 'KRX').state) ? '<p class="none">일봉을 받지 못해서 움직인 날을 찾을 수 없어요.</p>' : WAIT);
    const m = moveNow(), [a, b] = S.rg, z = stat(a, b), whole = m && m.from === dayOf(a) && m.to === dayOf(b), L = movesOf().slice().sort((x, y) => y.from - x.from), D = daysOf(), tm = D.length && dayOf(b) >= D[D.length - 1].time ? times() : null;
    return T('why', { big: 1, meta: s.w > 24 ? span(a, b) : '' })
      + `<p class="big"><span class="${cls(z.pct)}">${pct(z.pct, 1)}</span><small>${s.w > 24 ? `거래일 ${z.days}일` : span(a, b)}</small></p>`
      + `<p class="det" data-x="1">거래량은 평소의 ${z.vol.toFixed(1)}배였어요.${tm == null || tm < .05 ? '' : ` 오늘 움직임은 평소의 ${tm.toFixed(1)}배예요.`}</p><p class="det sub" data-x="2">브리핑에서 같은 날 발표된 뉴스와 공시를 확인할 수 있어요.</p>`
      + (L.length ? `<ul class="evs">${L.map((x, i) => `<li ${S.ev === x.id ? '' : `data-x="${3 + i}"`}><button data-act="ev" data-v="${x.id}" aria-pressed="${!!(S.ev === x.id && whole)}"><span class="sub">${days2(x)}</span><span class="${cls(x.pct)}">${pct(x.pct, 1)}</span><span class="t"></span></button></li>`).join('')}</ul>` : '')
      + (s.h >= 27 ? past() : '');
  },
  /* 투자자별 순매수 수량. 백엔드가 최근 1, 5, 20거래일의 합계를 줌 */
  flow(s) {
    const v = S.venue === 'NXT' && hasVenues(S.sym) ? 'NXT' : 'KRX'; if (!TERMS[S.flow]) S.flow = '5일';
    const result = M.feed.flows(S.sym, v);
    const head = T('flow', { big: 1, bare: s.w < 18, tabs: tabs('flow', Object.keys(TERMS), S.flow, '기간') });
    const stamp = result.state === 'ok'
      ? sourceLine({ venue: result.data.venue ?? v, day: result.data.asOf, fetchedAt: result.data.fetchedAt })
      : `<p class="det sub">한국투자증권 · ${v} · ${result.state === 'load' ? '조회 중' : '기준일 미수신'}</p>`;
    return head + stamp + got(result, d => {
      const x = d[TERMS[S.flow]];
      const L = WHO.map(([n, k]) => [n, x?.[k]]).filter(r => r[1] != null);
      if (!L.length) return '<p class="none">이 기간의 자료가 없어요.</p>';
      const m = Math.max(...L.map(r => Math.abs(r[1])), 1), t = [...L].sort((a, b) => b[1] - a[1])[0], n = r => `${mark(r)}${shares(Math.abs(r))}주`;
      return `<p class="big">${t[1] > 0 ? t[0] : t[1] === 0 ? '순매수 없음' : '모두 팔았어요'}<small>${t[1] > 0 ? '가장 많이 샀어요' : ''}</small></p><div class="bars" data-x="1">${L.map(r => bar2(r[0], n(r[1]), r[1] / m * 100, cls(r[1]))).join('')}</div>`
        + (s.h >= 15 ? table(['순매수', ...Object.keys(TERMS)], WHO.map(([w, k]) => [[w], ...Object.values(TERMS).map(z => { const r = d[z]?.[k]; return r == null ? ['–', 'sub'] : [n(r), cls(r)] })]), { from: 3 }) : '')
        + `<p class="hint" data-x="50">최근 ${S.flow.replace('일', '')}거래일의 순매수 수량이에요.</p>`;
    });
  },
  /* 같은 업종 종목의 오늘 등락률. 후보는 종목 목록의 섹터로 고르고, 같은 업종인지는 백엔드가 확인함 */
  cmp(s) {
    const y = sym(S.sym), H = T('cmp', { big: 1 }); if (y.sector === 'ETF') return H + '<p class="none">ETF는 업종이 없어요.</p>';
    return H + got(M.feed.peers(S.sym, sameSector(S.sym, 4)), d => {
      const R = [[S.sym, p(S.sym)], ...d.members.filter(x => x.symbol !== S.sym && x.changePercent != null).map(x => [x.symbol, x.changePercent])].sort((a, b) => b[1] - a[1]), m = Math.max(...R.map(x => Math.abs(x[1])), .1), at = R.findIndex(x => x[0] === S.sym) + 1;
      return R.length < 2 ? '<p class="none">견줄 종목을 찾지 못했어요.</p>' : `<p class="big">${at}번째<small>${esc(d.industryName ?? y.sector)} ${R.length}종목 중</small></p><ul class="mates" data-x="1">${R.map(([c, v]) => `<li><button data-act="sym" data-v="${c}" ${c === S.sym ? 'aria-current="true"' : ''}>${bar2(esc(sym(c).name), pct(v), v / m * 100, cls(v))}</button></li>`).join('')}</ul>`;
    });
  },
  /* 백엔드 현재가 API가 주는 값. 재무는 아직 없음 */
  info(s) {
    const y = sym(S.sym), x = q(), vi = M.feed.vi(S.sym);
    const H = T('info', { big: 1, meta: s.w > 22 ? esc(`${S.sym} ${y.board}`) : '' })
      + (x.price ? sourceLine({ venue: x.venue, day: x.tradingDay, fetchedAt: x.at, tick: x.tickTime })
        : '<p class="det sub">JAY 종목 목록 · 시세 미수신</p>');
    if (!x.price) return H + `<dl class="cards">${cell('종목명', esc(y.name))}${cell('종목코드', esc(S.sym))}${cell('시장', esc(y.board || '–'))}${cell('업종', esc(y.sector && y.sector !== '기타' ? y.sector : '–'))}</dl><p class="det sub">시세를 아직 받지 못했어요.</p>`;
    const at = x.low52 > 0 && x.high52 > x.low52 ? lim((x.price - x.low52) / (x.high52 - x.low52) * 100, 0, 100) : null;
    const flags = [y.blocked && '거래정지', x.managed && '관리종목', y.warn && y.warn !== '관리종목' && y.warn, vi.state === 'ok' && vi.data.active && 'VI 발동'].filter(Boolean);
    return H + (flags.length ? `<p class="warn">${flags.join(', ')}</p>` : '')
      + `<dl class="cards">${cell('업종', esc(x.industry || (y.sector !== '기타' && y.sector) || '–'))}${cell('시가총액', x.cap ? big(x.cap) + '원' : '–')}${cell('거래량', shares(x.volume) + '주')}${x.top && x.floor ? cell('상한가', fp(S.sym, x.top)) + cell('하한가', fp(S.sym, x.floor)) : ''}</dl>`
      + (at == null ? '' : `<div data-x="2"><h3>52주</h3><div class="yr"><span>${fp(S.sym, x.low52)}<small class="sub">${dot(x.low52At)}</small></span><i style="--p:${at.toFixed(1)}%"></i><span>${fp(S.sym, x.high52)}<small class="sub">${dot(x.high52At)}</small></span></div><p class="det">최고가보다 <b class="dn">${pct((x.price / x.high52 - 1) * 100, 1)}</b>, 최저가보다 <b class="up">${pct((x.price / x.low52 - 1) * 100, 1)}</b></p></div>`);
  },
  order: orderView,
};
