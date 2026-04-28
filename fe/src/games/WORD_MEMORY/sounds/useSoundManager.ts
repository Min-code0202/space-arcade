import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SOUND_CATALOG, type SoundKey } from './catalog';

/**
 * 저수준 사운드 매니저.
 *
 * [책임]
 *   - 사운드 로드 (HTMLAudioElement)
 *   - 풀링 (라운드로빈)
 *   - 재생/정지/음소거
 *   - 마스터 볼륨
 *
 * [책임 아닌 것]
 *   - 게임 로직 (phase 변화 감지 등) → useWordMemorySounds에서 처리
 *
 * [자동재생 정책 + 재시도]
 *   브라우저는 사용자 제스처 없이 audio.play()를 거부 (NotAllowedError).
 *   거부되면 키를 보류 큐에 넣고, 첫 사용자 인터랙션(pointerdown/keydown)에 일괄 재시도.
 *   - 프로덕션: 호스트 "시작" 클릭이 사용자 제스처라 첫 play부터 통과 → 큐 빔
 *   - dev 단독 진입: URL만 치고 들어오면 첫 play 차단 → 큐 보관 → 화면 어디 클릭하면 BGM 합류
 *   - BGM(loop)은 페이드인으로 자연스럽게 합류, SFX는 즉시 재생
 *
 * [음소거 영속화]
 *   localStorage에 저장. 다음 게임 진입 시에도 음소거 상태 유지.
 *   key: 'wm:muted'
 */

const MUTED_STORAGE_KEY = 'wm:muted';

interface UseSoundManagerReturn {
  isMuted: boolean;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  /** 사운드 1회 재생. 풀링되어 있으면 라운드로빈 */
  play: (key: SoundKey) => void;
  /** 사운드 정지 (BGM 등 루프 사운드용) */
  stop: (key: SoundKey) => void;
  /** 모든 사운드 정지 (게임 종료 시) */
  stopAll: () => void;
}

