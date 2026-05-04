// ── 에셋 매니페스트 ─────────────────────────────────
// CDN(CloudFront) 호스팅 — DASH_DASH/cdn.ts 단일 출처.
// 변경 시 cdn.ts만 수정.

import { DASH_DASH_ASSETS } from '../cdn'

const MANIFEST = DASH_DASH_ASSETS

function loadImage(src) {
  return new Promise(resolve => {
    const img = new Image()
    img.onload  = () => resolve(img)
    img.onerror = () => { console.warn(`[SpriteLoader] 로드 실패: ${src}`); resolve(null) }
    img.src = src
  })
}

export async function loadSprites() {
  const sprites = {}
  await Promise.all(
    Object.entries(MANIFEST).map(async ([key, src]) => {
      const img = await loadImage(src)
      if (img) sprites[key] = img
    }),
  )
  return sprites
}
