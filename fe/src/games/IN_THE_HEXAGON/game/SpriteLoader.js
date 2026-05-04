// HEX 스프라이트 매니페스트 — CDN(CloudFront) 호스팅, IN_THE_HEXAGON/cdn.ts 단일 출처.
// 모든 스프라이트 optional — 없으면 procedural fallback.
// Music Era Tour — Jazz / Classical / Hiphop / Rock / EDM (5 페이즈)

import { IN_THE_HEXAGON_ASSETS } from '../cdn'

const MANIFEST = IN_THE_HEXAGON_ASSETS

function loadImage(src) {
  return new Promise(resolve => {
    const img = new Image()
    img.onload  = () => resolve(img)
    img.onerror = () => resolve(null)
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
