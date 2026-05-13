import { SPRITE_URLS } from '../cdn';

/**
 * DrillDown 스프라이트 레지스트리.
 *
 * URL 출처: ../cdn.ts (CloudFront — s3://space-arcade-assets/drill/sprites/)
 *
 * - playerXxx: 캐릭터 포즈별 개별 PNG
 *
 * 블록은 CanvasRenderer가 절차적으로 그림(시트 없음).
 */
export const SPRITE_ASSETS = {
  playerIdle:          SPRITE_URLS.playerIdle,
  playerDrillingDown:  SPRITE_URLS.playerDrillingDown,
  playerDrillingSide1: SPRITE_URLS.playerDrillingSide1,
  playerDrillingSide2: SPRITE_URLS.playerDrillingSide2,
  playerFalling:       SPRITE_URLS.playerFalling,
  playerStunned:       SPRITE_URLS.playerStunned,
} as const;

export type SpriteAssetKey = keyof typeof SPRITE_ASSETS;
