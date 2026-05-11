import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "drawing:muted";

/**
 * BGM 재생/음소거 hook.
 *
 * 다른 게임 (MIRROR_TYPING/PLAGUE_APOTHECARY)의 패턴을 단순화:
 *   - HTMLAudioElement를 ref로 1개 관리 (loop, volume).
 *   - 자동 재생 차단(브라우저 정책) 시 첫 사용자 인터랙션을 한 번만 감지해서 resume.
 *   - 음소거 상태는 localStorage에 저장 (게임 재진입 시 유지).
 *   - 언마운트 시 WebMediaPlayer 명시 해제 (탭당 한도 회피).
 *
 * 반환:
 *   - muted: 현재 음소거 상태
 *   - toggleMute: 토글 함수 (MuteToggle 버튼에 연결)
 */
export interface UseBgmOpts {
  src: string;
  /** 0~1. muted=false일 때 적용. */
  volume?: number;
}

export function useBgm({ src, volume = 0.35 }: UseBgmOpts) {
  const [muted, setMuted] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(STORAGE_KEY) === "true";
  });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // mount 시 1회 — HTMLAudioElement 생성 + play 시도.
  // 자동 재생 차단되면 첫 사용자 인터랙션 시점에 retry.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const audio = new Audio(src);
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = mutedRef.current ? 0 : volume;
    audioRef.current = audio;

    let attached = false;
    const tryPlay = (): void => {
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          // 자동 재생 차단 — 첫 사용자 인터랙션 시 재시도 1회만.
          if (attached) return;
          attached = true;
          const resume = () => {
            audio.play().catch(() => {
              /* 그래도 실패 — 포기 */
            });
            window.removeEventListener("pointerdown", resume);
            window.removeEventListener("keydown", resume);
          };
          window.addEventListener("pointerdown", resume, { once: true });
          window.addEventListener("keydown", resume, { once: true });
        });
      }
    };
    tryPlay();

    return () => {
      // WebMediaPlayer 명시 해제 — pause만으론 탭 한도(~75) 누적.
      try {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      } catch {
        /* noop */
      }
      audioRef.current = null;
    };
  }, [src, volume]);

  // muted 변경 시 volume 즉시 반영.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : volume;
  }, [muted, volume]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        /* private mode 등 — 무시 */
      }
      return next;
    });
  }, []);

  return { muted, toggleMute };
}
