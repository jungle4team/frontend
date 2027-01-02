// 두 종목 나란히 보기. 상세 창 위에 덮어 그림. 어느 종목의 주문인지 헷갈리지 않게 주문 칸은 두지 않음
import { sym, tickOf } from '../src/market/index.js';
import { VENUES, hasVenues, frameOf } from '../src/market/venue.js';
import { ChartEngine } from '../src/chart/ChartEngine.js';
import { isIntraday } from '../src/chart/frames.js';
import { S, M, $, cv, go, won, pct, cls, signed, fp } from './core.js';
import { symOptions } from './multi.js';

const page = document.createElement('div'); page.className = 'pair-page'; page.hidden = true;
page.innerHTML = [0, 1].map(i => `<section class="pn pair-col" data-i="${i}" aria-label="${i ? '오른쪽' : '왼쪽'} 종목"><div class="pair-bar"></div><div class="pair-px px"></div><div class="pair-chart"></div><div class="pair-book ob"></div></section>`).join('');
$('#stage').append(page);
const panes = [...page.children].map(el => ({ el, bar: $('.pair-bar', el), px: $('.pair-px', el), box: $('.pair-chart', el), book: $('.pair-book', el), E: null, key: '' }));

const codeOf = i => i ? S.pair.sym : S.sym;
const venueOf = i => hasVenues(codeOf(i)) ? (i ? S.pair.venue : S.venue) : 'KRX';
export const pairOn = () => S.tab === 'stock' && !!S.pair && hasVenues(S.sym);

const html = (el, h) => { if (el.innerHTML !== h) el.innerHTML = h };
function bar(i) {
  const code = codeOf(i), venue = venueOf(i);
  html(panes[i].bar, `<select aria-label="${i ? '오른쪽' : '왼쪽'} 종목">${symOptions(code).filter(s => hasVenues(s.code)).map(s => `<option value="${s.code}" ${s.code === code ? 'selected' : ''}>${s.name}</option>`).join('')}</select>`
    + `<span class="seg" role="group" aria-label="${sym(code).name} 시장" style="--n:3;--i:${VENUES.indexOf(venue)}"><i></i>${VENUES.map(v => `<button data-pv="${v}" aria-pressed="${v === venue}">${v}</button>`).join('')}</span>`
    + '<button class="pair-back" data-act="unpair">하나로 보기</button>'); // 넓으면 오른쪽 것만, 좁으면 위에 있는 왼쪽 것만 보임
  const select = $('select', panes[i].bar); if (select.value !== code) select.value = code;
}
function numbers(i) {
  const P = panes[i], code = codeOf(i), venue = venueOf(i), x = M.feed.quote(code, venue), d = x.price - x.prev, g = M.feed.book(code, venue), b = g.data ?? { asks: [], bids: [] }, word = M.feed.status().word;
  html(P.px, `<b>${fp(code, x.price)}<small>원</small></b><span class="${cls(d)}">${signed(d)} (${pct(x.prev ? (x.price / x.prev - 1) * 100 : 0)})</span><span class="sub">거래량 ${won(x.volume)}</span><span class="sub">체결강도 ${b.strength?.toFixed(0) ?? '–'}%</span><span class="sub">시세 ${word}</span>`);
  const max = Math.max(1, ...[...b.asks, ...b.bids].map(r => r.qty)), sum = L => L.reduce((a, r) => a + r.qty, 0), at = sum(b.asks), bt = sum(b.bids), part = at + bt ? Math.round(bt / (at + bt) * 100) : 50;
  const w = r => `style="--w:${(r.qty / max * 100).toFixed(0)}%"`;
  html(P.book, `<table aria-label="${sym(code).name} 호가"><tr><th>매수 잔량</th><th>매수</th><th>매도</th><th>매도 잔량</th></tr>${b.bids.map((bid, k) => { const ask = b.asks[k]; return `<tr><td class="bq" ${w(bid)}>${won(bid.qty)}</td><td class="${cls(bid.price - x.prev)}">${fp(code, bid.price)}</td><td class="${cls(ask.price - x.prev)}">${fp(code, ask.price)}</td><td class="aq" ${w(ask)}>${won(ask.qty)}</td></tr>` }).join('')}</table><p class="pair-sum" style="--p:${part}%"><span class="up">매수 ${won(bt)} <b>${part}%</b></span><span class="dn"><b>${100 - part}%</b> ${won(at)} 매도</span></p>`);
}
/* 분봉은 보고 있는 종목 하나만 와서, 둘을 나란히 볼 때는 일봉부터 씀 */
const frame = () => isIntraday(S.look.frame) ? 'day' : S.look.frame;
function chart(i) {
  const P = panes[i], code = codeOf(i), venue = venueOf(i), tf = frame(), key = code + '|' + venue + '|' + tf + JSON.stringify([S.look.type, S.look.ma]) + S.dark;
  if (P.key === key) return;
  const g = M.feed.bars(code, tf, venue); if (g.state !== 'ok') return; // 아직 받는 중이면 다음에
  P.E ??= new ChartEngine(P.box);
  P.E.price = v => v ? fp(code, v) : '0'; P.E.tick = v => tickOf(code, v);
  P.E.setData([...g.data], frameOf(tf, venue)); P.E.setType(S.look.type); P.E.setMas(S.look.ma.slice(0, 3).map((n, k) => ({ n, color: ['#c99a2e', '#4a4f57', '#8b5cf6'][k] }))); P.E.setIndicators(['vol']); P.E.repaint();
  P.key = key;
}
/* 상태에 맞춰 열고 닫음. 탭이나 종목이 바뀌어도 여기서 맞춰짐 */
export function syncPair() {
  if (S.tab !== 'stock') S.pair = null;
  const on = pairOn(); page.hidden = !on; cv.classList.toggle('pairing', on);
  if (!on) { panes.forEach(p => p.key = ''); return }
  $('#dock').style.visibility = 'hidden';
  [0, 1].forEach(i => { bar(i); numbers(i); chart(i) });
}
/* 시세가 움직인 종목의 끝 봉과 숫자만 바꿈 */
export function pairTick(changed) {
  if (!pairOn()) return;
  [0, 1].forEach(i => {
    const code = codeOf(i); if (!changed.has(code)) return; const venue = venueOf(i), last = M.feed.last(code, frame(), venue); chart(i);
    if (last) panes[i].E?.update(last);
    numbers(i);
  });
}
page.addEventListener('change', e => {
  const col = e.target.closest('.pair-col'); if (!col || e.target.tagName !== 'SELECT') return; const code = e.target.value;
  if (+col.dataset.i) { S.pair = { ...S.pair, sym: code }; go.follow(); syncPair() } else go.sym(code);
});
page.addEventListener('click', e => {
  const b = e.target.closest('button[data-pv]'); if (!b) return; const i = +b.closest('.pair-col').dataset.i, v = b.dataset.pv;
  if (i) { S.pair = { ...S.pair, venue: v }; syncPair() } else go.venue(v);
});
go.syncPair = syncPair;