export function useSoundManager(): UseSoundManagerReturn {
  // --- 음소거 상태 ---
  const [isMuted, setIsMutedState] = useState<boolean>(() => {
    // SSR 안전장치
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // --- 사운드 풀 (key별 Audio 인스턴스 배열 + 라운드로빈 인덱스) ---
  //   useMemo가 아닌 useRef인 이유: 인스턴스 자체가 변경되어도 리렌더 트리거할 필요 없음
  const poolsRef = useRef<Map<SoundKey, HTMLAudioElement[]>>(new Map());
  const cursorRef = useRef<Map<SoundKey, number>>(new Map());

  // 자동재생 정책 위반으로 재생 실패한 키 보관. 첫 사용자 인터랙션에 일괄 재시도.
  const pendingRetryRef = useRef<Set<SoundKey>>(new Set());

  // --- 초기 로드 ---
  useEffect(() => {
    const pools = poolsRef.current;
    const cursors = cursorRef.current;

    // 카탈로그 순회하며 풀 생성
    (Object.keys(SOUND_CATALOG) as SoundKey[]).forEach((key) => {
      const def = SOUND_CATALOG[key];
      const size = def.poolSize ?? 1;
      const instances: HTMLAudioElement[] = [];

      for (let i = 0; i < size; i++) {
        const audio = new Audio(def.src);
        audio.volume = def.volume;
        audio.loop = def.loop ?? false;
        // preload="auto"로 첫 재생 지연 최소화
        audio.preload = 'auto';
        instances.push(audio);
      }
      pools.set(key, instances);
      cursors.set(key, 0);
    });

    // 언마운트 시 모든 사운드 정지 + 메모리 해제
    return () => {
      pools.forEach((instances) => {
        instances.forEach((audio) => {
          audio.pause();
          audio.src = ''; // 참조 끊어서 GC 유도
        });
      });
      pools.clear();
      cursors.clear();
    };
  }, []);

  // --- 음소거 변경 시 모든 인스턴스에 반영 ---
  useEffect(() => {
    poolsRef.current.forEach((instances) => {
      instances.forEach((audio) => {
        audio.muted = isMuted;
      });
    });
  }, [isMuted]);

  // --- 음소거 setter (localStorage 동기화) ---
  const setMuted = useCallback((muted: boolean) => {
    setIsMutedState(muted);
    try {
      localStorage.setItem(MUTED_STORAGE_KEY, String(muted));
    } catch {
      // 스토리지 접근 거부되어도 런타임 음소거는 작동
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted(!isMuted);
  }, [isMuted, setMuted]);

  // --- 재생 (옵션: fadeInMs - 0이 아니면 BGM에 한해 점진적 페이드인) ---
  const play = useCallback((key: SoundKey, fadeInMs: number = 0) => {
    const pool = poolsRef.current.get(key);
    if (!pool || pool.length === 0) return;
    const def = SOUND_CATALOG[key];

    // 라운드로빈으로 다음 인스턴스 선택
    const cursor = cursorRef.current.get(key) ?? 0;
    const audio = pool[cursor];
    cursorRef.current.set(key, (cursor + 1) % pool.length);

    // 이전 재생을 0초로 되감기 (풀링이라도 같은 인스턴스 재사용 시 필요)
    //   루프 사운드(BGM)는 currentTime 리셋하면 끊겨 버리므로 이미 재생 중이면 skip
    if (audio.loop && !audio.paused) return;

    // mp3 앞 leading silence 있으면 startAtSec만큼 건너뛰고 재생
    audio.currentTime = def.startAtSec ?? 0;

    // 페이드인 사용 시: 0에서 시작해 점진적 ramp. (재시도 시 BGM 합류용)
    const useFade = fadeInMs > 0 && def.loop;
    if (useFade) {
      audio.volume = 0;
    } else {
      audio.volume = def.volume;
    }

    audio.play().then(() => {
      if (!useFade) return;
      const targetVol = def.volume;
      const start = performance.now();
      const ramp = (now: number) => {
        const t = Math.min(1, (now - start) / fadeInMs);
        audio.volume = targetVol * t;
        if (t < 1) requestAnimationFrame(ramp);
      };
      requestAnimationFrame(ramp);
    }).catch((err: Error) => {
      // 자동재생 정책 위반 — 큐에 보관, 첫 인터랙션 때 재시도.
      // 그 외 에러(NotSupportedError 등)는 무시.
      if (err?.name === 'NotAllowedError') {
        pendingRetryRef.current.add(key);
      }
    });
  }, []);

  // --- play의 최신 참조 (listener 콜백에서 안전하게 호출) ---
  //   render 중 ref.current 직접 할당은 React 규칙 위반 → useEffect로 동기화.
  const playRef = useRef(play);
  useEffect(() => {
    playRef.current = play;
  }, [play]);

  // --- 자동재생 차단 → 첫 사용자 인터랙션 시 보류 큐 일괄 재시도 ---
  //   pointerdown(마우스/터치/펜) + keydown으로 거의 모든 인터랙션 커버.
  //   { once: true }로 한 번만 발화하고 자동 제거.
  useEffect(() => {
    const onFirstInteraction = () => {
      const pending = pendingRetryRef.current;
      if (pending.size === 0) return;
      pending.forEach((key) => {
        const def = SOUND_CATALOG[key];
        // BGM(loop)은 0.5초 페이드인으로 부드럽게 합류
        playRef.current(key, def?.loop ? 500 : 0);
      });
      pending.clear();
    };
    document.addEventListener('pointerdown', onFirstInteraction, { once: true });
    document.addEventListener('keydown', onFirstInteraction, { once: true });
    return () => {
      document.removeEventListener('pointerdown', onFirstInteraction);
      document.removeEventListener('keydown', onFirstInteraction);
    };
  }, []);

  // --- 정지 ---
  const stop = useCallback((key: SoundKey) => {
    const pool = poolsRef.current.get(key);
    if (!pool) return;
    pool.forEach((audio) => {
      audio.pause();
      audio.currentTime = 0;
    });
  }, []);

  const stopAll = useCallback(() => {
    poolsRef.current.forEach((pool) => {
      pool.forEach((audio) => {
        audio.pause();
        audio.currentTime = 0;
      });
    });
  }, []);

  // --- 반환 객체 메모이제이션 ---
  //   useCallback들 덕분에 의존성만 안 바뀌면 객체 자체도 안정
  return useMemo(
    () => ({ isMuted, toggleMute, setMuted, play, stop, stopAll }),
    [isMuted, toggleMute, setMuted, play, stop, stopAll],
  );
}