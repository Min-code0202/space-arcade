// FROG_HOP 에셋 레지스트리.
// 임시 — 현재는 fe/src/games/FROG_HOP/assets/ 의 로컬 파일을 import한다.
// 추후 S3로 옮기면 BULLET_DODGE의 cdn.ts 패턴을 따라 IMAGE_URLS 분리.

import backWebpUrl from "../assets/back.webp";
import backPngUrl from "../assets/back.png";
import frogJumpUrl from "../assets/frog_jump.png";
import lotusUrl from "../assets/lotus_leaf.png";
import rockUrl from "../assets/rock.png";
import crocodileUrl from "../assets/crocodile.png";
import bgmUrl from "../assets/frog_bgm.mp3";
import jumpSfxUrl from "../assets/jump.mp3";

// back: webp(기본) + png(fallback). canvas는 webp 사용. picture 태그용으로 두 URL export.
export const FROG_HOP_ASSETS = {
  back: backWebpUrl,
  backPng: backPngUrl,
  frogSheet: frogJumpUrl,
  lotus: lotusUrl,
  rock: rockUrl,
  crocodile: crocodileUrl,
} as const;

export type FrogHopAssetKey = keyof typeof FROG_HOP_ASSETS;

export const FROG_HOP_AUDIO = {
  bgm: bgmUrl,
  jump: jumpSfxUrl,
} as const;
