/**
 * 드릴 다운 게임의 CDN 자산 URL.
 *
 * [버킷 / 배포]
 *   s3://space-arcade-assets/drill/  → CloudFront origin
 *   업로드 후 CloudFront `/drill/*` invalidation 필요.
 *
 * 자산은 fe/upload-staging/drill/ 폴더에서 staging 후 S3로 업로드.
 */

const CDN_BASE = 'https://d2org2i71ujebd.cloudfront.net/drill';

export const AUDIO_URLS = {
  bgm:        `${CDN_BASE}/audio/bgm.mp3`,
  drill1:     `${CDN_BASE}/audio/drill_1.ogg`,
  drill2:     `${CDN_BASE}/audio/drill_2.ogg`,
  drill3:     `${CDN_BASE}/audio/drill_3.ogg`,
  hard:       `${CDN_BASE}/audio/hard.ogg`,
  bedrock:    `${CDN_BASE}/audio/bedrock.ogg`,
  cluster:    `${CDN_BASE}/audio/cluster.ogg`,
  bomb:       `${CDN_BASE}/audio/bomb.ogg`,
  magma:      `${CDN_BASE}/audio/magma.ogg`,
  countdown:  `${CDN_BASE}/audio/countdown.ogg`,
  roundEnd:   `${CDN_BASE}/audio/round_end.ogg`,
} as const;

export const SPRITE_URLS = {
  blocksSheet:         `${CDN_BASE}/sprites/blocks_sheet.png`,
  playerIdle:          `${CDN_BASE}/sprites/character/player_idle.png`,
  playerDrillingDown:  `${CDN_BASE}/sprites/character/player_drilling_down.png`,
  playerDrillingSide1: `${CDN_BASE}/sprites/character/player_drilling_side_1.png`,
  playerDrillingSide2: `${CDN_BASE}/sprites/character/player_drilling_side_2.png`,
  playerFalling:       `${CDN_BASE}/sprites/character/player_falling.png`,
  playerStunned:       `${CDN_BASE}/sprites/character/player_stunned.png`,
} as const;

export type AudioKey = keyof typeof AUDIO_URLS;
export type SpriteKey = keyof typeof SPRITE_URLS;
