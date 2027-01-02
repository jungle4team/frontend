// KRX, NXT, 통합. 값은 백엔드가 거래소마다 따로 준 것을 그대로 씀
import { sym } from './symbols.js';
import { longOf } from '../chart/frames.js';

export const VENUES = ['KRX', 'NXT', '통합'];
/* 차트에 넣는 봉 주기. NXT와 통합의 분봉은 8시부터 20시까지라 칸을 길게 나눔 */
export const frameOf = (f, venue) => venue === 'KRX' ? f : longOf(f);
/* NXT에서 사고팔 수 없는 ETF는 KRX만 */
export const hasVenues = code => sym(code).sector !== 'ETF';
