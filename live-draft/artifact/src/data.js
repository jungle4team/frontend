export const DAY = 24 * 60 * 60 * 1000;

// 실제 시세 연결 전까지 쓰는 가상 일봉
export function makeBars(count = 300, seed = 7) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
  const bars = [];
  let price = 50000;
  for (let i = 0; i < count; i++) {
    const change = (rnd() - 0.48) * 1400 + Math.sin(i / 14) * 450;
    const close = Math.max(5000, price + change);
    bars.push({
      time: Date.UTC(2026, 0, 1) + i * DAY,
      open: price,
      high: Math.max(price, close) + rnd() * 600,
      low: Math.min(price, close) - rnd() * 600,
      close,
      volume: Math.round((0.5 + rnd()) * 1e5 * (1 + Math.abs(change) / 900)),
    });
    price = close;
  }
  return bars;
}

// intervalMs마다 마지막 봉을 갱신하고, ticksPerBar번마다 새 봉을 시작하는 가상 시세
// volume은 갱신 한 번에 늘어나는 평균 거래량
// anchor: 호가 단위 모드에서 이 가격 쪽으로 천천히 되돌아옴
// tick(호가 단위)를 주면 시세가 호가 단위로만 움직임 (1틱 안팎). 주지 않으면 예전처럼 소수점 단위로 움직임
export function startMockFeed(last, onBar, intervalMs = 100, ticksPerBar = 30, tick = 0, volume = 2000, anchor = last.close) {
  let bar = last;
  let ticks = 0;
  const id = setInterval(() => {
    if (++ticks % ticksPerBar === 0) bar = { time: bar.time + DAY, open: bar.close, high: bar.close, low: bar.close, close: bar.close, volume: 0 };
    // 호가 단위 모드: 20번 중 1번꼴로 한 틱씩 오르내리고, 시작 가격에서 멀어질수록 되돌아오는 쪽 확률이 커짐 (시작가 ±1% 안팎)
    const r = Math.random();
    const pull = tick > 0 ? Math.max(-0.04, Math.min(0.04, ((anchor - bar.close) / tick) * 0.01)) : 0;
    const move = tick > 0 ? (r < 0.05 - pull ? -tick : r > 0.95 - pull ? tick : 0) : (Math.random() - 0.5) * 150;
    const close = Math.max(tick > 0 ? tick : 1000, bar.close + move);
    bar = { ...bar, close, high: Math.max(bar.high, close), low: Math.min(bar.low, close), volume: bar.volume + Math.round(Math.random() * 2 * volume) };
    onBar(bar);
  }, intervalMs);
  return () => clearInterval(id);
}