// RA_FALL 자산 — CloudFront CDN.
// 그림체: 이집트 벽화체(Fresco) — 풍화 papyrus, 거친 outline, 단색 fill, 음영/글로우 X.
// S3 ra_fall/ 폴더 (사용자 콘솔에서 직접 업로드, public read).
//
// 폴더 명세 (사이즈는 logical = 캔버스 960×540 기준 px, 권장은 ×2 retina):
//   ra_fall/bg.webp           1920×1080  배경 (이집트 벽화 — 사막/신전, 평면 톤)
//   ra_fall/bow.webp           128×205   활 본체 (시위 X). 좌측 BOW_X=130 BOW_Y=380 중심.
//                                        실 사이즈는 logical 64×102, retina ×2 권장.
//   ra_fall/arrow.webp         192×68    비행 중 화살 (좌→우 향함). logical 96×34, ×2.
//   ra_fall/arrow_stuck.webp   128×68    표적에 박힌 화살 (절반 들어간, 깃만 보이는).
//                                        logical 64×34, ×2. 명중 후 화살이 표적에 꽂힌 시각.
//   ra_fall/target.webp        256×256   표적 (이집트 모티브 — 호루스의 눈/태양/10ring).
//                                        logical 가변 56~112, 큰 사이즈로 만들고 동적 스케일.
//   ra_fall/bgm.mp3                       루프 BGM
//   ra_fall/hit.mp3                       명중 SFX
//   ra_fall/miss.mp3                      miss SFX
//   ra_fall/draw.mp3                      활시위 당기는 SFX (옵션)
//   ra_fall/release.mp3                   화살 발사 SFX (옵션)

// DEV: Vite가 fe/public/ra_fall_dist/를 / 루트로 서빙 → S3 업로드 전 즉시 테스트.
// PROD: CloudFront CDN (s3://<bucket>/ra_fall/).
const CDN = import.meta.env.DEV
  ? '/ra_fall_dist'
  : 'https://d2org2i71ujebd.cloudfront.net/ra_fall'

export const RA_FALL_ASSETS = {
  bg:          `${CDN}/bg.webp`,
  bow:         `${CDN}/bow.webp`,
  arrow:       `${CDN}/arrow.webp`,
  arrowStuck:  `${CDN}/arrow_stuck.webp`,
  // 3종 표적 — sun(라) / moon(달) / star(별). target.webp는 fallback / 호환 유지용.
  target:      `${CDN}/target.webp`,
  targetSun:   `${CDN}/target_sun.webp`,
  targetMoon:  `${CDN}/target_moon.webp`,
  targetStar:  `${CDN}/target_star.webp`,
} as const

export const RA_FALL_SOUNDS = {
  bgm:     `${CDN}/bgm.mp3`,
  // 명중 사운드 — 표적 종류별 차등 (sun=둔탁한 thump, moon=부드러운 ring, star=맑은 chime).
  // hit.mp3는 fallback (asset 미로딩 시).
  hit:        `${CDN}/hit.mp3`,
  hitSun:     `${CDN}/hit_sun.mp3`,
  hitMoon:    `${CDN}/hit_moon.mp3`,
  hitStar:    `${CDN}/hit_star.mp3`,
  miss:    `${CDN}/miss.mp3`,
  draw:    `${CDN}/draw.mp3`,
  release: `${CDN}/release.mp3`,
} as const
