import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import type { CSSProperties } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type {
  TypingStartPayload,
  TypingSubmitPayload,
  WordResult,
} from "../socket/types";
import { WORD_MOTIONS, type WordMotion } from "../constants";
import { MS_PER_BEAT, useBeatPhase, useKickOnBeat } from "../hooks/useBeatClock";
import { useRaveAudio } from "../hooks/useRaveAudio";
import {
  getServerClockOffset,
  isServerClockInitialized,
} from "../../../lib/serverClock";

interface GameScreenProps {
  roundData: TypingStartPayload;
  onSubmit: (payload: TypingSubmitPayload) => void;
  /** true면 설명(7초) 생략 — 2라운드부터 플레이만 바로 진행 */
  skipIntro?: boolean;
  /** 서버 TYPING_ROUND_CLOSE(playEnds) — 수신 시 즉시 SUBMIT(TYPING_END보다 항상 먼저 옴) */
  roundCloseStamp?: { tick: number; roundNumber: number } | null;
}

function countFullyMatchedWords(results: WordResult[]): number {
  let n = 0;
  for (const r of results) {
    if (r.original === r.typed) n++;
  }
  return n;
}

/** 라운드 종료 시각이 BE 값보다 앞서거나 깨진 경우 타이머가 즉시 발화해 전량 0 제출되는 것 방지 */
function clampPlayEndsAtMs(
  playStartsAtMs: number,
  playEndsAtMs: number,
  durationMs: number,
): number {
  const nominal = playStartsAtMs + durationMs;
  if (!Number.isFinite(playEndsAtMs) || playEndsAtMs <= playStartsAtMs) {
    return nominal;
  }
  if (playEndsAtMs < nominal - 500 || playEndsAtMs > nominal + 120_000) {
    return nominal;
  }
  return playEndsAtMs;
}

function buildPayload(
  results: WordResult[],
  hudMatchedFallback: number,
  verifiedMatchedFallback: number,
  roundNumber: number,
  _timeLeftSec: number,
  _serverElapsedMs: number,
  _durationCapMs: number,
  _hudCorrectKeyStrokes: number,
): TypingSubmitPayload {
  const matchedWordCount = Math.max(
    countFullyMatchedWords(results),
    Math.max(0, Math.floor(hudMatchedFallback)),
    Math.max(0, Math.floor(verifiedMatchedFallback)),
  );
  const score = matchedWordCount;
  return {
    score,
    accuracy: 0,
    elapsedMs: 0,
    combo: 0,
    correctCharCount: 0,
    matchedWordCount,
    roundNumber,
    /**
     * BE는 max(서버가 세는 results 일치 수, matchedWordCount)를 쓴다.
     * 대량 한글 results를 STOMP 본문에 실으면 프록시/직렬화에서 깨질 수 있어,
     * 지표는 클라이언트가 이미 계산한 matchedWordCount·score만 신뢰하고 results는 비운다.
     */
    results: [],
  };
}

function pickMotion(wordIndex: number): WordMotion {
  return WORD_MOTIONS[wordIndex % WORD_MOTIONS.length]!;
}

/** 목표 단어에 한글이 있으면(한국어 라운드) IME 영문 조합 등으로 접두가 안 맞아도 입력창은 비우지 않음 */
function wordHasHangul(s: string): boolean {
  return /[\uAC00-\uD7A3\u3131-\u3163]/.test(s);
}

function isAsciiPrintableOnly(s: string): boolean {
  return /^[\x20-\x7E]+$/.test(s);
}

/** 게임 규칙 안내 hold time. BE의 GO_SEQUENCE_SECONDS(4s)는 카운트다운(3.4s) + 작은 버퍼만
 *  허용하므로 별도 intro overlay는 0s로 — flowStarted 직후 바로 3,2,1,GO 카운트다운 시작.
 *  이전 7s는 BE play_start보다 7s 늦어 round 1 timer가 23s로 어긋나던 버그 원인.
 *  게임 규칙 안내는 WaitingForOthers 단계(scheduledStartAt 도달 전)에서 표시하는 게 이상적. */
const INTRO_HOLD_MS = 0;
/** BE MzTypingHandler.GO_SEQUENCE_SECONDS — 실제 타이핑 시작은 scheduledStartAt + 이 값(ms) */
const BE_PLAY_START_AFTER_SCHEDULED_MS = 4000;
const COUNTDOWN_STEP_MS = 850;
const COUNTDOWN_LABELS = ["3", "2", "1", "GO"] as const;
/**
 * 서버 TYPING_END 집계(playEnds + grace) 전에 STOMP가 도착하도록 끝나기 전에 제출.
 * serverNowMs 만 쓰면 OS 시계·드리프트로 늦게 끊길 수 있어 벽시계 앵커와 min(남은시간)으로 잡는다.
 */
const SUBMIT_BEFORE_PLAY_END_MS = 450;
/** 틱·부동소수 누락 방지 — 위 창과 함께 쓰는 최소 마진 */
const ROUND_END_EPSILON_MS = 8;
/** 전송 직후 전체 화면 '집계 중' 오버레이 최대 시간 — 이후 하단만 안내 */
const SUBMIT_FULLSCREEN_OVERLAY_MAX_MS = 380;

/** 스피커 리그 한쪽에 세우는 EQ 막대 개수 */
const SPEAKER_EQ_BAR_COUNT = 9;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function hashSeed(parts: (string | number)[]): number {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}

function seeded01(seed: number, salt: number): number {
  let t = (seed + salt * 374761393) >>> 0;
  t = Math.imul(t ^ (t >>> 13), 1274126177) >>> 0;
  return t / 0xffffffff;
}

/**
 * 단어는 inner 스테이지 % 좌표. 타이머·풀폭 프로그레스 바(상단 중앙)와 겹치지 않게
 * - 구역 자체를 좌/우·중하단 위주로 두고
 * - 샘플 후에도 상단+가운데 띠면 좌우로 밀어냄.
 */
