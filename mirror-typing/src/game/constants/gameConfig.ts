export const GAME_CONFIG = {
  feedbackMs: 360,
  tickMs: 40,
  reactionMs: 640,
  scoreFloatMs: 1000,
  scoreBase: 10,
  scoreTimeWeight: 10,
  perfectBonus: 5,
  perfectThreshold: 0.85,
  timeBonusThreshold: 0.5,
  chapterIntroMs: 2000,
  comboTiers: [
    { min: 3, multiplier: 1.2 },
    { min: 5, multiplier: 1.5 },
    { min: 7, multiplier: 2.0 }
  ]
} as const;

export const AUDIO_SETTINGS_KEY = "mirror-typing:audio-settings";

export const AUDIO_DEFAULT = {
  bgmVolume: 0.4,
  sfxVolume: 0.6,
  muted: false
} as const;
