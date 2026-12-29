// 실제 시세와 실제 계좌를 쓸 수 있는지 가장 먼저 물어봄. 이 컴퓨터(localhost)에서 .env에 한국투자증권 열쇠가 있을 때만 됨.
// 공유 페이지에서는 묻지도 않고 언제나 예시. 열쇠와 계좌번호는 개발 서버(server/kis.mjs, account.mjs)에만 있고 화면에는 오지 않음
import * as team from './team.js';
export const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const ask = u => fetch(u, { signal: AbortSignal.timeout(8000) }).then(r => r.json()), FEED = 'draft4-source'; // 옛 시안이 쓰던 'draft4-feed'는 그때 고른 값이 남아 있어서 쓰지 않음
const want = new URLSearchParams(location.search).get('feed') ?? (() => { try { return JSON.parse(localStorage.getItem(FEED)) } catch { return null } })() ?? 'team';
// 'team'은 팀 백엔드(기본), 'real'은 내 키로 직접, 'sample'은 예시. 백엔드가 꺼져 있어도 다른 길로 몰래 바꾸지 않고, 까닭과 고를 수 있는 것을 보여 줌 (main.js)
const up = LOCAL && want === 'team' && await ask('/api/health').then(v => v.data?.status === 'ok', () => false);
export const LINK = !LOCAL ? { ready: false } : want === 'team' ? { ready: true } : want === 'sample' ? { ready: false, chosen: true } : await ask('/local/market/status').catch(() => ({ ready: false, why: '시세 서버가 꺼져 있어요.' }));
export const REAL = !!LINK.ready, TEAM = REAL && want === 'team';
/* 백엔드에 아직 없는 자료(순위, 지수, 뉴스, 재무, 수급, 지난 분봉)를 내 키로 받은 실제 자료로 채울지. '시연' 칸에서 켬. 처음에는 꺼져 있고, 켜도 시세·계좌·주문은 백엔드만 씀 */
const FILLKEY = 'draft4-fill', filled = () => { try { return localStorage.getItem(FILLKEY) === 'on' } catch { return false } };
export const FILL = TEAM && up && filled() && !!(await ask('/local/market/status?gentle=1').catch(() => null))?.ready;
export function useFill(on) { try { localStorage.setItem(FILLKEY, on ? 'on' : 'off') } catch { /* 저장하지 못하면 그대로 */ } location.reload() }
/* 계좌. ready: 잔고를 볼 수 있음, order: 주문할 수 있음, account: 가린 계좌번호, max·dayMax: .env에 적은 한도, why: 안 되는 까닭 */
export const BANK = TEAM ? up ? await team.status() : { team: true, ready: false, order: false, step: 'off', why: '팀 백엔드(8080)가 꺼져 있어요.' } : REAL ? await ask('/local/account/status').catch(() => ({ ready: false, order: false, why: '계좌 서버에 연결하지 못했어요.' })) : { ready: false, order: false };
/* 실제와 예시를 바꾸고 새로 엶 */
export function useFeed(v) { try { localStorage.setItem(FEED, JSON.stringify(v)) } catch { /* 저장하지 못하면 주소로 */ } const u = new URL(location.href); u.searchParams.delete('feed'); location.href === u.href ? location.reload() : location.replace(u) }
