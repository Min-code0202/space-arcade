import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// Vite 설정. 개발 중에는 localhost:5173에서 index.html이 진입점이 됨.
// games/ 디렉토리로 이전 후에는 이 파일과 index.html, main.tsx는 제거 대상.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    open: true,
  },
});