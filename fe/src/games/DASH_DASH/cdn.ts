/**
 * DASH_DASH 게임의 CDN 자산 URL.
 *
 * [왜 CDN으로 옮겼나]
 *   bgm.mp3 ~3MB + sprites 33장 ~21MB가 번들에 들어가면 첫 화면 진입이 느려진다.
 *   CDN 호스팅으로 캐시 일관성 + 빌드 사이즈 절감.
 *
 * [버킷 / 배포 경로]
 *   s3://<bucket>/dash/  → CloudFront origin
 *   교체 시 같은 파일명으로 덮어쓰면 캐시 invalidation 필요.
 */

const CDN_BASE = 'https://d2org2i71ujebd.cloudfront.net/dash';

export const DASH_DASH_ASSETS = {
  // 플레이어 (5상태)
  playerRun:    `${CDN_BASE}/player_run.webp`,
  playerJump:   `${CDN_BASE}/player_jump.webp`,
  playerFall:   `${CDN_BASE}/player_fall.webp`,
  playerLand:   `${CDN_BASE}/player_land.webp`,
  playerFlight: `${CDN_BASE}/player_flight.webp`,

  // 코어 오브젝트
  block: `${CDN_BASE}/block.webp`,
  spike: `${CDN_BASE}/spike.webp`,
  coin:  `${CDN_BASE}/coin.webp`,
  pipe:  `${CDN_BASE}/pipe.webp`,

  // 신규 오브젝트 스프라이트
  jumpOrb:        `${CDN_BASE}/jump_orb.webp`,
  astralOrb:      `${CDN_BASE}/astral_orb.webp`,
  axeBlade:       `${CDN_BASE}/axe_blade.webp`,
  ghostPillar:    `${CDN_BASE}/ghost_pillar.webp`,
  fireball:       `${CDN_BASE}/fireball.webp`,
  lavaPit:        `${CDN_BASE}/lava_pit.webp`,
  movingPlatform: `${CDN_BASE}/moving_platform.webp`,

  // 배경 — far(원경) + near(근경) 패럴랙스
  bgNormalFar:   `${CDN_BASE}/bg_normal_far.webp`,
  bgNormalNear:  `${CDN_BASE}/bg_normal_near.webp`,
  bgFlightFar:   `${CDN_BASE}/bg_flight_far.webp`,
  bgFlightNear:  `${CDN_BASE}/bg_flight_near.webp`,
  bgFlipFar:     `${CDN_BASE}/bg_flip_far.webp`,
  bgFlipNear:    `${CDN_BASE}/bg_flip_near.webp`,
  bgExtremeFar:  `${CDN_BASE}/bg_extreme_far.webp`,
  bgExtremeNear: `${CDN_BASE}/bg_extreme_near.webp`,

  // Gate 전환 오버레이 (페이즈 진입 연출)
  gateNormal:  `${CDN_BASE}/gate_normal.webp`,
  gateFlight:  `${CDN_BASE}/gate_flight.webp`,
  gateFlip:    `${CDN_BASE}/gate_flip.webp`,
  gateExtreme: `${CDN_BASE}/gate_extreme.webp`,
  gateFinish:  `${CDN_BASE}/gate_finish.webp`,

  // 바닥/천장 타일 (seamless horizontal tiling)
  floorTile:   `${CDN_BASE}/floor_tile.webp`,
  ceilingTile: `${CDN_BASE}/ceiling_tile.webp`,

  // 메뉴/파티클
  menuBg:        `${CDN_BASE}/menu_bg.webp`,
  particleSpark: `${CDN_BASE}/particle_spark.webp`,
} as const;

export const DASH_DASH_BGM = `${CDN_BASE}/sonican_wizard_rider.mp3`;
