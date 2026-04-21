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
  rabbitHit: "/sounds/carrot-defense/rabbit-hit.mp3",
  foxHit: "/sounds/carrot-defense/fox-hit.mp3",
  phaseTransition: "/sounds/carrot-defense/phase-transition.mp3",
  gameEnd: "/sounds/carrot-defense/game-end.mp3",
} as const;
