import background from "./assets/background.png";
import backgroundWebp from "./assets/background.webp";
import frame from "./assets/frame.png";
import frameHorizontal from "./assets/frame_horizontal.png";
import frameSquare from "./assets/frame_squre.png";
import logo from "./assets/Logo.png";
import platform from "./assets/platform.png";
import player1 from "./assets/player1.png";
import player2 from "./assets/player2.png";
import player3 from "./assets/player3.png";
import player4 from "./assets/player4.png";
import player5 from "./assets/player5.png";
import bgmSrc from "./assets/bgm.mp3";
import slashSrc from "./assets/slash.mp3";
import upgradeSrc from "./assets/upgrade.mp3";
import perfectSrc from "./assets/perfect.mp3";
import failSrc from "./assets/fail.mp3";

export const PLUM_BLOSSOM_ASSETS = {
  background,
  backgroundWebp,
  frame,
  frameHorizontal,
  frameSquare,
  logo,
  platform,
  playerIdle: player1,
  slashReady: player2,
  slashStart: player3,
  slashMain: player4,
  slashFinish: player5,
} as const;

export const PLUM_BLOSSOM_SOUNDS = {
  bgm: bgmSrc,
  slash: slashSrc,
  upgrade: upgradeSrc,
  perfect: perfectSrc,
  fail: failSrc,
} as const;