const WORD_SAFE_ZONES: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [4, 26, 34, 58],
  [74, 96, 34, 58],
  [6, 28, 60, 90],
  [72, 94, 60, 90],
  [2, 18, 48, 78],
  [82, 98, 48, 78],
  [30, 48, 72, 96],
  [52, 70, 72, 96],
];

/** 풀폭 진행 바·타이머가 있는 상단 중앙 띠(대략) — 이 안이면 좌우 측면으로 이동 */
function nudgeAwayFromTopHud(
  leftPct: number,
  topPct: number,
  seed: number,
): { leftPct: number; topPct: number } {
  const inTopBand = topPct < 56;
  const inCenterH = leftPct > 30 && leftPct < 70;
  if (!(inTopBand && inCenterH)) {
    return { leftPct, topPct };
  }
  const goLeft = seeded01(seed, 91) < 0.5;
  if (goLeft) {
    return {
      leftPct: 6 + seeded01(seed, 92) * 22,
      topPct: Math.max(topPct, 38),
    };
  }
  return {
    leftPct: 74 + seeded01(seed, 93) * 22,
    topPct: Math.max(topPct, 38),
  };
}

/** 한 단어씩 표시 — matchId·라운드·인덱스로 구역+난수 고정 */
function wordStageAnchorStyle(
  wordIndex: number,
  roundNumber: number,
  matchId: string,
): CSSProperties {
  const seed = hashSeed([matchId, roundNumber, wordIndex]);
  const z = WORD_SAFE_ZONES[seed % WORD_SAFE_ZONES.length]!;
  const [l0, l1, t0, t1] = z;
  const u = seeded01(seed, 17);
  const v = seeded01(seed, 19);
  let leftPct = l0 + u * (l1 - l0);
  let topPct = t0 + v * (t1 - t0);
  const nudged = nudgeAwayFromTopHud(leftPct, topPct, seed);
  leftPct = nudged.leftPct;
  topPct = nudged.topPct;
  return {
    position: "absolute",
    left: `${leftPct.toFixed(2)}%`,
    top: `${topPct.toFixed(2)}%`,
    transform: "translate(-50%, -36%)",
    textAlign: "center",
    maxWidth: "min(88%, 22rem)",
  };
}

