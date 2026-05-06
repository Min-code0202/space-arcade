// PLAGUE_APOTHECARY 자산 — CloudFront CDN.
// 로컬 assets/ 폴더는 더 이상 빌드에 포함되지 않음 (참조 안 함).
// 자산 업로드는 S3 콘솔에서 plague/ 폴더에 직접 (public read 권한).
//
// 폴더 명세 (S3 키):
//   plague/bg.webp
//   plague/bgm.mp3
//   plague/one.webp ~ plague/nine.webp

const CDN = 'https://d2org2i71ujebd.cloudfront.net/plague'

export const PLAGUE_APOTHECARY_ASSETS = {
  bg: `${CDN}/bg.webp`,
  vials: {
    1: `${CDN}/one.webp`,
    2: `${CDN}/two.webp`,
    3: `${CDN}/three.webp`,
    4: `${CDN}/four.webp`,
    5: `${CDN}/five.webp`,
    6: `${CDN}/six.webp`,
    7: `${CDN}/seven.webp`,
    8: `${CDN}/eight.webp`,
    9: `${CDN}/nine.webp`,
  } as Record<number, string>,
} as const

export const PLAGUE_APOTHECARY_SOUNDS = {
  bgm:     `${CDN}/bgm.mp3`,
  // 약병 제거 SFX. S3 plague/ 폴더에 craft.mp3 / fail.mp3 업로드 필요.
  // 미존재 시 audio element가 silently fail (게임 진행엔 영향 없음).
  craft:   `${CDN}/craft.mp3`,
  fail:    `${CDN}/fail.mp3`,
} as const
