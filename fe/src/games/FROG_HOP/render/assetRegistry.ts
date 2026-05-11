// FROG_HOP 에셋 레지스트리.
// CloudFront(`frog/` prefix)에서 서빙. BULLET_DODGE의 cdn 패턴과 동일.

const CDN_BASE = "https://d2org2i71ujebd.cloudfront.net/frog";

// back: webp(기본) + png(fallback). canvas는 webp 사용. picture 태그용으로 두 URL export.
export const FROG_HOP_ASSETS = {
  back: `${CDN_BASE}/back.webp`,
  backPng: `${CDN_BASE}/back.png`,
  frogSheet: `${CDN_BASE}/frog_jump.png`,
  lotus: `${CDN_BASE}/lotus_leaf.png`,
  rock: `${CDN_BASE}/rock.png`,
  crocodile: `${CDN_BASE}/crocodile.png`,
} as const;

export type FrogHopAssetKey = keyof typeof FROG_HOP_ASSETS;

export const FROG_HOP_AUDIO = {
  bgm: `${CDN_BASE}/frog_bgm.mp3`,
  jump: `${CDN_BASE}/jump.mp3`,
} as const;
