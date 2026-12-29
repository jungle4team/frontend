import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { marketData } from './server/kis.mjs';

// 시안 화면은 파일을 고칠 때마다 저절로 새로고침하지 않음. 보고 있던 화면이 갑자기 사라지지 않게.
// 바뀐 것은 새로고침(F5)을 눌러야 보임
const steadyDraft: Plugin = {
  name: 'steady-draft',
  transformIndexHtml: {
    order: 'post',
    handler: (html, ctx) => (ctx.path.includes('/design-draft/') ? html.replace(/\s*<script type="module" src="\/@vite\/client"><\/script>/, '') : html),
  },
};

// 주소만 치면 시안이 나오게 함. 뿌리의 index.html은 처음에 만든 옛 화면
const openDraft: Plugin = {
  name: 'open-draft',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const [path, query] = (req.url ?? '').split('?');
      if (path !== '/' && path !== '/index.html') return next();
      res.writeHead(302, { Location: `/artifact/index.html${query ? `?${query}` : ''}` });
      res.end();
    });
  },
};

// 이 컴퓨터에서 열면 시안도 한국투자증권의 실제 시세와 내 계좌를 씀 (2026-12-29, server/kis.mjs와 account.mjs).
// 공유 페이지에는 이 서버가 없어서 언제나 지어낸 값만 나옴
// 음성과 주문하는 말만 로컬의 팀 AI 서버(FastAPI 8000)로 넘김 (2026-12-29). 서버를 켜지 않으면 정해 둔 규칙으로만 답함
const AI = 'http://127.0.0.1:8000';
// 팀 백엔드(Spring 8080). '시연' 칸에서 '팀 백엔드'를 고르면 로그인, 시세, 계좌, 주문을 여기로 보냄
const BACKEND = 'http://127.0.0.1:8080';
// 마이크를 켜면 OpenAI 요금이 나와서 이 컴퓨터에서만 열리게 함
const here = (req: { socket: { remoteAddress?: string } }) => (['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ? undefined : false);

export default defineConfig({
  plugins: [react(), steadyDraft, openDraft, marketData()],
  // Referrer-Policy는 localhost에서 Google 로그인을 시험할 때 Google이 권하는 값
  server: {
    port: 5173,
    open: false,
    headers: { 'Referrer-Policy': 'no-referrer-when-downgrade' },
    proxy: {
      '/__jay/voice': { target: AI, ws: true, changeOrigin: false, bypass: here },
      '/agent/': { target: AI, bypass: here },
      '/api/': { target: BACKEND, bypass: here },
      '/oauth2/': { target: BACKEND, bypass: here },
      '/login/oauth2/': { target: BACKEND, bypass: here },
      '/ws/market': { target: BACKEND, ws: true, changeOrigin: false, bypass: here },
    },
  },
});
