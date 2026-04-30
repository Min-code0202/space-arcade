import { useCallback, useEffect, useRef, useState } from "react";
import { AUDIO_DEFAULT, AUDIO_SETTINGS_KEY } from "../constants/gameConfig";
import mirrorBgmUrl from "../../assets/sounds/mirror.mp3";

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
  ambient: mirrorBgmUrl,
  round3: mirrorBgmUrl,
  result: mirrorBgmUrl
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

/**
 * HTMLAudioElement의 WebMediaPlayer 자원을 즉시 해제.
 * pause()만 하면 브라우저가 즉시 해제하지 않아 탭당 한도(약 75개)에 걸려
 * "Blocked attempt to create a WebMediaPlayer" 경고가 발생.
 * removeAttribute('src') + load()로 명시 해제.
 */
const releaseAudio = (audio: HTMLAudioElement): void => {
  try {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  } catch {
    /* noop */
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
      // 클론된 SFX는 일회성이므로 재생 종료/실패 시 즉시 해제하여 WebMediaPlayer 누적 방지
      const release = () => releaseAudio(instance);
      instance.addEventListener("ended", release, { once: true });
      instance.addEventListener("error", release, { once: true });
      const promise = instance.play();
      if (promise && typeof promise.catch === "function") {
        promise.catch(release);
      }
    },
    [getSfx, settings.muted, settings.sfxVolume]
  );

  const playBgm = useCallback(
    (key: BgmKey) => {
      if (typeof window === "undefined") return;
      if (currentBgmKey.current === key && bgmRef.current && !bgmRef.current.paused) return;
      if (bgmRef.current) {
        // 이전 BGM은 pause만 하면 WebMediaPlayer가 살아있으므로 명시 해제
        releaseAudio(bgmRef.current);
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
      releaseAudio(bgmRef.current);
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
    // 컴포넌트 언마운트 시 BGM과 SFX cache의 base 인스턴스까지 모두 해제하여
    // 다음 게임 마운트 시 WebMediaPlayer 한도 초과로 인한 전환 지연 방지
    if (bgmRef.current) {
      releaseAudio(bgmRef.current);
      bgmRef.current = null;
    }
    for (const audio of sfxCache.current.values()) {
      releaseAudio(audio);
    }
    sfxCache.current.clear();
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
