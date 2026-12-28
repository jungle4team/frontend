import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // 로컬 음성 시연만 FastAPI로 중계한다.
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
      // /oauth2 와 /login/oauth2 는 구글 로그인(backend#6)
      '/oauth2': 'http://localhost:8080',
      '/login/oauth2': 'http://localhost:8080',
      // 시세 모의 서버를 쓸 때는 MARKET_WS_TARGET=ws://127.0.0.1:18080 (README)
      '/ws/market': { target: process.env.MARKET_WS_TARGET ?? 'ws://localhost:8080', ws: true, changeOrigin: false },
    },
  },
})
