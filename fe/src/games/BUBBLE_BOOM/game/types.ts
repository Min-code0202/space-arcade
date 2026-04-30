export type Bubble = {
  number: number;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  wobbleSeed: number;
  isDecoy: boolean;
  speedMultiplier: number;
  isPopped: boolean;
  poppedAt: number;
};

export type FloatingScore = {
  id: number;
  x: number;
  y: number;
  value: string;
  color: string;
  createdAt: number;
  ttl: number;
};

export type ComboPopup = {
  id: number;
  x: number;
  y: number;
  combo: number;
  createdAt: number;
  ttl: number;
};

export type MissPopup = {
  id: number;
  x: number;
  y: number;
  text: string;
  createdAt: number;
  ttl: number;
};

export type MissCross = {
  id: number;
  x: number;
  y: number;
  createdAt: number;
  ttl: number;
  rotation: number;
  size: number;
};

export type MissSmoke = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  createdAt: number;
  ttl: number;
};

export type RoundConfig = {
  timeLimitSec: number;
  targetCount: number;
  speed: number;
  wobble: number;
  penaltyMs: number;
  shuffleEverySec: number;
  decoyRange?: [number, number];
  fastRange?: [number, number];
};

export type NpcSpeaker = "left" | "right";

export type OverlayState = {
  visible: boolean;
  title: string;
  text: string;
  button: string;
  kind: "default" | "tutorial" | "result";
};

export type TutorialPage = {
  title: string;
  text: string;
  side: NpcSpeaker;
  line: string;
};

export type NpcLines = {
  guideStart: string[];
  roundStart: string[];
  progress: string[];
  good: string[];
  comboHigh: string[];
  bad: string[];
  decoyHit: string[];
  round2Entry: string[];
  round2Pressure: string[];
  fastCatch: string[];
  tsunamiWarning: string[];
  tsunamiAfter: string[];
  tension: string[];
  roundClear: string[];
  endSuccess: string[];
  endFail: string[];
  idleLeft: string;
  idleRight: string;
};

export type GameState = {
  started: boolean;
  running: boolean;
  roundIdx: number;
  bubbles: Bubble[];
  hoveredBubbleNumber: number | null;
  nextNumber: number;
  popped: number;
  score: number;
  remainMs: number;
  penaltyUntil: number;
  shakeUntil: number;
  roundStartMs: number;
  lastShuffleAt: number;
  correctStreak: number;
  npcCooldownUntil: number;
  bgScroll: number;
  fgScroll: number;
  tsunamiPendingUntil: number;
  tsunamiUntil: number;
  hazardLockUntil: number;
  round2NextModifierAt: number;
  round2DecoyTarget: number;
  round2FastNumbers: number[];
  round2FastSpeedByNumber: Record<number, number>;
  floatingScores: FloatingScore[];
  comboPopups: ComboPopup[];
  missPopups: MissPopup[];
  missSmokes: MissSmoke[];
  tsunamiPopupUntil: number;
  tsunamiPopupText: "TSUNAMI!" | "WAVE!" | "";
  missFlashUntil: number;
  missShakeUntil: number;
  floatingId: number;
  /** 라운드의 모든 버블을 다 터뜨린 상태 — true여도 라운드 종료 안 하고 timer 만료까지 대기 (다른 참가자 동시 진행). */
  cleared: boolean;
};
