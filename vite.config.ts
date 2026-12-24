import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // 브라우저는 백엔드(Spring)만 부른다. AI 서버는 백엔드가 부른다.
    proxy: { '/api': 'http://localhost:8080' },
  },
})