export function GameScreen({
  roundData,
  onSubmit,
  skipIntro = false,
  roundCloseStamp = null,
}: GameScreenProps) {
  const {
    matchId,
    roundNumber,
    words,
    serverNow,
    durationSeconds,
    scheduledStartAt,
    playStartsAtEpochMs,
    playEndsAtEpochMs,
  } = roundData;

  const durationMs = durationSeconds * 1000;

  // 글로벌 offset 우선 — STOMP 메시지 도착 시점에 캡처되어 chunk lazy load 지연이 빠진 정확한 값.
  // 미초기화 시(예: 첫 진입 직후 캐시 hydration만 된 경우) match.serverNow로 fallback.
  // localOffsetRef.current 의미: serverNowMs() = Date.now() - localOffsetRef.current
  // 즉 localOffsetRef = -globalOffset (부호 반전).
  const localOffsetRef = useRef(
    isServerClockInitialized()
      ? -getServerClockOffset()
      : Date.now() - serverNow,
  );
  const serverNowMs = useCallback(
    () => Date.now() - localOffsetRef.current,
    [],
  );

  // 새로고침 재합류 보존 키 — 매치+라운드 단위. 같은 라운드 진행 중 새로고침 시 진행도 복원.
  const persistKey = `mz:round:${matchId}:${roundNumber}`;

  // 새로고침 재합류 감지 — scheduledStartAt이 이미 한참 전이면 intro 7s 다시 안 본다.
  // (BE는 timer를 절대시각으로 anchor하지만 FE intro replay는 사용자 경험만 망침)
  // serverNowMs() = BE 시각 기준이라 FE 시계 skew 영향 없음.
  const isResync =
    typeof scheduledStartAt === "number" &&
    serverNowMs() > scheduledStartAt + 1500;

  const [introDone, setIntroDone] = useState(() => skipIntro || isResync);
  const [countdownLabel, setCountdownLabel] = useState<
    null | "3" | "2" | "1" | "GO"
  >(null);
  const [playActive, setPlayActive] = useState(false);
  const roundEndMsRef = useRef(0);
  /** GO 시점 벽시계 기준 플레이 종료 예상 시각 — serverNowMs 드리프트 시에도 제출이 너무 늦지 않게 */
  const roundEndWallClockMsRef = useRef(0);
  const playStartMsRef = useRef(0);
  const roundHardEndTimerRef = useRef<number | null>(null);
  const finalizeAtTimeoutRef = useRef<() => void>(() => {});

  const [input, setInput] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [badInput, setBadInput] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitHeavyOverlay, setSubmitHeavyOverlay] = useState(true);
  // 새로고침 재합류 — localStorage에 보존된 라운드 진행도 복원.
  // (matchId+roundNumber로 키를 끊어 라운드 종료 시점에 같은 라운드만 정리)
  const persistedProgress = (() => {
    try {
      const raw = localStorage.getItem(persistKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== "object") return null;
      const obj = parsed as Record<string, unknown>;
      const wi = typeof obj.wordIndex === "number" ? obj.wordIndex : 0;
      const matched =
        typeof obj.verifiedMatched === "number" ? obj.verifiedMatched : 0;
      const hud = typeof obj.hudMatched === "number" ? obj.hudMatched : 0;
      return { wi, matched, hud };
    } catch {
      return null;
    }
  })();
  const [wordIndex, setWordIndex] = useState(persistedProgress?.wi ?? 0);
  const [comboWords, setComboWords] = useState(0);
  const [keysTyped, setKeysTyped] = useState(0);
  /** 제출·서버 전송용 — HUD keysTyped와 동일 시점 값(클로저 stale 방지). */
  const keysTypedRef = useRef(0);
  useEffect(() => {
    keysTypedRef.current = keysTyped;
  }, [keysTyped]);
  /** resultsRef 변경 시 Words(완전 일치 단어 수) HUD 갱신 */
  const [resultsTick, setResultsTick] = useState(0);
  const [strobeMag, setStrobeMag] = useState(true);
  const [beatBurst, setBeatBurst] = useState(false);
  const [strobeKey, setStrobeKey] = useState(0);
  const [redPulse, setRedPulse] = useState(0);
  const [musicAnchor, setMusicAnchor] = useState(0);

  const currentWord = words[wordIndex] ?? "";
  const wordMotion = useMemo(() => pickMotion(wordIndex), [wordIndex]);
  const wordStartRef = useRef(Date.now());
  const inputElRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef(false);
  const resultsRef = useRef<WordResult[]>([]);
  /** Words HUD·제출 직전 백업 — resultsRef와 동기화해 타이밍 레이스 시 0 제출 완화 */
  const hudMatchedWordsRef = useRef(persistedProgress?.hud ?? 0);
  /**
   * 전체 일치로 단어를 넘길 때마다 advanceWord에서만 증가. resultsRef/stale 클로저와 무관하게
   * TYPING_SUBMIT의 matchedWordCount·score에 반영한다.
   */
  const verifiedMatchedWordCountRef = useRef(persistedProgress?.matched ?? 0);
  const inputValueRef = useRef(input);
  const composingRef = useRef(false);
  useEffect(() => {
    inputValueRef.current = input;
  }, [input]);

  useEffect(() => {
    if (!submitted) {
      setSubmitHeavyOverlay(true);
      return;
    }
    setSubmitHeavyOverlay(true);
    const id = window.setTimeout(() => {
      setSubmitHeavyOverlay(false);
    }, SUBMIT_FULLSCREEN_OVERLAY_MAX_MS);
    return () => window.clearTimeout(id);
  }, [submitted]);

  const onSubmitRef = useRef(onSubmit);
  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  const introWallStartRef = useRef(Date.now());
  useEffect(() => {
    introWallStartRef.current = Date.now();
  }, [roundNumber]);

  // [DEBUG] refresh 시간 직접 측정 — 매초 sessionStorage에 Date.now() 저장.
  // resync 진입 시 "마지막 저장 → 현재" 차이가 진짜 refresh 소요 시간.
  // 사용자 perception("1-2초 지났음")과 실제 측정 비교용.
  useEffect(() => {
    const id = window.setInterval(() => {
      try {
        sessionStorage.setItem("mz:lastAlive", String(Date.now()));
      } catch {
        // ignore
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    // 새 라운드/매치마다 글로벌 offset으로 갱신 — 메시지 도착 시점에 캡처된 정확한 값.
    // 미초기화 시 match.serverNow로 fallback.
    if (isServerClockInitialized()) {
      localOffsetRef.current = -getServerClockOffset();
    } else {
      localOffsetRef.current = Date.now() - serverNow;
    }
  }, [serverNow, roundNumber]);

  /** 1라운드: 안내 최소 시간 + 서버 scheduledStartAt 이후에만 카운트다운으로 진행 */
  useEffect(() => {
    if (skipIntro || isResync) {
      // 재합류는 안내 7s 건너뛰고 즉시 카운트다운으로 — 사용자 입력 시간 손실 방지.
      setIntroDone(true);
      return;
    }
    setIntroDone(false);
    let cancelled = false;
    const id = window.setInterval(() => {
      if (cancelled) return;
      const wallOk = Date.now() - introWallStartRef.current >= INTRO_HOLD_MS;
      const serverOk = serverNowMs() >= scheduledStartAt;
      if (wallOk && serverOk) {
        window.clearInterval(id);
        setIntroDone(true);
      }
    }, 100);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [roundNumber, skipIntro, scheduledStartAt, serverNowMs]);

  /**
   * 설명(intro)이 끝난 뒤에만 3·2·1·GO를 고정 박자로 진행하고, 그 다음 바로 입력 가능.
   * 플레이 구간 종료 시각은 BE `playEndsAtEpochMs`와 동일(없으면 scheduledStartAt+GO+duration).
   * GO 직후 `localOffsetRef`를 playStartsAt에 스냅해 타이머가 TYPING_END보다 느리게 남는 현상을 줄인다.
   */
  useEffect(() => {
    if (!introDone) return;
    let cancelled = false;
    setCountdownLabel(null);

    const run = async () => {
      if (!skipIntro && !isResync) {
        await sleep(260);
        if (cancelled) return;
      }

      const playStartsAtMs =
        typeof playStartsAtEpochMs === "number" &&
        Number.isFinite(playStartsAtEpochMs)
          ? Math.trunc(playStartsAtEpochMs)
          : scheduledStartAt + BE_PLAY_START_AFTER_SCHEDULED_MS;
      let playEndsAtMs =
        typeof playEndsAtEpochMs === "number" && Number.isFinite(playEndsAtEpochMs)
          ? Math.trunc(playEndsAtEpochMs)
          : playStartsAtMs + durationMs;
      playEndsAtMs = clampPlayEndsAtMs(playStartsAtMs, playEndsAtMs, durationMs);

      // 새로고침 재합류 — playStartsAtMs가 이미 과거. 카운트다운 3,2,1,GO(3.4s) 모두 스킵.
      // BE는 절대시각 anchor라 카운트다운 후 새로 30s 시작하면 BE 종료보다 늦어지거나 점수 0 제출됨.
      if (!isResync) {
        for (const label of COUNTDOWN_LABELS) {
          if (cancelled) return;
          setCountdownLabel(label);
          await sleep(COUNTDOWN_STEP_MS);
        }
        if (cancelled) return;
        setCountdownLabel(null);
      } else {
        setCountdownLabel(null);
      }

      if (cancelled) return;

      // 카운트다운 종료 시점에 글로벌 offset으로 재동기화 — intro 대기 동안 chunk 지연 등으로
      // 어긋났을 수 있는 localOffsetRef를 메시지 수신 시점 기준 정확한 값으로 다시 맞춤.
      // 이전엔 `Date.now() - playStartsAtMs` 식으로 wall clock을 BE의 playStartsAtMs와 강제
      // 일치시켰는데, mount 자체가 chunk 지연으로 늦어지면 offset이 chunk_delay 만큼 어긋났음
      // (round 1 timer가 BE 실제 잔여 시간보다 6-7초 더 많이 보이던 버그의 원인).
      // 재합류는 이미 useRef 초기화에서 글로벌 offset을 썼으므로 재스냅 불필요.
      if (!isResync && isServerClockInitialized()) {
        localOffsetRef.current = -getServerClockOffset();
      }
      playStartMsRef.current = playStartsAtMs;
      roundEndMsRef.current = playEndsAtMs;
      // wallEnd는 FE 시각 기준이어야 함 — playEndsAtMs는 BE 시각이므로 BE→FE 변환 필요.
      // Date.now() + (BE_end - BE_now) = FE_end (FE 시계가 BE보다 N초 앞/뒤여도 정확).
      // 이전엔 (playEndsAtMs - Date.now())로 BE/FE 시각 혼용해 wallRemaining이
      // localOffset만큼 어긋나 round 1 timer가 23s로 시작되던 버그 원인.
      roundEndWallClockMsRef.current =
        Date.now() + Math.max(0, playEndsAtMs - serverNowMs());
      setMusicAnchor(playStartsAtMs);
      setPlayActive(true);
      const initialTimeLeftSec = Math.max(0, (roundEndMsRef.current - serverNowMs()) / 1000);
      setTimeLeft(initialTimeLeftSec);
      wordStartRef.current = Date.now();

      // [DEBUG MZ resync 7s drop]
      // 사용자 주장 "1-2초 지났음" vs 데이터의 elapsed_play_ms 차이 검증용.
      // 핵심 지표: real_refresh_ms_estimate — F5 직전 매초 저장된 Date.now()와 현재의 차이.
      // 이게 사용자가 체감한 진짜 refresh 시간(±1초). 9초로 나오면 사용자 perception이 틀림,
      // 1-2초로 나오는데 elapsed_play_ms가 9초면 BE 어딘가에 hidden delay가 있다는 뜻.
      let real_refresh_ms_estimate: number | string = "no_prior_session";
      try {
        const lastAlive = sessionStorage.getItem("mz:lastAlive");
        if (lastAlive) {
          real_refresh_ms_estimate = Date.now() - Number(lastAlive);
        }
      } catch {
        real_refresh_ms_estimate = "read_error";
      }

      console.log("[MZ resync debug] playActive 진입", {
        roundNumber,
        isResync,
        skipIntro,
        timeLeft_표시될_초: initialTimeLeftSec.toFixed(2),
        elapsed_play_ms: serverNowMs() - playStartsAtMs,
        real_refresh_ms_estimate, // ★ 실제 refresh 시간 (1초 buffer 포함)
        real_refresh_의미: "F5 직전 마지막 1초 tick과 지금의 차이. 사용자 체감과 실측 비교용.",
        BE_payload_serverNow: serverNow,
        BE_payload_scheduledStartAt: scheduledStartAt,
        BE_payload_playStartsAtMs: playStartsAtMs,
        BE_payload_playEndsAtMs: playEndsAtMs,
        FE_Date_now: Date.now(),
        FE_serverNowMs: serverNowMs(),
        localOffsetRef_ms: localOffsetRef.current,
        introWallStartRef_ms_ago: Date.now() - introWallStartRef.current,
      });

      // 탭 백그라운드 등으로 50ms 인터벌이 멈출 때를 대비 — 플레이 시작 시점 기준으로 정확히 한 번만.
      if (roundHardEndTimerRef.current != null) {
        window.clearTimeout(roundHardEndTimerRef.current);
      }
      const endMs = playEndsAtMs;
      const wallDelay = Math.max(
        0,
        roundEndWallClockMsRef.current -
          Date.now() -
          SUBMIT_BEFORE_PLAY_END_MS,
      );
      const serverDelay = Math.max(
        0,
        endMs - serverNowMs() - SUBMIT_BEFORE_PLAY_END_MS,
      );
      const delayMs = Math.min(wallDelay, serverDelay);
      roundHardEndTimerRef.current = window.setTimeout(() => {
        roundHardEndTimerRef.current = null;
        if (cancelled || submitRef.current) return;
        finalizeAtTimeoutRef.current();
        if (!cancelled && !submitRef.current) {
          window.setTimeout(() => {
            if (cancelled || submitRef.current) return;
            finalizeAtTimeoutRef.current();
          }, 450);
        }
      }, delayMs);
    };

    void run();
    return () => {
      cancelled = true;
      if (roundHardEndTimerRef.current != null) {
        window.clearTimeout(roundHardEndTimerRef.current);
        roundHardEndTimerRef.current = null;
      }
    };
  }, [
    introDone,
    roundNumber,
    durationMs,
    scheduledStartAt,
    serverNowMs,
    skipIntro,
    playStartsAtEpochMs,
    playEndsAtEpochMs,
  ]);

  const handleFinalSubmit = useCallback(
    (timeLeftOnSubmit: number) => {
      if (submitRef.current) return;
      submitRef.current = true;
      setSubmitted(true);
      const serverElapsed = serverNowMs() - playStartMsRef.current;
      hudMatchedWordsRef.current = Math.max(
        hudMatchedWordsRef.current,
        countFullyMatchedWords(resultsRef.current),
      );
      verifiedMatchedWordCountRef.current = Math.max(
        verifiedMatchedWordCountRef.current,
        countFullyMatchedWords(resultsRef.current),
      );
      const payload = buildPayload(
        resultsRef.current,
        hudMatchedWordsRef.current,
        verifiedMatchedWordCountRef.current,
        roundNumber,
        timeLeftOnSubmit,
        serverElapsed,
        durationMs,
        keysTypedRef.current,
      );
      onSubmitRef.current(payload);
    },
    [durationMs, serverNowMs, roundNumber],
  );

  /** 미제출 단어·현재 입력까지 resultsRef에 채워 넣고 HUD 카운트 동기화 */
  const applyRoundEndPadding = useCallback(() => {
    const w = words;
    const out: WordResult[] = [...resultsRef.current];
    if (out.length >= w.length) return;
    const already = out.length;
    out.push({
      original: w[already]!,
      typed: inputValueRef.current,
      elapsedMs: Math.max(0, Date.now() - wordStartRef.current),
    });
    for (let i = already + 1; i < w.length; i++) {
      out.push({ original: w[i]!, typed: "", elapsedMs: 0 });
    }
    resultsRef.current = out;
    hudMatchedWordsRef.current = Math.max(
      hudMatchedWordsRef.current,
      countFullyMatchedWords(out),
    );
    verifiedMatchedWordCountRef.current = Math.max(
      verifiedMatchedWordCountRef.current,
      countFullyMatchedWords(out),
    );
    setResultsTick((x) => x + 1);
  }, [words]);

  const finalizeAtTimeout = useCallback(() => {
    if (submitRef.current) return;
    const start = playStartMsRef.current;
    const end = roundEndMsRef.current;
    const now = serverNowMs();
    if (!end || !start || end <= start) return;
    if (now < start) return;
    const MIN_MS_BEFORE_EMPTY_TIMEOUT_SUBMIT = 400;
    if (
      now - start < MIN_MS_BEFORE_EMPTY_TIMEOUT_SUBMIT &&
      resultsRef.current.length === 0 &&
      wordIndex === 0
    ) {
      return;
    }
    applyRoundEndPadding();
    handleFinalSubmit(0);
  }, [
    applyRoundEndPadding,
    handleFinalSubmit,
    serverNowMs,
    wordIndex,
  ]);

  /**
   * 다음 라운드 TYPING_START가 먼저 오면 key가 바뀌며 이 인스턴스가 언마운트된다.
   * 그때 타이머 기반 finalize가 아직 안 돌았으면 1라운드 TYPING_SUBMIT이 영원히 안 나감 → 플러시.
   */
  const flushSubmitOnUnmount = useCallback(() => {
    if (submitRef.current) return;
    const start = playStartMsRef.current;
    const end = roundEndMsRef.current;
    const now = serverNowMs();
    if (!end || !start || end <= start) return;
    if (now < start) return;
    applyRoundEndPadding();
    handleFinalSubmit(0);
  }, [applyRoundEndPadding, handleFinalSubmit, serverNowMs]);

  const flushSubmitOnUnmountRef = useRef(flushSubmitOnUnmount);
  flushSubmitOnUnmountRef.current = flushSubmitOnUnmount;

  useEffect(() => {
    return () => {
      flushSubmitOnUnmountRef.current();
    };
  }, []);

  /** 서버 playEnds 시점 TYPING_ROUND_CLOSE → 클라 로컬 타이머 전에 제출 */
  useEffect(() => {
    if (roundCloseStamp == null) return;
    if (roundCloseStamp.roundNumber !== roundNumber) return;
    if (submitRef.current || submitted) return;
    flushSubmitOnUnmountRef.current();
  }, [roundCloseStamp, roundNumber, submitted]);

  finalizeAtTimeoutRef.current = finalizeAtTimeout;

  useEffect(() => {
    if (!playActive || submitted) return;
    const id = window.setInterval(() => {
      const end = roundEndMsRef.current;
      if (!end) return;
      const wallEnd = roundEndWallClockMsRef.current;
      const serverRemaining = end - serverNowMs();
      const wallRemaining =
        wallEnd > 0 ? wallEnd - Date.now() : Number.POSITIVE_INFINITY;
      /** 느린 OS 시계에서도 너무 늦게 끊기지 않게 더 짧게 남은 쪽 기준 */
      const remainingMs = Math.min(serverRemaining, wallRemaining);
      const sec = Math.max(0, remainingMs / 1000);
      setTimeLeft(sec);
      if (remainingMs <= SUBMIT_BEFORE_PLAY_END_MS + ROUND_END_EPSILON_MS) {
        finalizeAtTimeout();
        if (submitRef.current) {
          window.clearInterval(id);
        }
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [playActive, submitted, finalizeAtTimeout, serverNowMs]);

  // 모든 단어를 먼저 끝낸 경우 라운드 종료를 기다리지 않고 즉시 제출한다.
  useEffect(() => {
    if (!playActive || submitted) return;
    if (words.length === 0) return;
    if (wordIndex < words.length) return;
    handleFinalSubmit(Math.max(0, timeLeft));
  }, [playActive, submitted, words.length, wordIndex, handleFinalSubmit, timeLeft]);

  const beatPhase = useBeatPhase(
    serverNowMs,
    musicAnchor,
    playActive && !submitted && musicAnchor > 0,
  );

  const {
    resume,
    playHiHatClick,
    playWordComplete,
    playBuzzer,
  } = useRaveAudio(
    serverNowMs,
    musicAnchor,
    playActive && !submitted && musicAnchor > 0,
  );

  const onKickVisual = useCallback(() => {
    setBeatBurst(true);
    window.setTimeout(() => setBeatBurst(false), 80);
    setStrobeMag((m) => !m);
    setStrobeKey((k) => k + 1);
  }, []);

  useKickOnBeat(
    serverNowMs,
    musicAnchor,
    playActive && !submitted && musicAnchor > 0,
    onKickVisual,
  );

  useEffect(() => {
    if (!playActive || submitted) return;
    if (words.length > 0 && wordIndex >= words.length) return;
    const id = window.setInterval(() => {
      inputElRef.current?.focus({ preventScroll: true });
    }, 400);
    return () => window.clearInterval(id);
  }, [playActive, submitted, wordIndex, words.length]);

  // 새로고침 복원 시 resultsRef는 비어있지만 hudMatchedWordsRef/verifiedMatchedWordCountRef는
  // localStorage에서 복원되므로, HUD가 0으로 깜빡이지 않게 max로 표시.
  const matchedWordHud = useMemo(
    () =>
      Math.max(
        countFullyMatchedWords(resultsRef.current),
        hudMatchedWordsRef.current,
        verifiedMatchedWordCountRef.current,
      ),
    [resultsTick],
  );

  // 진행도 보존 — 변경 시마다 localStorage 갱신. 라운드 끝나면 cleanup.
  useEffect(() => {
    if (submitted) {
      try {
        localStorage.removeItem(persistKey);
      } catch {
        // silent
      }
      return;
    }
    if (wordIndex === 0 && verifiedMatchedWordCountRef.current === 0) return;
    try {
      localStorage.setItem(
        persistKey,
        JSON.stringify({
          wordIndex,
          verifiedMatched: verifiedMatchedWordCountRef.current,
          hudMatched: hudMatchedWordsRef.current,
        }),
      );
    } catch {
      // silent
    }
  }, [persistKey, wordIndex, resultsTick, submitted]);

  const pushWordResult = useCallback(
    (typed: string) => {
      const original = words[wordIndex]!;
      const elapsedMs = Math.max(0, Date.now() - wordStartRef.current);
      resultsRef.current = [...resultsRef.current, { original, typed, elapsedMs }];
      hudMatchedWordsRef.current = Math.max(
        hudMatchedWordsRef.current,
        countFullyMatchedWords(resultsRef.current),
      );
      setResultsTick((x) => x + 1);
    },
    [words, wordIndex],
  );

  const advanceWord = useCallback(
    (typed: string) => {
      void resume();
      verifiedMatchedWordCountRef.current += 1;
      const nextStreak = comboWords + 1;
      playWordComplete(nextStreak);
      pushWordResult(typed);
      setComboWords(nextStreak);
      setInput("");
      if (wordIndex >= words.length - 1) {
        setWordIndex(words.length);
        wordStartRef.current = Date.now();
        return;
      }
      setWordIndex((i) => i + 1);
      wordStartRef.current = Date.now();
    },
    [
      wordIndex,
      words.length,
      pushWordResult,
      serverNowMs,
      comboWords,
      playWordComplete,
      resume,
    ],
  );

  const onTypo = useCallback(() => {
    void resume();
    playBuzzer();
    setComboWords(0);
    setBadInput(true);
    setRedPulse((n) => n + 1);
    window.setTimeout(() => setBadInput(false), 320);
  }, [playBuzzer, resume]);

  const flushCommittedInput = useCallback(
    (val: string) => {
      if (!playActive || submitted) return;
      const w = currentWord;
      if (!w) {
        setInput(val);
        return;
      }
      const prevLen = inputValueRef.current.length;

      if (val === w) {
        advanceWord(val);
        return;
      }

      if (val.length > 0 && !w.startsWith(val)) {
        if (wordHasHangul(w) && isAsciiPrintableOnly(val)) {
          setInput(val);
          return;
        }
        // 오타가 나도 입력을 지우지 않고 유지 (백스페이스로 직접 수정)
        const wasValidPrefix = w.startsWith(inputValueRef.current);
        if (wasValidPrefix) onTypo();
        setInput(val);
        return;
      }

      if (val.length > prevLen) {
        const idx = val.length - 1;
        if (val[idx] === w[idx]) {
          setKeysTyped((k) => {
            const n = k + 1;
            keysTypedRef.current = n;
            return n;
          });
          playHiHatClick();
        }
      }

      setInput(val);
    },
    [
      playActive,
      submitted,
      currentWord,
      advanceWord,
      onTypo,
      playHiHatClick,
    ],
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!playActive || submitted) return;
    void resume();
    const val = e.target.value;
    const ne = e.nativeEvent as InputEvent;
    if (composingRef.current || ne.isComposing) {
      setInput(val);
      return;
    }
    flushCommittedInput(val);
  };

  const playElapsedMs =
    playActive && playStartMsRef.current > 0
      ? Math.max(0, serverNowMs() - playStartMsRef.current)
      : 0;
  /** 남은 시간 비율 — 오른쪽 고정·왼쪽으로 줄어드는 타이머 바용 */
  const remainingProgress = submitted
    ? 0
    : playActive && durationMs > 0
      ? Math.max(0, Math.min(1, (timeLeft * 1000) / durationMs))
      : 1;
  const kpm =
    playElapsedMs > 2000
      ? Math.round((keysTyped * 60000) / playElapsedMs)
      : 0;

  const beatIdx =
    playActive && musicAnchor > 0
      ? Math.floor(
          Math.max(0, serverNowMs() - musicAnchor) / MS_PER_BEAT,
        ) % 4
      : 0;

  const dangerTime = playActive && timeLeft <= 10;
  const timeDisplaySec =
    playActive && !submitted
      ? Math.max(0, Math.floor(timeLeft))
      : null;
  const waitingRoundEnd =
    playActive &&
    !submitted &&
    words.length > 0 &&
    wordIndex >= words.length;

  const wordStageStyle = useMemo(
    () => wordStageAnchorStyle(wordIndex, roundNumber, matchId),
    [wordIndex, roundNumber, matchId],
  );

  const pulseScale =
    wordMotion === "PULSE_BEAT"
      ? 1 + 0.22 * Math.sin(beatPhase * Math.PI * 2)
      : 1;

  const motionClassFor = (wm: WordMotion) =>
    wm === "SPIN_360"
      ? "mz-word-fx-spin"
      : wm === "WOBBLE"
        ? "mz-word-fx-wobble"
        : wm === "SIDE_SLIDE"
          ? "mz-word-fx-side"
          : wm === "VERT_BOUNCE"
            ? "mz-word-fx-vert"
            : wm === "GHOST_FADE"
              ? "mz-word-fx-ghost"
              : wm === "SHRINK_GROW"
                ? "mz-word-fx-shrink"
                : "";

  const wordMotionClass =
    wordMotion === "PULSE_BEAT" ? "" : motionClassFor(wordMotion);

  const renderWordInner = () => {
    if (wordMotion === "LETTER_DANCE") {
      return (
        <span className="mz-letter-dance mz-ko-word">
          {currentWord.split("").map((ch, i) => {
            const isSpace = ch === " ";
            return (
              <span
                key={`${i}-${isSpace ? "sp" : ch}`}
                className={isSpace ? "mz-letter-space" : undefined}
              >
                {isSpace ? "\u00A0" : ch}
              </span>
            );
          })}
        </span>
      );
    }
    /** VERT_BOUNCE + 공백: 세로 열(오→왼)로 쪼개고, 띄어쓰기만큼 열 사이 간격 */
    if (wordMotion === "VERT_BOUNCE" && /\s/.test(currentWord)) {
      const parts = currentWord.split(/(\s+)/);
      return (
        <span className="mz-vert-cols">
          {parts.map((part, i) => {
            if (/^\s+$/.test(part)) {
              const n = part.length;
              return (
                <span
                  key={`sp-${i}`}
                  className="mz-vert-col-spacer"
                  style={{ width: `max(0.3em, ${n * 0.38}em)` }}
                  aria-hidden
                />
              );
            }
            if (!part) return null;
            return (
              <span key={`col-${i}`} className="mz-vert-col mz-ko-word">
                {part}
              </span>
            );
          })}
        </span>
      );
    }
    return <span className="mz-ko-word">{currentWord}</span>;
  };

  const renderSpeakerEqStrip = (side: "L" | "R", strip: "in" | "out") =>
    Array.from({ length: SPEAKER_EQ_BAR_COUNT }, (_, i) => {
      const phase = strip === "out" ? i : SPEAKER_EQ_BAR_COUNT - 1 - i;
      const baseDur = 0.34 + (phase % 6) * 0.052;
      const dur = beatBurst ? Math.max(0.2, baseDur * 0.55) : baseDur;
      const delayMs =
        side === "L"
          ? (strip === "out" ? i * 42 : phase * 55) + (strip === "in" ? 80 : 0)
          : (strip === "out" ? phase * 48 : i * 51) + (strip === "in" ? 60 : 0);
      return (
        <div
          key={`${side}-${strip}-${i}`}
          className="mz-eq-bar"
          style={{
            animationDuration: `${dur}s`,
            animationDelay: `${delayMs}ms`,
          }}
        />
      );
    });

  return (
    <div className="relative h-full w-full overflow-hidden text-white">
      <div className="mz-club-bg">
        <div className="mz-club-conic" />
        <div className="mz-club-conic mz-club-conic--rev" />
      </div>
      <div className="mz-club-crt" />
      <div className="mz-club-vignette" />
      <div
        className={`mz-club-eq-rig mz-club-eq-rig--l ${
          beatBurst ? "mz-club-eq-rig--kick" : ""
        }`}
        aria-hidden
      >
        <div className="mz-eq-strip">{renderSpeakerEqStrip("L", "out")}</div>
        <div className="mz-eq-strip">{renderSpeakerEqStrip("L", "in")}</div>
      </div>
      <div
        className={`mz-club-eq-rig mz-club-eq-rig--r ${
          beatBurst ? "mz-club-eq-rig--kick" : ""
        }`}
        aria-hidden
      >
        <div className="mz-eq-strip">{renderSpeakerEqStrip("R", "in")}</div>
        <div className="mz-eq-strip">{renderSpeakerEqStrip("R", "out")}</div>
      </div>
      <div className={`mz-beat-burst ${beatBurst ? "mz-beat-burst--on" : ""}`} />
      <AnimatePresence initial={false}>
        {strobeKey > 0 && (
          <motion.div
            key={strobeKey}
            className={`mz-strobe ${strobeMag ? "mz-strobe--m" : "mz-strobe--c"}`}
            initial={{ opacity: 0.18 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {redPulse > 0 && (
          <motion.div
            key={redPulse}
            className="mz-red-pulse"
            initial={{ opacity: 0.9 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.45 }}
          />
        )}
      </AnimatePresence>

      <header className="absolute top-0 left-0 right-0 z-20 px-3 pt-3 pb-1 flex flex-col gap-2">
        <div className="flex justify-center items-baseline gap-1 mz-font-mono">
          <span
            className={`tabular-nums text-4xl md:text-5xl font-black tracking-tight ${
              dangerTime ? "text-red-400 [text-shadow:0_0_14px_rgba(255,60,60,0.55)]" : "text-white"
            }`}
          >
            {timeDisplaySec !== null ? timeDisplaySec : "—"}
          </span>
          {timeDisplaySec !== null && (
            <span className="text-sm md:text-base text-white/50 font-bold pb-1">
              초
            </span>
          )}
        </div>

        <div
          className="relative h-3.5 md:h-4 rounded-full overflow-hidden bg-black/50 ring-1 ring-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(remainingProgress * 100)}
          aria-label="남은 라운드 시간(오른쪽이 전체, 왼쪽으로 줄어듦)"
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white/[0.07]"
            style={{ width: `${Math.max(0, 100 - remainingProgress * 100)}%` }}
            aria-hidden
          />
          <motion.div
            className="absolute inset-y-0 right-0 z-[1] rounded-full"
            style={{
              width: `${remainingProgress * 100}%`,
              background: dangerTime
                ? "linear-gradient(270deg,#ff2b2b 0%,#FF1F8F 100%)"
                : "linear-gradient(270deg,#1AFFFF 0%,#FF1F8F 50%,#c4006e 100%)",
              boxShadow:
                remainingProgress > 0.05
                  ? "0 0 18px color-mix(in srgb, #FF1F8F 60%, transparent), inset 0 0 0 1px rgba(255,255,255,0.12)"
                  : "none",
            }}
            transition={{ duration: 0.04, ease: "linear" }}
          />
        </div>

        <div className="flex justify-center gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`mz-dot-beat ${beatIdx === i ? "mz-dot-beat--hot" : ""}`}
            />
          ))}
        </div>
      </header>

      {/* 헤더(큰 타이머+풀폭 바+도트)는 기기별로 9rem 초과할 수 있어 여유 크게 둠 */}
      <div className="pointer-events-none absolute inset-x-0 top-[11rem] md:top-[11.5rem] bottom-44 z-10 px-3 md:px-4">
        <div
          className="relative h-full w-full min-h-0 pt-3"
          style={{ containerType: "size" }}
        >
          {introDone && (
            <div style={wordStageStyle} className="text-center">
              <motion.div
                key={`${wordIndex}-${wordMotion}`}
                className="inline-block"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 22 }}
              >
                <div
                  className={`inline-block text-2xl md:text-3xl leading-tight px-2 py-1 ${wordMotionClass}`}
                  style={{
                    transform:
                      wordMotion === "PULSE_BEAT"
                        ? `scale(${pulseScale})`
                        : undefined,
                  }}
                >
                  {currentWord ? renderWordInner() : null}
                </div>
              </motion.div>
            </div>
          )}
        </div>
      </div>

      <footer className="absolute bottom-0 left-0 right-0 z-30 px-4 pb-4 pt-2 bg-gradient-to-t from-black/80 to-transparent">
        {waitingRoundEnd && (
          <p className="text-center text-[11px] mz-font-mono text-[#1AFFFF]/85 mb-2 tracking-wide">
            모든 단어 입력 완료 · 라운드 종료까지 대기 중입니다
          </p>
        )}
        <div className="flex justify-between items-end mz-hud-pill text-[11px] text-white/70 uppercase mb-2 px-0.5">
          <div>
            <span className="text-[#1AFFFF]/90">KPM</span>
            <span className="ml-2 text-white tabular-nums text-sm">
              {kpm}
            </span>
          </div>
          <div className="text-right">
            <span className="text-[#1AFFFF]/90 uppercase">Words</span>
            <span className="ml-2 text-white tabular-nums text-sm">
              {matchedWordHud}/{words.length}
            </span>
          </div>
        </div>
        <motion.div
          className={badInput ? "mz-shake" : ""}
          animate={badInput ? { x: [0, -6, 6, 0] } : {}}
        >
          <input
            ref={inputElRef}
            type="text"
            inputMode="text"
            enterKeyHint="done"
            value={input}
            onChange={handleInputChange}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={(e) => {
              composingRef.current = false;
              if (!playActive || submitted) return;
              void resume();
              flushCommittedInput(e.currentTarget.value);
            }}
            disabled={submitted || !playActive || waitingRoundEnd}
            className={`w-full rounded-xl px-4 py-4 text-center text-2xl mz-font-mono bg-[#0F081A]/90 text-white placeholder:text-white/25 ${
              badInput ? "mz-input-neon--bad" : "mz-input-neon"
            } disabled:opacity-50`}
            placeholder={
              waitingRoundEnd
                ? "라운드 종료 대기…"
                : playActive
                  ? "타이핑…"
                  : "대기"
            }
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </motion.div>
      </footer>

      <AnimatePresence>
        {!introDone && (
          <motion.div
            key="mz-intro"
            className="absolute inset-0 z-[38] flex flex-col items-center justify-center gap-5 bg-black/70 px-6 text-center backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <p className="text-[#1AFFFF] text-xs mz-font-mono uppercase tracking-[0.35em]">
              MZ Typing
            </p>
            <h2 className="text-xl md:text-2xl font-black text-white leading-snug">
              단어를 정확히 입력하세요
            </h2>
            <div className="text-sm md:text-base text-white/65 max-w-md leading-relaxed space-y-2">
              <p>화면에 보이는 단어를 순서대로 타이핑합니다.</p>
              <p>최대한 많이, 정확하게 치는 것이 목표입니다</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {countdownLabel && (
          <motion.div
            key={countdownLabel}
            className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.span
              className="mz-countdown-num"
              initial={{ scale: 0.2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.2, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 18 }}
            >
              {countdownLabel}
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>

      {dangerTime && playActive && !submitted && (
        <div
          className="pointer-events-none absolute inset-0 z-[19] animate-pulse"
          style={{
            boxShadow: "inset 0 0 120px rgba(255,50,50,0.18)",
          }}
        />
      )}

      {submitted && submitHeavyOverlay && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
          <div className="w-[min(92%,28rem)] rounded-2xl border border-[#1AFFFF]/35 bg-[#12081f]/92 px-6 py-6 text-center shadow-[0_0_30px_rgba(26,255,255,0.14)]">
            <p className="mz-typing-on-air-badge inline-block mb-3">SYNC</p>
            <h3 className="text-xl md:text-2xl font-black text-white tracking-tight">
              전송 완료
            </h3>
            <p className="mt-2 text-sm text-[#1AFFFF]/85 mz-font-mono tracking-wide">
              결과 집계 중...
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="h-2.5 w-2.5 rounded-full bg-[#1AFFFF]"
                  animate={{ opacity: [0.25, 1, 0.25], scale: [0.85, 1.12, 0.85] }}
                  transition={{
                    duration: 0.85,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: i * 0.14,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
      {submitted && !submitHeavyOverlay && (
        <div className="pointer-events-none absolute bottom-24 inset-x-0 z-40 flex justify-center px-4">
          <p className="rounded-full border border-[#1AFFFF]/25 bg-black/40 px-4 py-2 text-xs mz-font-mono tracking-wide text-[#1AFFFF]/90 backdrop-blur-sm">
            순위 불러오는 중…
          </p>
        </div>
      )}
    </div>
  );
}
