import type { Bar } from './types';

export type Series = (number | null)[];

// 모든 지표 함수는 out의 from번째부터 끝까지만 다시 채운다.
// from 앞의 값은 그대로 두므로, 시세 갱신으로 마지막 봉만 바뀌었으면 from = 마지막 인덱스로 부르면 된다.
// out을 넘기지 않으면 새 배열에 처음부터 계산한다.

const mean = (v: Series, n: number, i: number) => {
  let sum = 0;
  for (let j = i - n + 1; j <= i; j++) {
    const x = v[j];
    if (x == null) return null;
    sum += x;
  }
  return sum / n;
};

const highest = (b: Bar[], n: number, i: number) => {
  let m = -Infinity;
  for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.max(m, b[j].high);
  return m;
};

const lowest = (b: Bar[], n: number, i: number) => {
  let m = Infinity;
  for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.min(m, b[j].low);
  return m;
};

// 단순이동평균. 창 안에 null이 있으면 null
export function sma(v: Series, n: number, out: Series = [], from = 0): Series {
  out.length = v.length;
  for (let i = from; i < v.length; i++) out[i] = i < n - 1 ? null : mean(v, n, i);
  return out;
}

// 지수이동평균. 직전 결과(out[from - 1])를 이어받아 계산
export function ema(v: Series, n: number, out: Series = [], from = 0): Series {
  const k = 2 / (n + 1);
  let e = from > 0 ? out[from - 1] : null;
  out.length = v.length;
  for (let i = from; i < v.length; i++) {
    const x = v[i];
    out[i] = x == null ? null : (e = e == null ? x : x * k + e * (1 - k));
  }
  return out;
}

export interface Bands { mid: Series; up: Series; dn: Series; }

export function bollinger(close: number[], n = 20, mult = 2, out: Bands = { mid: [], up: [], dn: [] }, from = 0): Bands {
  sma(close, n, out.mid, from);
  out.up.length = out.dn.length = close.length;
  for (let i = from; i < close.length; i++) {
    const m = out.mid[i];
    if (m == null) {
      out.up[i] = out.dn[i] = null;
      continue;
    }
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += (close[j] - m) ** 2;
    out.up[i] = m + Math.sqrt(s / n) * mult;
    out.dn[i] = m - Math.sqrt(s / n) * mult;
  }
  return out;
}

export interface Macd { fast: Series; slow: Series; line: Series; signal: Series; hist: Series; }

export function macd(close: number[], fastN = 12, slowN = 26, sigN = 9, out: Macd = { fast: [], slow: [], line: [], signal: [], hist: [] }, from = 0): Macd {
  ema(close, fastN, out.fast, from);
  ema(close, slowN, out.slow, from);
  out.line.length = out.hist.length = close.length;
  for (let i = from; i < close.length; i++) out.line[i] = i < slowN - 1 ? null : out.fast[i]! - out.slow[i]!;
  ema(out.line, sigN, out.signal, from);
  for (let i = from; i < close.length; i++) out.hist[i] = out.line[i] == null || out.signal[i] == null ? null : out.line[i]! - out.signal[i]!;
  return out;
}

// 와일더 RSI. 평균 상승폭·하락폭을 봉마다 저장해 두고 이어받는다
export interface Rsi { value: Series; gain: number[]; loss: number[]; }

export function rsi(close: number[], n = 14, out: Rsi = { value: [], gain: [], loss: [] }, from = 0): Rsi {
  out.value.length = out.gain.length = out.loss.length = close.length;
  for (let i = from; i < close.length; i++) {
    if (i === 0) {
      out.value[0] = null;
      out.gain[0] = out.loss[0] = 0;
      continue;
    }
    const d = close[i] - close[i - 1];
    // n번째 봉까지는 단순 평균을 쌓고, 그 뒤로는 와일더 평활
    out.gain[i] = i <= n ? out.gain[i - 1] + Math.max(d, 0) / n : (out.gain[i - 1] * (n - 1) + Math.max(d, 0)) / n;
    out.loss[i] = i <= n ? out.loss[i - 1] + Math.max(-d, 0) / n : (out.loss[i - 1] * (n - 1) + Math.max(-d, 0)) / n;
    out.value[i] = i < n ? null : out.loss[i] === 0 ? 100 : 100 - 100 / (1 + out.gain[i] / out.loss[i]);
  }
  return out;
}

