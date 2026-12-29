// 거래소 규칙: 호가 단위
import { tickSize } from '../format.js';
import { sym } from './symbols.js';

// 한 호가의 크기. ETF는 주식과 달리 2,000원 미만은 1원, 그 위는 모두 5원
export const tickOf = (code, p) => (sym(code).sector === 'ETF' ? (p < 2000 ? 1 : 5) : tickSize(p));
export const snap = (code, p) => { const t = tickOf(code, p); return Math.round(p / t) * t; };
