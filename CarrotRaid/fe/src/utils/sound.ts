import type { SoundEffectName } from '../types/game';

export interface SoundPlayer {
  play: (effect: SoundEffectName) => void;
  stopAll: () => void;
}

export function createSoundPlayer(
  soundMap: Record<SoundEffectName, string>,
): SoundPlayer {
  const audioCache = new Map<SoundEffectName, HTMLAudioElement>();

  function getAudio(effect: SoundEffectName): HTMLAudioElement {
    const cached = audioCache.get(effect);
    if (cached) {
      return cached;
    }

    const audio = new Audio(soundMap[effect]);
    audio.preload = 'auto';
    audioCache.set(effect, audio);

    return audio;
  }

  return {
    play(effect) {
      try {
        const audio = getAudio(effect);
        audio.currentTime = 0;
        void audio.play().catch(() => {
          // Missing files or autoplay blocks should not break the game loop.
        });
      } catch {
        // The game should keep running even when audio is unavailable.
      }
    },
    stopAll() {
      audioCache.forEach((audio) => {
        audio.pause();
        audio.currentTime = 0;
      });
    },
  };
}
