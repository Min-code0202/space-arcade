const CDN = "https://d2org2i71ujebd.cloudfront.net/bubble";

export const BUBBLE_BOOM_ASSETS = {
  bubble: `${CDN}/img/Bubble/bubble.png`,
  bubbleSheet: `${CDN}/img/Bubble/bubble_sheet.png`,
  npc1: `${CDN}/img/npc/npc1.gif`,
  npc2: `${CDN}/img/npc/npc2.gif`,
  far: `${CDN}/img/underwater-fantasy-files/far.png`,
  sand: `${CDN}/img/underwater-fantasy-files/sand.png`,
  foreground1: `${CDN}/img/underwater-fantasy-files/foreground-1.png`,
  foreground2: `${CDN}/img/underwater-fantasy-files/foreground-2.png`,
  scenePreview: `${CDN}/img/underwater-fantasy-files/underwater-fantasy-preview.png`,
} as const;

export const BUBBLE_BOOM_SOUNDS = {
  bubblePop: `${CDN}/sounds/bubble_pop.mp3`,
  error: `${CDN}/sounds/error.mp3`,
  ocean: `${CDN}/sounds/ocean.mp3`,
  wave: `${CDN}/sounds/wave.mp3`,
} as const;
