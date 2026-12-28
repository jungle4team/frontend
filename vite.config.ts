import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { voiceDevServer } from './dev/voice.ts'

export default defineConfig({
  plugins: [react(), voiceDevServer()],
  server: {
    port: 5173,
    // 브라우저는 백엔드(Spring)만 부른다. AI 서버는 백엔드가 부른다.
    proxy: {
      '/api': 'http://localhost:8080',
      // /oauth2 와 /login/oauth2 는 구글 로그인(backend#6)
      '/oauth2': 'http://localhost:8080',
      '/login/oauth2': 'http://localhost:8080',
      // 시세 모의 서버를 쓸 때는 MARKET_WS_TARGET=ws://127.0.0.1:18080 (README)
      '/ws/market': { target: process.env.MARKET_WS_TARGET ?? 'ws://localhost:8080', ws: true, changeOrigin: false },
    },
  },
})
