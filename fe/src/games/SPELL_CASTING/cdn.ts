/**
 * SPELL_CASTING (마법 영창) 게임의 CDN 자산 URL.
 *
 * [왜 CDN으로 옮겼나]
 *   스프라이트시트(wizard 44KB / dummy 54KB)와 룬 아이콘이 번들 base64로
 *   인라인되면 첫 화면 진입과 튜토리얼 paint가 느려진다. CloudFront 캐시
 *   친화적이라 자주 안 바뀌는 픽셀 자산에 적합.
 *
 * [버킷 / 배포 경로]
 *   s3://space-arcade-assets/spell/  → CloudFront origin
 *   교체 시 같은 파일명으로 덮어쓰면 캐시 invalidation 필요.
 */

const CDN_BASE = 'https://d2org2i71ujebd.cloudfront.net/spell';

export const IMAGE_URLS = {
  wizard: `${CDN_BASE}/wizard.png`,
  dummy: `${CDN_BASE}/dummy.png`,
  projectile: `${CDN_BASE}/projectile-sheet.png`,
  runeFire: `${CDN_BASE}/rune-fire.png`,
  runeWater: `${CDN_BASE}/rune-water.png`,
  runeWind: `${CDN_BASE}/rune-wind.png`,
  runeEarth: `${CDN_BASE}/rune-earth.png`,
} as const;

export const AUDIO_URLS = {
  bgm: `${CDN_BASE}/bgm.mp3`,
  bell: `${CDN_BASE}/bell.mp3`,
  wrong: `${CDN_BASE}/wrong.mp3`,
} as const;
