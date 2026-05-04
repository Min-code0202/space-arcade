/**
 * 단어 외우기 게임의 CDN 자산 URL.
 *
 * [왜 CDN으로 옮겼나]
 *   - mp3/png 합치면 ~1.8MB. 번들에 인라인되면 첫 화면 진입이 느려진다.
 *   - 자산은 잘 안 바뀌니 CloudFront 캐시 친화적.
 *   - 라이브러리 빌드 시 base64 인라인 폭증 방지.
 *
 * [버킷 / 배포 경로]
 *   s3://space-arcade-assets/word/  → CloudFront origin
 *   교체 시 같은 파일명으로 덮어쓰면 캐시 invalidation 필요.
 */

const CDN_BASE = 'https://d2org2i71ujebd.cloudfront.net/word';

export const RUIN_BACKGROUND_URL = `${CDN_BASE}/ruin-background.png`;

export const SOUND_URLS = {
  bgm: `${CDN_BASE}/bgm.mp3`,
  correct: `${CDN_BASE}/correct.mp3`,
  wrong: `${CDN_BASE}/wrong.mp3`,
  rockbroke: `${CDN_BASE}/rockbroke.mp3`,
  paper: `${CDN_BASE}/paper.mp3`,
} as const;
