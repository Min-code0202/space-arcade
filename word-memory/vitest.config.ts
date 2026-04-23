import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

/**
 * Vitest 설정
 *   - Vite 설정 재사용 (alias 등 통일)
 *   - jsdom으로 DOM API 에뮬레이션 (React 컴포넌트 테스트)
 *   - fake timers: 30초/60초 기다리지 않고 시간 조작 가능
 */
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.{test,spec}.{ts,tsx}'],
      // 타이머 기반 로직 테스트용
      fakeTimers: {
        toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'],
      },
    },
  }),
);