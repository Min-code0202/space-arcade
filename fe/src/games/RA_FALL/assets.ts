// RA_FALL 자산 — CloudFront CDN.
// S3 ra_fall/ 폴더 (사용자 콘솔에서 직접 업로드, public read).
//
// 폴더 명세:
//   ra_fall/bg.webp                     배경 (이집트 벽화 톤, 양피지/파라오 분위기)
//   ra_fall/bgm.mp3                     루프 BGM
//   ra_fall/bow.webp                    활 그라픽 (좌측 고정)
//   ra_fall/arrow.webp                  화살 그라픽
//   ra_fall/target.webp                 표적 (10ring 양궁 과녁, 이집트 모티브 가능)
//   ra_fall/hit.mp3                     명중 SFX
//   ra_fall/miss.mp3                    miss SFX
//   ra_fall/draw.mp3                    활시위 당기는 SFX (옵션, 미존재 시 silent)
//   ra_fall/release.mp3                 화살 발사 SFX (옵션)

const CDN = 'https://d2org2i71ujebd.cloudfront.net/ra_fall'

export const RA_FALL_ASSETS = {
  bg:     `${CDN}/bg.webp`,
  bow:    `${CDN}/bow.webp`,
  arrow:  `${CDN}/arrow.webp`,
  target: `${CDN}/target.webp`,
} as const

export const RA_FALL_SOUNDS = {
  bgm:     `${CDN}/bgm.mp3`,
  hit:     `${CDN}/hit.mp3`,
  miss:    `${CDN}/miss.mp3`,
  draw:    `${CDN}/draw.mp3`,
  release: `${CDN}/release.mp3`,
} as const
