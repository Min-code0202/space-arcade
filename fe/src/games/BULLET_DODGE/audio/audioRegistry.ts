import { AUDIO_URLS } from '../cdn';

/**
 * 사운드 에셋 레지스트리.
 *
 * URL 출처: ../cdn.ts (CloudFront — s3://space-arcade-assets/bullet/)
 *
 * 새 사운드 추가 시:
 * 1. S3 bullet/ 경로에 파일 업로드
 * 2. ../cdn.ts AUDIO_URLS에 엔트리 추가
 * 3. 아래 객체에 엔트리 추가
 * 4. AudioManager에 재생 메서드 추가
 *
 * 음원 교체 시:
 * - 같은 키로 S3에 덮어쓰고 CloudFront invalidation. 코드 수정 불필요.
 */
export const AUDIO_ASSETS = {
  bgm: AUDIO_URLS.bgm,
  hit: AUDIO_URLS.hit,
  explode: AUDIO_URLS.explode,
} as const;