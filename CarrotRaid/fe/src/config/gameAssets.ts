import background from "../assets/background.png";
import backgroundWebp from "../assets/background.webp";
import basket from "../assets/basket.png";
import carrot from "../assets/carrot.png";
import foxHit from "../assets/fox_hit.png";
import foxNormal from "../assets/fox_normal.png";
import hammer from "../assets/hammer.png";
import hole from "../assets/hole.png";
import holeFront from "../assets/hole_front.png";
import rabbitHit from "../assets/rabbit_hit.png";
import rabbitNormal from "../assets/rabbit_normal.png";
import rabbitScore from "../assets/rabbit_score.png";
import foxScore from "../assets/fox_score.png";
import bgmSrc from "../assets/carrot_bgm.mp3";
import hammerSwingSrc from "../assets/hammer.mp3";
import rabbitHitSrc from "../assets/hit_rabbit.mp3";
import foxHitSrc from "../assets/miss.mp3";
import countdownSrc from "../assets/countdown.mp3";
import goldenHitSrc from "../assets/gold.mp3";

export const GAME_ASSETS = {
  background,
  backgroundWebp,
  basket,
  carrot,
  hammer,
  hole,
  holeFront,
  characters: {
    rabbit: {
      normal: rabbitNormal,
      hit: rabbitHit,
      score: rabbitScore,
    },
    fox: {
      normal: foxNormal,
      hit: foxHit,
      score: foxScore,
    },
  },
} as const;

export const SOUND_ASSET_PATHS = {
  rabbitHit: rabbitHitSrc,
  foxHit: foxHitSrc,
  hammerSwing: hammerSwingSrc,
  bgm: bgmSrc,
  countdown: countdownSrc,
  goldenHit: goldenHitSrc,
} as const;
