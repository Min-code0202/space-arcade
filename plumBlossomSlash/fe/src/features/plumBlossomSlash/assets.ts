import background from "../../assets/background.png";
import frame from "../../assets/frame.png";
import frameHorizontal from "../../assets/frame_horizontal.png";
import frameSquare from "../../assets/frame_squre.png";
import frameVertical from "../../assets/frame_vertical.png";
import logo from "../../assets/Logo.png";
import platform from "../../assets/platform.png";
import player1 from "../../assets/player1.png";
import player2 from "../../assets/player2.png";
import player3 from "../../assets/player3.png";
import player4 from "../../assets/player4.png";
import player5 from "../../assets/player5.png";

export const PLUM_BLOSSOM_ASSETS = {
  background,
  frame,
  frameHorizontal,
  frameSquare,
  frameVertical,
  logo,
  platform,
  playerIdle: player1,
  slashReady: player2,
  slashStart: player3,
  slashMain: player4,
  slashFinish: player5,
} as const;
