const CDN = "https://d2org2i71ujebd.cloudfront.net/blossom";

export const PLUM_BLOSSOM_ASSETS = {
  background: `${CDN}/background.png`,
  backgroundWebp: `${CDN}/background.webp`,
  frame: `${CDN}/frame.png`,
  frameHorizontal: `${CDN}/frame_horizontal.png`,
  frameSquare: `${CDN}/frame_squre.png`,
  logo: `${CDN}/Logo.png`,
  platform: `${CDN}/platform.png`,
  playerIdle: `${CDN}/player1.png`,
  slashReady: `${CDN}/player2.png`,
  slashStart: `${CDN}/player3.png`,
  slashMain: `${CDN}/player4.png`,
  slashFinish: `${CDN}/player5.png`,
} as const;

export const PLUM_BLOSSOM_SOUNDS = {
  bgm: `${CDN}/bgm.mp3`,
  slash: `${CDN}/slash.mp3`,
  upgrade: `${CDN}/upgrade.mp3`,
  perfect: `${CDN}/perfect.mp3`,
  fail: `${CDN}/fail.mp3`,
} as const;
