// 백엔드 시세를 화면이 쓰는 모양으로 바꾼 것. 만드는 곳은 feed.js
// export type Got<T> = { state: 'ok'; data: T } | { state: 'load' } | { state: 'none' | 'fail'; why: string }; // none은 자료가 없음, fail은 받지 못함
// export interface Sym { id: number | null; code: string; name: string; board: string; sector: string; alias: string[]; lost?: boolean; warn?: string; blocked?: string; noBuy?: string; vi?: boolean; }
// export interface Quote { price: number; prev: number; open: number; high: number; low: number; volume: number; cap?: number; industry?: string; top?: number; floor?: number; high52: number; low52: number; high52At?: string; low52At?: string; } // price가 0이면 아직 받지 못한 것
// export interface Bar { time: number; open: number; high: number; low: number; close: number; volume: number; } // time은 한국 시각을 UTC 칸에 적은 값
// export interface Book { asks: { price: number; qty: number }[]; bids: { price: number; qty: number }[]; strength: number | null; } // 맨 앞이 가장 유리한 값
export const pctOf = (q) => (q.prev ? (q.price / q.prev - 1) * 100 : 0);
