/**
 * DRAWING 게임 자산 URL 모음.
 *
 * 현재 모든 자산이 fe/public/games/drawing/ 하위의 정적 파일.
 * 다른 게임은 CloudFront CDN을 쓰지만, DRAWING은 dev/통합 작업 진행 중이라 일단 로컬.
 * 추후 CDN 이전 시 이 파일의 URL만 갈아끼우고 gameAssetPreload.ts에 등록하면 됨.
 */

/** TF.js 모델 디렉토리 — useDrawingModel이 model.json + shard들을 fetch. */
export const DRAWING_MODEL_BASE = "/games/drawing/model";

export const DRAWING_SOUNDS = {
  bgm: "/games/drawing/audio/background.mp3",
} as const;
