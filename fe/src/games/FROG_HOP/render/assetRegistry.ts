// FROG_HOP 에셋 레지스트리.
// 임시 — 현재는 fe/src/games/FROG_HOP/assets/ 의 로컬 파일을 import한다.
// 추후 S3로 옮기면 BULLET_DODGE의 cdn.ts 패턴을 따라 IMAGE_URLS 분리.

import backUrl from "../assets/back.png";
import frogJumpUrl from "../assets/frog_jump.png";
import lotusUrl from "../assets/lotus_leaf.png";
import rockUrl from "../assets/rock.png";
import crocodileUrl from "../assets/crocodile.png";
import bgmUrl from "../assets/frog_bgm.mp3";

export const FROG_HOP_ASSETS = {
  back: backUrl,
  frogSheet: frogJumpUrl,
  lotus: lotusUrl,
  rock: rockUrl,
  crocodile: crocodileUrl,
} as const;

export type FrogHopAssetKey = keyof typeof FROG_HOP_ASSETS;

export const FROG_HOP_AUDIO = {
  bgm: bgmUrl,
} as const;
