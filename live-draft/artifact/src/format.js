// export type Dir = 'up' | 'down' | 'flat';

export const dirOf = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
export const ARROW = { up: '▲', down: '▼', flat: '-' };

export const fmtNum = (v) => Math.round(v).toLocaleString('ko-KR');
export const fmtPct = (v, sign = true) => `${sign && v > 0 ? '+' : ''}${v.toFixed(2)}%`;
export const fmtSigned = (v) => (v === 0 ? '0' : `${v > 0 ? '+' : ''}${fmtNum(v)}`); // -0 방지

// 원 단위 금액을 조·억으로
export function fmtWon(v) {
  const a = Math.abs(v);
  if (a >= 1e12) return `${(v / 1e12).toFixed(1)}조원`;
  if (a >= 1e8) return `${fmtNum(v / 1e8)}억원`;
  return `${fmtNum(v)}원`;
}

export function fmtVol(v) {
  return Math.abs(v) >= 1e4 ? `${(v / 1e4).toFixed(1)}만주` : `${fmtNum(v)}주`;
}

export function fmtShares(v) {
  return v >= 1e8 ? `${(v / 1e8).toFixed(1)}억주` : `${fmtNum(v / 1e4)}만주`;
}

export const fmtDay =(t) => {
  const d = new Date(t);
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`;
};

// 한국거래소 호가 단위
export function tickSize(price) {
  if (price < 2000) return 1;
  if (price < 5000) return 5;
  if (price < 20000) return 10;
  if (price < 50000) return 50;
  if (price < 200000) return 100;
  if (price < 500000) return 500;
  return 1000;
}

// 한 호가 위·아래 가격 (가격대가 바뀌는 경계에서도 맞게)
export const tickUp = (p) => p + tickSize(p);
export const tickDown = (p) => p - tickSize(p - 1);

// 문자열 → 0~1 사이의 항상 같은 값
export function hash01(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}
