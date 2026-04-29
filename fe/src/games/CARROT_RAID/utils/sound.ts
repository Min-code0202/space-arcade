import type { SoundEffectName } from '../types/game';

export interface SoundPlayOptions {
  loop?: boolean;
  volume?: number;
  skipMs?: number;
}

export interface SoundPlayer {
  play: (effect: SoundEffectName, options?: SoundPlayOptions) => void;
  stop: (effect: SoundEffectName) => void;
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
    play(effect, options) {
      try {
        const audio = getAudio(effect);
        if (typeof options?.volume === 'number') {
          audio.volume = Math.min(1, Math.max(0, options.volume));
        }
        if (options?.loop) {
          audio.loop = true;
          if (audio.paused) {
            void audio.play().catch(() => {});
          }
        } else {
          const skipSeconds = Math.max(0, (options?.skipMs ?? 0) / 1000);
          audio.currentTime = skipSeconds;
          void audio.play().catch(() => {
            // Missing files or autoplay blocks should not break the game loop.
          });
        }
      } catch {
        // The game should keep running even when audio is unavailable.
      }
    },
    stop(effect) {
      const audio = audioCache.get(effect);
      if (!audio) {
        return;
      }
      audio.pause();
      audio.currentTime = 0;
    },
    stopAll() {
      audioCache.forEach((audio) => {
        audio.pause();
        audio.currentTime = 0;
      });
    },
  };
}
