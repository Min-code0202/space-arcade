import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type GamePhase,
  type InputFeedback,
  MEMORIZE_DURATION_MS,
  INPUT_DURATION_MS,
  PROGRESS_THROTTLE_MS,
} from '../types';
import { buildAnswerSet, normalizeWord } from '../utils/normalize';
import { useServerSyncedTimer } from './useServerSyncedTimer';

interface UseWordMemoryGameParams {
  words: string[];
  serverStartAt: number;
  onProgress: (score: number) => void;
  onComplete: (result: { score: number; detail: string; correctWords: string[] }) => void;
  /** BE serverNow 기반 wall-clock 보정 함수. 미지정 시 Date.now() 사용. */
  getServerTime?: () => number;
}

interface UseWordMemoryGameReturn {
  phase: GamePhase;
  remainingMs: number;           // 현재 단계에서 남은 시간 (ms)
  correctWords: string[];        // 맞힌 단어 목록 (입력 순서대로)
  feedback: InputFeedback;       // 방금 입력한 결과 (correct/wrong/duplicate)
  submitWord: (raw: string) => void;
}

/**
 * 단어 외우기 게임 핵심 로직
 *
 * [상태 머신]
 *   MEMORIZE (0 ~ 30s)  : 암기 단계, 입력 불가
 *   INPUT    (30 ~ 90s) : 입력 단계
 *   DONE     (90s~)     : 종료
 *
 * [정답 판정 O(1) 보장]
 *   answerSet: 정답 단어를 정규화해서 Set에 저장 → 매 입력마다 has() 한 번
 *   correctSet: 이미 맞힌 단어를 기억 → 중복 입력 O(1)로 걸러냄
 *
 * [onProgress throttle]
 *   정답 맞출 때마다 호출하면 타자 빠른 사람은 초당 5~10회 전송 → 네트워크 낭비
 *   200ms 윈도우로 throttle해서 "최신 점수"만 보냄 (trailing edge)
 */
