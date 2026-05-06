const CDN = "https://d2org2i71ujebd.cloudfront.net/carrot";

export const GAME_ASSETS = {
  background: `${CDN}/background.png`,
  backgroundWebp: `${CDN}/background.webp`,
  carrot: `${CDN}/carrot.png`,
  hammer: `${CDN}/hammer.png`,
  hole: `${CDN}/hole.png`,
  holeFront: `${CDN}/hole_front.png`,
  characters: {
    rabbit: {
      normal: `${CDN}/rabbit_normal.png`,
      hit: `${CDN}/rabbit_hit.png`,
      score: `${CDN}/rabbit_score.png`,
    },
    fox: {
      normal: `${CDN}/fox_normal.png`,
      hit: `${CDN}/fox_hit.png`,
      score: `${CDN}/fox_score.png`,
    },
  },
} as const;

export const SOUND_ASSET_PATHS = {
  rabbitHit: `${CDN}/hit_rabbit.mp3`,
  foxHit: `${CDN}/miss.mp3`,
  hammerSwing: `${CDN}/hammer.mp3`,
  bgm: `${CDN}/carrot_bgm.mp3`,
  countdown: `${CDN}/countdown.mp3`,
  goldenHit: `${CDN}/gold.mp3`,
} as const;
