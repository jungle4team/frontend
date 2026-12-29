// 로그인한 사람(시안의 흉내). 이 브라우저에만 저장함. 로그인(onboard.js), 마이페이지(mypage.js), 화면(core.js)이 같이 씀
import { REAL, TEAM, BANK } from './real.js';
const KEY = 'draft4-user';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { return {} } };
export let user = read();
const subs = new Set();
export const onUser = fn => subs.add(fn);
export function setUser(next) {
  user = next;
  try { localStorage.setItem(KEY, JSON.stringify(user)) } catch { /* 저장하지 못해도 화면에서는 계속 쓸 수 있음 */ }
  for (const fn of subs) fn();
}
/* KIS API를 연결했는지. 연결 전에는 지난 거래일 자료만 보여 주고 계좌·주문·내 탭은 잠금. 실제 시세를 쓸 때는 로그인만 하면 연결된 것으로 봄.
   팀 백엔드는 백엔드에 로그인하고 계좌까지 연결해야 함 */
export const linked = () => TEAM ? BANK.ready : REAL ? !!user.signedIn : !!user.kis;
export const linkKis = on => setUser({ ...user, kis: on ? { account: '00000000-01', at: new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }) } : null });
/* Google에 연결하지 않으므로 로그인한 계정은 예시 주소 */
export const GOOGLE = 'investor@example.com';
