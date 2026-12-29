import { DAY } from './data.js';
import { hash01, tickSize } from './format.js';
import { barsFor } from './stocks.js';
import { OPEN, SESSION, aggregate, isIntraday, merge, perDay, slotOf, timeOf } from './chart/frames.js';

// 봉 주기별 차트 데이터 (가상). 일봉 하나를 기준으로 분봉은 쪼개고 주·월·년봉은 모아서 만들므로,
// 어느 주기로 봐도 시가·고가·저가·종가·거래량이 서로 맞음

const YEARS = 20;
const lcg = (seed) => {
  let s = 1 + Math.floor(seed * 2147483000);
  return () => ((s = (s * 16807) % 2147483647), s / 2147483647);
};
const memo = (make) => {
  const kept = new Map();
  return (s, f) => {
    const k = `${s.code}|${f}`;
    if (!kept.has(k)) kept.set(k, make(s, f));
    return kept.get(k);
  };
};

// 최근 300일(barsFor) 앞에 붙이는 옛날 일봉
const daily = memo((s) => {
  const recent = barsFor(s);
  const start = Math.round((recent[0].time - Date.UTC(new Date(recent[0].time).getUTCFullYear() - YEARS + 1, 0, 1)) / DAY);
  const rnd = lcg(hash01(`${s.code}old`));
  const old = [];
  let next = recent[0].open; // 뒤(최근)에서 앞(과거)으로 거슬러 올라감
  for (let i = 1; i <= start; i++) {
    const snap = (v) => Math.max(1, Math.round(v / tickSize(v)) * tickSize(v));
    const close = next;
    const open = snap(Math.max(100, close / (1 + (rnd() + rnd() - 0.985) * 0.028 + Math.sin(i / 160) * 0.0012)));
    old.push({
      time: recent[0].time - i * DAY,
      open, close,
      high: snap(Math.max(open, close) * (1 + rnd() * 0.009)),
      low: snap(Math.min(open, close) * (1 - rnd() * 0.009)),
      volume: Math.round((0.5 + rnd()) * 1.05e5 * s.volScale * (1 + (Math.abs(close - open) / close) * 40)),
    });
    next = open;
  }
  return [...old.reverse(), ...recent];
});

export const dayBars = (s) => daily(s, 'day'); // 20년치 일봉. 끝은 오늘의 시작 값

// 하루치 일봉을 1분봉 n개로 쪼갬. 모으면 원래 일봉과 정확히 같아짐
export function splitDay(day, n, tick, seed) {
  const rnd = lcg(seed);
  const iH = Math.floor(rnd() * n);
  const iL = Math.floor(rnd() * n);
  const marks = [[-1, day.open]];
  for (const m of ([[iH, day.high], [iL, day.low]]).sort((a, b) => a[0] - b[0])) if (m[0] < n - 1 && m[0] > marks[marks.length - 1][0]) marks.push(m);
  marks.push([n - 1, day.close]);
  // 고가·저가를 넘으면 넘은 만큼 되튀김. 그냥 자르면 고가나 저가에 오래 붙어 평평해 보임
  const fit = (v) => {
    const back = v > day.high ? 2 * day.high - v : v < day.low ? 2 * day.low - v : v;
    return Math.min(day.high, Math.max(day.low, Math.round(back / tick) * tick));
  };

  const path = [];
  const jitter = (day.high - day.low) * 0.05;
  for (let k = 1; k < marks.length; k++) {
    const [i0, p0] = marks[k - 1];
    const [i1, p1] = marks[k];
    const len = i1 - i0;
    const walk = [0];
    for (let j = 1; j <= len; j++) walk.push(walk[j - 1] + (rnd() - 0.5) * 2 * jitter);
    for (let j = 1; j <= len; j++) {
      const hop = rnd(); // 매수·매도 호가를 오가며 한 틱씩 튀는 움직임
      path.push(j === len ? p1 : fit(p0 + ((p1 - p0) * j) / len + walk[j] - (walk[len] * j) / len + (hop < 0.25 ? -tick : hop > 0.75 ? tick : 0)));
    }
  }

  const weight = path.map((_, i) => (1 + 1.6 * ((i / SESSION) * 2 - 1) ** 2) * (0.4 + rnd() * 1.2)); // 장 초반과 막판에 거래가 많음
  const all = weight.reduce((a, b) => a + b, 0);
  let left = day.volume;
  return path.map((close, i) => {
    const open = i ? path[i - 1] : day.open;
    const volume = i === n - 1 ? left : Math.floor((day.volume * weight[i]) / all);
    left -= volume;
    return {
      time: day.time + (OPEN + i) * 60_000,
      open, close,
      high: i === iH ? day.high : Math.min(day.high, Math.max(open, close) + (rnd() < 0.3 ? tick : 0)),
      low: i === iL ? day.low : Math.max(day.low, Math.min(open, close) - (rnd() < 0.3 ? tick : 0)),
      volume,
    };
  });
}

