import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const spring = 'http://localhost:8080'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // 음성 HTTP와 WebSocket은 로그인 세션을 검증하는 Spring에서 함께 중계한다.
      '/__jay/voice': {
        target: spring,
        ws: true,
        changeOrigin: false,
        bypass(req) {
          // 외부 기기에서 로컬 유료 세션을 열지 못하게 한다.
          if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return false
        },
      },
      '/api': spring,
      // AI 서버(ai 레포). 켜지 않으면 대화창은 정해 둔 말로만 답한다
      '/agent': process.env.AGENT_TARGET ?? 'http://localhost:8000',
      // /oauth2 와 /login/oauth2 는 구글 로그인(backend#6)
      '/oauth2': spring,
      '/login/oauth2': spring,
      // 시세 모의 서버를 쓸 때는 MARKET_WS_TARGET=ws://127.0.0.1:18080 (README)
      '/ws/market': { target: process.env.MARKET_WS_TARGET ?? 'ws://localhost:8080', ws: true, changeOrigin: false },
    },
  },
})
