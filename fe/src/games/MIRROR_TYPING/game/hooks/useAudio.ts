import { useCallback, useEffect, useRef, useState } from "react";
import { AUDIO_DEFAULT, AUDIO_SETTINGS_KEY } from "../constants/gameConfig";

export type SfxKey =
  | "keystroke"
  | "correct"
  | "wrong"
  | "perfect"
  | "combo-break"
  | "round-transition"
  | "result-win"
  | "result-lose";

export type BgmKey = "ambient" | "round3" | "result";

export type AudioSettings = {
  bgmVolume: number;
  sfxVolume: number;
  muted: boolean;
};

const SFX_SRC: Record<SfxKey, string> = {
  keystroke: "/audio/sfx-keystroke.mp3",
  correct: "/audio/sfx-correct.mp3",
  wrong: "/audio/sfx-wrong.mp3",
  perfect: "/audio/sfx-perfect.mp3",
  "combo-break": "/audio/sfx-combo-break.mp3",
  "round-transition": "/audio/sfx-round-transition.mp3",
  "result-win": "/audio/sfx-result-win.mp3",
  "result-lose": "/audio/sfx-result-lose.mp3"
};

const BGM_SRC: Record<BgmKey, string> = {
  ambient: "/assets/mirror-typing/sounds/mirror.mp3",
  round3: "/assets/mirror-typing/sounds/mirror.mp3",
  result: "/assets/mirror-typing/sounds/mirror.mp3"
};

const readSettings = (): AudioSettings => {
  if (typeof window === "undefined") return { ...AUDIO_DEFAULT };
  try {
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return { ...AUDIO_DEFAULT };
    const parsed = JSON.parse(raw);
    return {
      bgmVolume: typeof parsed.bgmVolume === "number" ? parsed.bgmVolume : AUDIO_DEFAULT.bgmVolume,
      sfxVolume: typeof parsed.sfxVolume === "number" ? parsed.sfxVolume : AUDIO_DEFAULT.sfxVolume,
      muted: Boolean(parsed.muted)
    };
  } catch {
    return { ...AUDIO_DEFAULT };
  }
};

const writeSettings = (settings: AudioSettings): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* noop */
  }
};

const safePlay = (audio: HTMLAudioElement): void => {
  const promise = audio.play();
  if (promise && typeof promise.catch === "function") {
    promise.catch(() => {
      /* autoplay block or missing file — ignore */
    });
  }
};

export function useAudio() {
  const [settings, setSettings] = useState<AudioSettings>(() => readSettings());
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const currentBgmKey = useRef<BgmKey | null>(null);
  const sfxCache = useRef<Map<SfxKey, HTMLAudioElement>>(new Map());

  useEffect(() => {
    writeSettings(settings);
    if (bgmRef.current) {
      bgmRef.current.volume = settings.muted ? 0 : settings.bgmVolume;
    }
  }, [settings]);

  const getSfx = useCallback((key: SfxKey): HTMLAudioElement | null => {
    if (typeof window === "undefined") return null;
    let audio = sfxCache.current.get(key);
    if (!audio) {
      audio = new Audio(SFX_SRC[key]);
      audio.preload = "auto";
      sfxCache.current.set(key, audio);
    }
    return audio;
  }, []);

  const playSfx = useCallback(
    (key: SfxKey, options?: { pitch?: number; volumeScale?: number }) => {
      if (settings.muted) return;
      const base = getSfx(key);
      if (!base) return;
      const instance = base.cloneNode(true) as HTMLAudioElement;
      instance.volume = Math.min(1, settings.sfxVolume * (options?.volumeScale ?? 1));
      if (options?.pitch && typeof (instance as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch === "boolean") {
        try {
          instance.playbackRate = options.pitch;
        } catch {
          /* noop */
        }
      }
      safePlay(instance);
    },
    [getSfx, settings.muted, settings.sfxVolume]
  );

  const playBgm = useCallback(
    (key: BgmKey) => {
      if (typeof window === "undefined") return;
      if (currentBgmKey.current === key && bgmRef.current && !bgmRef.current.paused) return;
      if (bgmRef.current) {
        bgmRef.current.pause();
        bgmRef.current.currentTime = 0;
      }
      const audio = new Audio(BGM_SRC[key]);
      audio.loop = true;
      audio.volume = settings.muted ? 0 : settings.bgmVolume;
      bgmRef.current = audio;
      currentBgmKey.current = key;
      safePlay(audio);
    },
    [settings.bgmVolume, settings.muted]
  );

  const stopBgm = useCallback(() => {
    if (bgmRef.current) {
      bgmRef.current.pause();
      bgmRef.current.currentTime = 0;
      bgmRef.current = null;
      currentBgmKey.current = null;
    }
  }, []);

  const setBgmVolume = useCallback((value: number) => {
    setSettings((prev) => ({ ...prev, bgmVolume: Math.max(0, Math.min(1, value)) }));
  }, []);

  const setSfxVolume = useCallback((value: number) => {
    setSettings((prev) => ({ ...prev, sfxVolume: Math.max(0, Math.min(1, value)) }));
  }, []);

  const toggleMute = useCallback(() => {
    setSettings((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  useEffect(() => () => {
    if (bgmRef.current) {
      bgmRef.current.pause();
      bgmRef.current = null;
    }
  }, []);

  return {
    settings,
    playSfx,
    playBgm,
    stopBgm,
    setBgmVolume,
    setSfxVolume,
    toggleMute
  };
}
