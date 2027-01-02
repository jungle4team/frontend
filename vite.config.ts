import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // 계좌와 주문은 백엔드(Spring), 대화와 로컬 음성은 AI 서버(FastAPI)를 부른다
    proxy: {
      '/__jay/voice': {
        target: process.env.VOICE_AI_TARGET ?? 'http://127.0.0.1:8000',
        ws: true,
        changeOrigin: false,
        bypass(req) {
          // 외부 기기에서 로컬 유료 세션을 열지 못하게 한다.
          if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return false
        },
      },
      '/api': 'http://localhost:8080',
      // AI 서버(ai 레포). 켜지 않으면 대화창은 정해 둔 말로만 답한다
      '/agent': process.env.AGENT_TARGET ?? 'http://localhost:8000',
      // /oauth2 와 /login/oauth2 는 구글 로그인(backend#6)
      '/oauth2': 'http://localhost:8080',
      '/login/oauth2': 'http://localhost:8080',
      // 시세 모의 서버를 쓸 때는 MARKET_WS_TARGET=ws://127.0.0.1:18080 (README)
      '/ws/market': { target: process.env.MARKET_WS_TARGET ?? 'ws://localhost:8080', ws: true, changeOrigin: false },
    },
  },
})