// 지금이 정규장이면 장 시작부터 몇 분째인지, 아니면 null (한국 시간)
export function sessionMinute(now = Date.now()) {
  const d = new Date(now + 9 * 3_600_000);
  const m = d.getUTCHours() * 60 + d.getUTCMinutes() - OPEN;
  return m >= 0 && m < SESSION ? m : null;
}

const minutesOf = (s, day, n = SESSION) => splitDay(day, n, tickSize(s.price), hash01(`${s.code}m${day.time}`));

// 오늘: 일봉 하나와 그날의 1분봉들. 실시간 갱신은 둘을 같이 바꿈
// export interface Today { bar: Bar; minutes: Bar[]; }

// 장중이면 지금 시각까지, 장이 끝났으면 15:30까지
export function todayOf(s, now) {
  const days = barsFor(s);
  const bar = days[days.length - 1];
  return { bar, minutes: minutesOf(s, bar, (sessionMinute(now) ?? SESSION - 1) + 1) };
}

// 오늘 일봉이 bar로 바뀌었을 때 1분봉도 맞춤. 장중에 분이 넘어가면 새 봉을 시작
export function tickToday(prev, bar, now) {
  const minutes = prev.minutes.slice();
  let last = minutes[minutes.length - 1];
  const m = sessionMinute(now);
  const t = m === null ? 0 : bar.time + (OPEN + m) * 60_000;
  while (t > last.time) minutes.push((last = { time: last.time + 60_000, open: last.close, high: last.close, low: last.close, close: last.close, volume: 0 }));
  minutes[minutes.length - 1] = {
    ...last,
    close: bar.close,
    high: Math.max(last.high, bar.close),
    low: Math.min(last.low, bar.close),
    volume: last.volume + bar.volume - prev.bar.volume,
  };
  return { bar, minutes };
}

// 오늘을 뺀 나머지. head는 이번 주·달·해처럼 오늘과 같은 봉에 들어가는 앞부분
const closed = memo((s, f) => {
  const days = daily(s, 'day').slice(0, -1);
  const today = barsFor(s)[barsFor(s).length - 1].time;
  if (isIntraday(f)) {
    const n = Math.min(barsFor(s).length - 1, Math.ceil(3000 / perDay(f))); // 봉이 3천 개쯤 되게
    return { bars: aggregate(days.slice(-n).flatMap((d) => minutesOf(s, d)), f), head: null };
  }
  const bars = f === 'day' ? days : aggregate(days, f);
  const same = slotOf(f, bars[bars.length - 1].time) === slotOf(f, today);
  return same ? { bars: bars.slice(0, -1), head: bars[bars.length - 1] } : { bars, head: null };
});

// end 날까지만 있는 과거 차트. 분·시간봉은 그 앞의 며칠치
const kept = new Map();
export function pastBars(s, f, end) {
  const k = `${s.code}|${f}|${end}`;
  let out = kept.get(k);
  if (!out) {
    const days = daily(s, 'day').filter((b) => b.time <= end);
    const n = Math.min(barsFor(s).length - 1, Math.ceil(3000 / perDay(f)));
    out = isIntraday(f) ? aggregate(days.slice(-n).flatMap((d) => minutesOf(s, d)), f) : aggregate(days, f);
    kept.set(k, out);
  }
  return out;
}

// 맨 끝 봉 (실시간으로 바뀌는 봉)
export function lastBarOf(s, f, today) {
  if (isIntraday(f)) {
    const m = today.minutes;
    const slot = slotOf(f, m[m.length - 1].time);
    let i = m.length - 1;
    while (i > 0 && slotOf(f, m[i - 1].time) === slot) i--;
    return aggregate(m.slice(i), f)[0];
  }
  const { head } = closed(s, f);
  return head ? merge(head, today.bar) : { ...today.bar, time: timeOf(f, slotOf(f, today.bar.time)) };
}

export function chartBars(s, f, today) {
  return [...closed(s, f).bars, ...(isIntraday(f) ? aggregate(today.minutes, f) : [lastBarOf(s, f, today)])];
}
