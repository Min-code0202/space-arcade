/**
 * DRAWING 게임 자산 URL 모음.
 *
 * 현재 모든 자산이 fe/public/games/drawing/ 하위의 정적 파일.
 * 다른 게임은 CloudFront CDN을 쓰지만, DRAWING은 dev/통합 작업 진행 중이라 일단 로컬.
 * 추후 CDN 이전 시 이 파일의 URL만 갈아끼우면 됨 (gameAssetPreload 등록은 이미 완료).
 */

/** TF.js 모델 디렉토리 — useDrawingModel이 model.json + shard들을 fetch. */
export const DRAWING_MODEL_BASE = "/games/drawing/model";

/**
 * GAME_LOAD 시점 prefetch 대상 — model.json + 모든 weight shard.
 * loadDrawingModel은 weightsManifest에서 path 동적 추출하지만, prefetch는 동기 트리거가
 * 필요해 shard 파일명을 명시. 모델 재변환으로 shard 개수 바뀌면 이 리스트도 갱신.
 */
export const DRAWING_MODEL_FILES = [
  `${DRAWING_MODEL_BASE}/model.json`,
  `${DRAWING_MODEL_BASE}/group1-shard1of2.bin`,
  `${DRAWING_MODEL_BASE}/group1-shard2of2.bin`,
];

export const DRAWING_SOUNDS = {
  bgm: "/games/drawing/audio/background.mp3",
} as const;
