import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// 시안 화면은 파일을 고칠 때마다 저절로 새로고침하지 않음. 보고 있던 화면이 갑자기 사라지지 않게.
// 바뀐 것은 새로고침(F5)을 눌러야 보임
const steadyDraft: Plugin = {
  name: 'steady-draft',
  transformIndexHtml: {
    order: 'post',
    handler: (html, ctx) => (ctx.path.includes('/artifact/') ? html.replace(/\s*<script type="module" src="\/@vite\/client"><\/script>/, '') : html),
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

// 화면의 자료는 모두 팀 백엔드(Spring 8080)에서 옴. 이 서버는 넘겨주기만 하고 자료를 만들지 않음
const BACKEND = process.env.JAY_BACKEND ?? 'http://127.0.0.1:8080';
// 음성과 주문하는 말은 팀 AI 서버(FastAPI 8000)로 넘김. 서버를 켜지 않으면 화면을 바꾸는 말만 정해 둔 규칙으로 알아들음
const AI = process.env.JAY_AI ?? 'http://127.0.0.1:8000';
// 마이크를 켜면 OpenAI 요금이 나오고 내 계좌가 연결돼 있어서 이 컴퓨터에서만 열리게 함
const here = (req: { socket: { remoteAddress?: string } }) => (['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ? undefined : false);

export default defineConfig({
  plugins: [react(), steadyDraft, openDraft],
  server: {
    port: 5173,
    open: false,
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