// 슬로우 스토캐스틱 (n, %K 평활, %D 평활)
export interface Stoch { raw: Series; k: Series; d: Series; }

export function stochastic(b: Bar[], n = 14, kSmooth = 3, dSmooth = 3, out: Stoch = { raw: [], k: [], d: [] }, from = 0): Stoch {
  out.raw.length = b.length;
  for (let i = from; i < b.length; i++) {
    if (i < n - 1) {
      out.raw[i] = null;
      continue;
    }
    const lo = lowest(b, n, i);
    out.raw[i] = ((b[i].close - lo) / (highest(b, n, i) - lo || 1)) * 100;
  }
  sma(out.raw, kSmooth, out.k, from);
  sma(out.k, dSmooth, out.d, from);
  return out;
}

export function obv(b: Bar[], out: Series = [], from = 0): Series {
  out.length = b.length;
  for (let i = from; i < b.length; i++) out[i] = i === 0 ? 0 : out[i - 1]! + Math.sign(b[i].close - b[i - 1].close) * b[i].volume;
  return out;
}

// 선행스팬은 shift만큼 미래로, 후행스팬은 과거로 그려서 배열 길이가 다름
export interface Ichimoku { tenkan: Series; kijun: Series; spanA: Series; spanB: Series; chikou: Series; }

export function ichimoku(
  b: Bar[], tenkanN = 9, kijunN = 26, spanBN = 52, shift = 26,
  out: Ichimoku = { tenkan: [], kijun: [], spanA: [], spanB: [], chikou: [] }, from = 0,
): Ichimoku {
  const mid = (n: number, i: number) => (i < n - 1 ? null : (highest(b, n, i) + lowest(b, n, i)) / 2);
  out.tenkan.length = out.kijun.length = out.chikou.length = b.length;
  out.spanA.length = out.spanB.length = b.length + shift;
  for (let i = 0; i < shift; i++) out.spanA[i] = out.spanB[i] = null;
  for (let i = Math.max(0, b.length - shift); i < b.length; i++) out.chikou[i] = null; // 아직 26일 뒤 종가가 없는 자리
  for (let i = from; i < b.length; i++) {
    out.tenkan[i] = mid(tenkanN, i);
    out.kijun[i] = mid(kijunN, i);
    out.spanA[i + shift] = out.tenkan[i] == null || out.kijun[i] == null ? null : (out.tenkan[i]! + out.kijun[i]!) / 2;
    out.spanB[i + shift] = mid(spanBN, i);
    if (i >= shift) out.chikou[i - shift] = b[i].close;
  }
  return out;
}

// 직전 하이킨아시 봉을 이어받아 계산
export function heikinAshi(b: Bar[], out: Bar[] = [], from = 0): Bar[] {
  out.length = b.length;
  for (let i = from; i < b.length; i++) {
    const x = b[i];
    const close = (x.open + x.high + x.low + x.close) / 4;
    const open = i ? (out[i - 1].open + out[i - 1].close) / 2 : (x.open + x.close) / 2;
    out[i] = { ...x, open, close, high: Math.max(x.high, open, close), low: Math.min(x.low, open, close) };
  }
  return out;
}

// 보이는 구간의 대표가격((고+저+종)/3) 기준으로 가격대별 거래량 합계
export function volumeProfile(b: Bar[], from: number, to: number, min: number, max: number, bins = 24): number[] {
  const out = new Array<number>(bins).fill(0);
  for (let i = from; i <= to; i++) {
    const x = b[i];
    out[Math.min(bins - 1, Math.max(0, Math.floor((((x.high + x.low + x.close) / 3 - min) / (max - min)) * bins)))] += x.volume;
  }
  return out;
}
