// 팀 백엔드(Spring 8080)에 연결됐는지와 내 계좌를 가장 먼저 물어봄. 화면의 자료는 모두 백엔드에서만 옴.
// 백엔드가 꺼져 있으면 까닭을 보여 주고, 다른 자료로 바꾸지 않음
import * as team from './team.js';
export const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname); // 음성은 이 컴퓨터에서만 켤 수 있음 (OpenAI 요금)
const up = await fetch('/api/health', { signal: AbortSignal.timeout(8000) }).then(r => r.json()).then(v => v.data?.status === 'ok', () => false);
/* 계좌. ready: 잔고를 볼 수 있음, order: 주문할 수 있음, step: 다음에 할 일(login, signup, link), why: 안 되는 까닭 */
export const BANK = up ? await team.status() : { ready: false, order: false, step: 'off', why: '백엔드가 꺼져 있어요.' };
