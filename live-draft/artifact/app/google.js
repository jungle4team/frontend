// Google 로그인. 클라이언트 ID를 넣고 localhost에서 열면 진짜 Google로 로그인하고, 아니면 onboard.js의 흉내 창을 씀.
// 공유 페이지(claude.ai)는 바깥 스크립트를 막아서 흉내만 됨. 클라이언트 ID는 공개돼도 되는 값이고, 비밀 값(보안 비밀)은 넣지 않음
export const CLIENT_ID = '387587402513-fur0g6ra7i1er7tl6ifntoafcrhqv8vf.apps.googleusercontent.com';
export const real = () => !!CLIENT_ID && location.hostname === 'localhost';

let script = null;
export function load() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return script ??= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client';
    s.onload = () => ok(); s.onerror = () => { script = null; s.remove(); no(new Error('load')) };
    document.head.append(s);
  });
}

/* 계정 고르기 창을 띄우고 { sub, email }을 돌려줌. 사람이 누른 자리에서 불러야 창이 안 막힘. 받은 토큰은 저장하지 않음 */
export async function signIn() {
  await load();
  const token = await new Promise((ok, no) => {
    google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: 'openid email profile',
      callback: r => r.access_token ? ok(r.access_token) : no(new Error(r.error ?? 'denied')),
      error_callback: e => no(new Error(e.type)),
    }).requestAccessToken();
  });
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } });
  const me = res.ok ? await res.json() : null;
  if (!me?.sub) throw new Error('userinfo');
  return { sub: me.sub, email: me.email ?? '' };
}
