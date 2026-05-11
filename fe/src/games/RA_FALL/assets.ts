// RA_FALL 자산 — CloudFront CDN (s3://<bucket>/rafall/).
// 그림체: 이집트 Dusk(황혼) 벽화체 — 보라/네이비 하늘 + 금빛 표적.
// 폴더 명: 다른 게임 패턴(plague/dash/hexa/blossom 등)과 통일된 짧은 명 (언더바 X).
//
// S3 디렉토리: s3://<bucket>/rafall/ — 16개 파일 모두 그대로 업로드.
// 슬롯 아이콘: s3://<bucket>/common/slot_asset/ra_fall.webp (default만, nuki 미사용).

const CDN = 'https://d2org2i71ujebd.cloudfront.net/rafall'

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
