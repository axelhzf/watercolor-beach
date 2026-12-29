import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: true, fs: { allow: ['..'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
})
