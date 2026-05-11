// 원소팡 (ELEMENT_CLASH) — 5원소 매치-3 보드.
// 컨셉: 자연 풍경에서 5개 원소를 매치. 같은 원소 3개 이상 인접 스왑으로 점수 누적.
//
// 자산 처리 정책:
// 다른 게임은 CloudFront CDN을 사용하지만, 우리는 자체 호스팅 정적 파일로 동등한 효과.
// fe/public/games/ELEMENT_CLASH/ 에 두고 절대 경로(/games/...)로 참조.
// → src/ 안에 자산 import하지 않음. Vite가 처리하지 않고 그대로 정적 서빙.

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

const ASSET_BASE = "/games/ELEMENT_CLASH";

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
