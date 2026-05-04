import { IMAGE_URLS } from '../cdn';

/**
 * 게임에서 사용하는 이미지 에셋의 중앙 레지스트리.
 *
 * URL 출처: ../cdn.ts (CloudFront — s3://space-arcade-assets/bullet/)
 *
 * 새 에셋을 추가할 때:
 * 1. S3 bullet/ 경로에 파일 업로드
 * 2. ../cdn.ts IMAGE_URLS에 엔트리 추가
 * 3. GAME_ASSETS 객체에 엔트리 추가
 *
 * 에셋을 교체할 때:
 * - 같은 키로 S3에 덮어쓰고 CloudFront invalidation. 레지스트리 수정 불필요.
 */
export const GAME_ASSETS = {
  player: IMAGE_URLS.player,
  bullet: IMAGE_URLS.bullet,
} as const;

/** 레지스트리의 키 타입. AssetLoader<GameAssetKey>로 타입 안전하게 사용. */
export type GameAssetKey = keyof typeof GAME_ASSETS;