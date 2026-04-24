import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import dts from 'vite-plugin-dts';
import { resolve } from 'node:path';

/**
 * 게임 모듈은 "라이브러리"로 빌드된다.
 *
 * [왜 라이브러리 모드인가]
 *   - Shell은 이 패키지를 import해서 쓰는 소비자임
 *   - SPA처럼 index.html을 내놓는 게 아니라 JS 번들 + d.ts + CSS만 내놓아야 함
 *
 * [React를 external로 빼는 이유]
 *   - Shell과 게임이 각자 React를 번들하면 Hook이 서로 다른 React 인스턴스를
 *     참조해서 "Invalid Hook Call" 런타임 에러 발생
 *   - peerDependencies + rollup external 조합으로 반드시 Shell의 React 쓰게 함
 *
 * [독립 개발 서버]
 *   - npm run dev로 이 게임만 단독 실행 가능 (src/dev/main.tsx가 진입점)
 *   - 게임 개발자가 Shell 없이도 작업 가능
 */
export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    // d.ts 자동 생성 - Shell에서 타입 힌트 받기 위함
    dts({
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/dev/**', 'src/**/*.test.*', 'src/**/*.spec.*'],
      tsconfigPath: resolve(__dirname, 'tsconfig.app.json'),
      rollupTypes: true, // 단일 d.ts로 번들 → import 경로 꼬임 방지
    }),
  ],

  // dev 서버에서만 src/dev를 root로 사용 (index.html 위치)
  // build 시엔 root를 기본값으로 두어 dts 경로 계산이 올바르게 동작하도록 함
  root: command === 'serve' ? 'src/dev' : undefined,

  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: true,

    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es'], // ESM만. CJS는 이제 레거시고 Vite/모던 번들러는 ESM 우선
      fileName: () => 'index.js',
    },

    rollupOptions: {
      // React 관련은 번들에서 제외 → 소비자(Shell)의 것을 사용
      external: ['react', 'react-dom', 'react/jsx-runtime'],
      output: {
        // CSS는 별도 파일로 추출 (style.css로 import 가능)
        assetFileNames: (info) => {
          if (info.names?.some((n) => n.endsWith('.css'))) return 'style.css';
          return 'assets/[name][extname]';
        },
      },
    },

    // CSS 코드 분할 끄기 → 단일 style.css로 배포 (import 한 줄이면 끝)
    cssCodeSplit: false,
  },

  // 테스트/타입 해석 일관성
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
}));