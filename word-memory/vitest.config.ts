import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

/**
 * Vitest 설정
 *   - vite.config.ts가 함수형이라 mergeConfig 불가 → standalone으로 둠
 *   - jsdom으로 DOM API 에뮬레이션 (React 컴포넌트 테스트)
 *   - fake timers: 30초/60초 기다리지 않고 시간 조작 가능
 */
export default defineConfig({
  // vitest가 자체 bundled vite를 가지고 있어서 외부 plugin 타입과 충돌 → as any 우회
  plugins: [react()] as never,
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    fakeTimers: {
      toFake: [
        'setTimeout',
        'clearTimeout',
        'Date',
        'performance',
        'requestAnimationFrame',
        'cancelAnimationFrame',
      ],
    },
  },
});