export function useWordMemoryGame(
  params: UseWordMemoryGameParams,
): UseWordMemoryGameReturn {
  const { words, serverStartAt, onProgress, onComplete, getServerTime } = params;

  // --- 정답 데이터 구조 (한 번만 계산) ---
  const answerSet = useMemo(() => buildAnswerSet(words), [words]);

  // 새로고침 재합류 대비 — 같은 매치(serverStartAt 동일) 동안 맞힌 단어 목록을 localStorage에 보존.
  // BE의 onProgress가 점수를 덮어쓰는 구조라 FE가 0으로 새로 시작하면 BE 점수까지 0으로 깎이는 버그가 있어,
  // mount 시 localStorage에서 복원해 점수/리스트 둘 다 정확히 재현.
  const persistKey = `wm:correct:${serverStartAt}`;

  // --- 상태 ---
  const [correctWords, setCorrectWords] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(persistKey);
      if (!saved) return [];
      const parsed = JSON.parse(saved) as unknown;
      // 배열이고 모두 string이면 사용, 아니면 무시
      if (Array.isArray(parsed) && parsed.every((w) => typeof w === 'string')) {
        return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });
  const [feedback, setFeedback] = useState<InputFeedback>(null);
  // correctSet: correctWords와 동기화되는 Set. 중복 체크 O(1) 전용.
  //   왜 useState 아닌 useRef? 렌더 트리거 필요 없고, 조회만 필요함.
  // 초기값을 localStorage에서 복원한 correctWords로 채워서 중복 입력 방지.
  const correctSetRef = useRef<Set<string>>(new Set(correctWords));

  // correctWords 변경 시 localStorage에 보존 (매치 끝나면 cleanup useEffect에서 삭제).
  useEffect(() => {
    if (correctWords.length === 0) return;
    try {
      localStorage.setItem(persistKey, JSON.stringify(correctWords));
    } catch {
      // 용량 초과/접근 불가 등 silent
    }
  }, [correctWords, persistKey]);

  // --- 타이머 ---
  const totalDuration = MEMORIZE_DURATION_MS + INPUT_DURATION_MS;
  const elapsedMs = useServerSyncedTimer(serverStartAt, totalDuration, getServerTime);

  // --- 현재 단계 계산 (파생 상태) ---
  const phase: GamePhase = useMemo(() => {
    if (elapsedMs < MEMORIZE_DURATION_MS) return 'MEMORIZE';
    if (elapsedMs < totalDuration) return 'INPUT';
    return 'DONE';
  }, [elapsedMs, totalDuration]);

  const remainingMs = useMemo(() => {
    if (phase === 'MEMORIZE') return MEMORIZE_DURATION_MS - elapsedMs;
    if (phase === 'INPUT') return totalDuration - elapsedMs;
    return 0;
  }, [phase, elapsedMs, totalDuration]);

  // --- onProgress throttle ---
  //   마지막 전송 시각을 ref로 기억. 200ms 이내면 pending에만 쌓고,
  //   timeout으로 trailing edge에 한 번 더 보장.
  const lastSentAtRef = useRef(0);
  const pendingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sendProgress = useCallback(
    (score: number) => {
      const now = Date.now();
      const sinceLast = now - lastSentAtRef.current;

      if (sinceLast >= PROGRESS_THROTTLE_MS) {
        lastSentAtRef.current = now;
        onProgress(score);
      } else {
        // trailing: 창이 닫히기 직전 마지막 값 보장
        if (pendingTimeoutRef.current) clearTimeout(pendingTimeoutRef.current);
        pendingTimeoutRef.current = setTimeout(() => {
          lastSentAtRef.current = Date.now();
          onProgress(score);
        }, PROGRESS_THROTTLE_MS - sinceLast);
      }
    },
    [onProgress],
  );

  // --- 입력 제출 ---
  const submitWord = useCallback(
    (raw: string) => {
      // 입력 단계가 아니면 무시 (방어적 코드)
      if (phase !== 'INPUT') return;

      const normalized = normalizeWord(raw);
      if (normalized.length === 0) return;

      // 1. 중복 체크 (Set 조회 O(1))
      if (correctSetRef.current.has(normalized)) {
        setFeedback({ kind: 'duplicate', word: raw });
        return;
      }

      // 2. 정답 체크 (Set 조회 O(1))
      if (answerSet.has(normalized)) {
        correctSetRef.current.add(normalized);
        setCorrectWords((prev) => [...prev, normalized]);
        sendProgress(correctSetRef.current.size);
        setFeedback({ kind: 'correct', word: normalized });
      } else {
        setFeedback({ kind: 'wrong', word: raw });
      }
    },
    [phase, answerSet, sendProgress],
  );

  // --- 피드백 자동 소멸 (800ms 후) ---
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 800);
    return () => clearTimeout(t);
  }, [feedback]);

  // 새로고침 재합류 시 — localStorage에서 복원된 correctWords가 있으면 mount 직후
  // BE에도 동일한 score를 한 번 전송해 BE 점수가 0으로 깎이는 걸 방지.
  // (BE의 onProgress가 누적이 아니라 덮어쓰기 구조라 FE 0 → BE 0이 되는 문제 회피)
  const initialSyncRef = useRef(false);
  useEffect(() => {
    if (initialSyncRef.current) return;
    initialSyncRef.current = true;
    if (correctWords.length > 0) {
      onProgress(correctWords.length);
    }
    // 의도적으로 빈 deps — mount 직후 1회만 동기화. 이후엔 submitWord가 알아서 진행.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- 게임 종료 처리 ---
  //   중복 호출 방지: DONE 진입 시 정확히 한 번만 onComplete 호출
  const completedRef = useRef(false);
  useEffect(() => {
    if (phase !== 'DONE' || completedRef.current) return;
    completedRef.current = true;

    // throttle pending 있으면 취소 (최종 결과가 진행도보다 먼저 가면 안 됨)
    if (pendingTimeoutRef.current) {
      clearTimeout(pendingTimeoutRef.current);
      pendingTimeoutRef.current = null;
    }

    const finalScore = correctSetRef.current.size;
    onComplete({
      score: finalScore,
      detail: `${finalScore}개 단어 정답`,
      // 서버 검증용 — Shell 어댑터가 SUBMIT envelope으로 송신
      correctWords: Array.from(correctSetRef.current),
    });

    // 매치 종료 — localStorage 보존본 정리. 다음 매치는 다른 serverStartAt → 다른 키.
    try {
      localStorage.removeItem(persistKey);
    } catch {
      // silent
    }
  }, [phase, onComplete, persistKey]);

  // --- 언마운트 정리 ---
  useEffect(() => {
    return () => {
      if (pendingTimeoutRef.current) clearTimeout(pendingTimeoutRef.current);
    };
  }, []);

  return {
    phase,
    remainingMs,
    correctWords,
    feedback,
    submitWord,
  };
}