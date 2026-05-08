import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

// `--mode preview`로 빌드할 때만 게임별 standalone dev 페이지를 빌드 input에 추가.
// 일반 `npm run build`(production 배포용)와 `npm run dev`엔 영향 X.
//
// 사용 흐름:
//   1) npm run build:preview          // dist에 main + FROG_HOP/dev 둘 다 들어감
//   2) npm run preview -- --host      // http://<host>:4173/src/games/FROG_HOP/dev/  ← trailing slash 필요
const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig(({ mode }) => {
  const isPreviewBuild = mode === 'preview'
  return {
    plugins: [react(), tailwindcss()],
    build: isPreviewBuild
      ? {
          rollupOptions: {
            input: {
              main: r('./index.html'),
              frog_hop_dev: r('./src/games/FROG_HOP/dev/index.html'),
            },
          },
        }
      : undefined,
  }
})
