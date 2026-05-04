/**
 * 총알 피하기 게임의 CDN 자산 URL.
 *
 * [왜 CDN으로 옮겼나]
 *   bgm.mp3 ~2MB가 번들 base64 인라인되면 첫 화면 진입이 느려진다.
 *   이미지(player/bullet)도 캔버스 렌더에 사용되므로 함께 호스팅해 캐시 일관성 확보.
 *
 * [버킷 / 배포 경로]
 *   s3://space-arcade-assets/bullet/  → CloudFront origin
 *   교체 시 같은 파일명으로 덮어쓰면 캐시 invalidation 필요.
 */

const CDN_BASE = 'https://d2org2i71ujebd.cloudfront.net/bullet';

export const AUDIO_URLS = {
  bgm: `${CDN_BASE}/bgm.mp3`,
  hit: `${CDN_BASE}/hit.wav`,
  explode: `${CDN_BASE}/explode.wav`,
} as const;

export const IMAGE_URLS = {
  player: `${CDN_BASE}/player.png`,
  bullet: `${CDN_BASE}/bullet.png`,
} as const;
