// 원소팡 (ELEMENT_CLASH) — 5원소 매치-3 보드.
// 컨셉: 자연 풍경에서 5개 원소를 매치. 같은 원소 3개 이상 인접 스왑으로 점수 누적.
//
// 자산 처리 정책:
// 다른 게임과 동일하게 CloudFront CDN(s3://.../element/) 사용.
// 자산 교체 시 같은 파일명으로 S3에 덮어쓰면 캐시 invalidation 필요.
//
// S3 키 명세:
//   element/nature-bg.png
//   element/slot-logo.png
//   element/elements/{fire,water,leaf,thunder,ice}.png
//   element/audio/bgm.mp3

export const ELEMENTS = ["🔥", "💧", "🌿", "⚡", "❄️"] as const;
export type Element = (typeof ELEMENTS)[number];

// 파스텔 톤 — 자연 배경 위에서 또렷하게 보이도록 lightness 높임.
export const ELEMENT_COLORS: Record<Element, string> = {
  "🔥": "#ff9aa2", // pastel red — fire
  "💧": "#a0d8f1", // pastel blue — water
  "🌿": "#b5ead7", // pastel mint — leaf
  "⚡": "#ffdac1", // pastel apricot — lightning
  "❄️": "#c7ceea", // pastel periwinkle — ice
};

const ASSET_BASE = "https://d2org2i71ujebd.cloudfront.net/element";

export const ELEMENT_IMAGES: Record<Element, string> = {
  "🔥": `${ASSET_BASE}/elements/fire.png`,
  "💧": `${ASSET_BASE}/elements/water.png`,
  "🌿": `${ASSET_BASE}/elements/leaf.png`,
  "⚡": `${ASSET_BASE}/elements/thunder.png`,
  "❄️": `${ASSET_BASE}/elements/ice.png`,
};

// 공통 자산도 export — gameAssetPreload에 등록할 때 사용.
export const BACKGROUND_IMAGE = `${ASSET_BASE}/nature-bg.png`;
export const BGM_URL = `${ASSET_BASE}/audio/bgm.mp3`;

export const GRID_SIZE = 8;
export const GAME_DURATION = 60; // seconds — BE ElementClashMatch.durationMs와 일치해야 함
