import { SPRITE_URLS } from '../cdn';

/**
 * DrillDown 스프라이트 레지스트리.
 *
 * URL 출처: ../cdn.ts (CloudFront — s3://space-arcade-assets/drill/sprites/)
 *
 * - blocksSheet: roguelike 동굴 타일 시트 (16x16 grid, 1px margin)
 * - playerXxx: 캐릭터 포즈별 개별 PNG
 *
 * 블록 시트 내 타일 좌표는 ./blockTileMap.ts에서 관리.
 */
export const SPRITE_ASSETS = {
  blocksSheet:         SPRITE_URLS.blocksSheet,
  playerIdle:          SPRITE_URLS.playerIdle,
  playerDrillingDown:  SPRITE_URLS.playerDrillingDown,
  playerDrillingSide1: SPRITE_URLS.playerDrillingSide1,
  playerDrillingSide2: SPRITE_URLS.playerDrillingSide2,
  playerFalling:       SPRITE_URLS.playerFalling,
  playerStunned:       SPRITE_URLS.playerStunned,
} as const;

export type SpriteAssetKey = keyof typeof SPRITE_ASSETS;
