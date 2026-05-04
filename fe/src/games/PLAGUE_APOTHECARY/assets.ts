// PLAGUE_APOTHECARY 자산 — CloudFront CDN.
// 로컬 assets/ 폴더는 더 이상 빌드에 포함되지 않음 (참조 안 함).
// 자산 업로드는 S3 콘솔에서 plauge/ 폴더에 직접 (public read 권한).
//
// 폴더 명세 (S3 키):
//   plauge/bg.webp
//   plauge/bgm.mp3
//   plauge/one.webp ~ plauge/nine.webp

const CDN = 'https://d2org2i71ujebd.cloudfront.net/plauge'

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
  bgm: `${CDN}/bgm.mp3`,
} as const
