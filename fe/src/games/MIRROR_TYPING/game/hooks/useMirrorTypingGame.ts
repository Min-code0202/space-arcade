import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BUTLER_DIALOG } from "../constants/butlerDialog";
import { GAME_CONFIG } from "../constants/gameConfig";
import { createRoundSet, TOTAL_QUESTIONS_ALL_ROUNDS, TOTAL_ROUNDS } from "../data/rounds";
import { useButlerNpc } from "../hooks/useButlerNpc";
import type {
  FeedbackState,
  GamePhase,
  GameResult,
  InputMatchState,
  RoundData,
  RoundNumber,
  ScoreBreakdown,
  WordPattern
} from "../types";
import { createSeededRandom, getKstMinuteSeed, pickOneWithRng } from "../utils/random";
import { getExpectedInput } from "../utils/rules";
import { calculateScoreBreakdown, getComboMultiplier } from "../utils/scoring";

type LastGainRecord = ScoreBreakdown & { key: number };

export function useMirrorTypingGame() {
  const [sessionSeed, setSessionSeed] = useState<number>(() => getKstMinuteSeed());
  const [roundSet, setRoundSet] = useState<RoundData[]>(() => createRoundSet(getKstMinuteSeed()));
  const [gamePhase, setGamePhase] = useState<GamePhase>("start");
  const [currentRound, setCurrentRound] = useState<RoundNumber>(1);
  const [score, setScore] = useState(0);
  const [roundScores, setRoundScores] = useState<[number, number, number]>([0, 0, 0]);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [perfectCount, setPerfectCount] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [currentWord, setCurrentWord] = useState("");
  const [currentPattern, setCurrentPattern] = useState<WordPattern>("with-reflection");
  const [userInput, setUserInput] = useState("");
  const [feedbackState, setFeedbackState] = useState<FeedbackState>("idle");
  const [wordPosition, setWordPosition] = useState(100);
  const [timeLeftRatio, setTimeLeftRatio] = useState(1);
  const [isWordSettled, setIsWordSettled] = useState(false);
  const [isIntro, setIsIntro] = useState(true);
  const [lastGain, setLastGain] = useState<LastGainRecord | null>(null);
  const [comboBreakFlash, setComboBreakFlash] = useState(0);

  const {
    isNPCVisible,
    npcMessage,
    npcType,
    npcReaction,
    npcDialogCycle,
    scoreGainFlash,
    setIsNPCVisible,
    setNpcType,
    setNpcMessage,
    setNpcReaction,
    setScoreGainFlash,
    clearTransientTimers,
    showNPC,
    triggerReaction,
    triggerScoreGainFlash,
    resetNpcState
  } = useButlerNpc();

  const startedAtRef = useRef<number>(0);
  const lockRef = useRef(false);
  // 새로고침 재합류 후 추가 점수 획득 차단 — 같은 게임을 두 번 플레이해 점수 뻥튀기 방지.
  const scoreLockedRef = useRef(false);
  // 같은 단어에서 fail 처리(콤보 break, sad 메시지)는 한 번만 — 오답을 여러 번 눌러도
  // sad 메시지 도배되지 않게 하고, 시간 만료 시 중복 호출도 방지.
  const failedRef = useRef(false);
  const rngRef = useRef(createSeededRandom(sessionSeed));
  const gainKeyRef = useRef(0);

  const roundData = roundSet[currentRound - 1];
  const totalQuestions = roundData.questions.length;
  const remainQuestions = Math.max(0, totalQuestions - currentQuestionIndex);
  const currentQuestion = useMemo(
    () => roundData.questions[currentQuestionIndex],
    [roundData.questions, currentQuestionIndex]
  );
  const currentGimmick = currentQuestion?.gimmick ?? "none";
  const currentRoundData = roundData;

  const expectedInput = useMemo(
    () => (currentQuestion ? getExpectedInput(currentRound, currentQuestion.word, currentQuestion.pattern) : ""),
    [currentQuestion, currentRound]
  );

  const inputMatchState = useMemo<InputMatchState>(() => {
    if (userInput.length === 0) return "idle";
    return expectedInput.startsWith(userInput) ? "match" : "mismatch";
  }, [expectedInput, userInput]);

  const comboMultiplier = useMemo(() => getComboMultiplier(combo), [combo]);

  const resetLiveRoundState = useCallback(() => {
    setCurrentWord("");
    setCurrentPattern("with-reflection");
    setUserInput("");
    setFeedbackState("idle");
    setWordPosition(100);
    setTimeLeftRatio(1);
    setIsWordSettled(false);
    setNpcReaction("idle");
    setScoreGainFlash(null);
    lockRef.current = false;
  }, [setNpcReaction, setScoreGainFlash]);

  const moveNext = useCallback(() => {
    setCurrentQuestionIndex((prev) => {
      const next = prev + 1;
      if (next < roundData.questions.length) return next;

      if (currentRound < TOTAL_ROUNDS) {
        setGamePhase("round-clear");
        const nextRound = (currentRound + 1) as RoundNumber;
        const chapterDialog = BUTLER_DIALOG.chapters[nextRound as 1 | 2 | 3] ?? BUTLER_DIALOG.round2;
        showNPC("round", chapterDialog);
      } else {
        setGamePhase("result");
        setIsNPCVisible(false);
      }
      return prev;
    });
  }, [currentRound, roundData.questions.length, setIsNPCVisible, showNPC]);

  const calcRemainingTimeRatio = useCallback((): number => {
    const elapsed = performance.now() - startedAtRef.current;
    const progress = Math.min(1, Math.max(0, elapsed / roundData.speedMs));
    return 1 - progress;
  }, [roundData.speedMs]);

  const handleCorrectAnswer = useCallback(() => {
    const remainingTime = calcRemainingTimeRatio();
    setCombo((prevCombo) => {
      const next = prevCombo + 1;
      setMaxCombo((prevMax) => (next > prevMax ? next : prevMax));
      const breakdown = calculateScoreBreakdown(remainingTime, next);
      // 재합류 후 점수 잠금 — 같은 게임 두 번 플레이로 점수 뻥튀기 방지.
      // 콤보/maxCombo는 계속 추적해서 최종 결과에는 반영.
      const lockGain = scoreLockedRef.current;
      if (!lockGain) setScore((prev) => prev + breakdown.total);
      setRoundScores((prev) => {
        if (lockGain) return prev;
        const copy: [number, number, number] = [...prev];
        copy[currentRound - 1] += breakdown.total;
        return copy;
      });
      triggerScoreGainFlash(breakdown.total);
      gainKeyRef.current += 1;
      setLastGain({ ...breakdown, key: gainKeyRef.current });
      if (breakdown.isPerfect) setPerfectCount((prev) => prev + 1);

      const pool =
        remainingTime <= 0.1
          ? BUTLER_DIALOG.close
          : breakdown.isPerfect
            ? BUTLER_DIALOG.perfect
            : next >= 5 && next % 2 === 1
              ? BUTLER_DIALOG.combo
              : BUTLER_DIALOG.success;
      const message = pickOneWithRng([...pool], rngRef.current) ?? BUTLER_DIALOG.success[0];
      showNPC("hint", message);
      triggerReaction("happy");
      return next;
    });
  }, [calcRemainingTimeRatio, currentRound, showNPC, triggerReaction, triggerScoreGainFlash]);

  const handleFailedAnswer = useCallback(() => {
    setCombo((prevCombo) => {
      if (prevCombo >= 3) {
        setComboBreakFlash((prev) => prev + 1);
        const msg = pickOneWithRng([...BUTLER_DIALOG.comboBreak], rngRef.current) ?? BUTLER_DIALOG.comboBreak[0];
        showNPC("hint", msg);
      } else {
        showNPC("hint", pickOneWithRng([...BUTLER_DIALOG.fail], rngRef.current) ?? BUTLER_DIALOG.fail[0]);
      }
      return 0;
    });
    triggerReaction("sad");
  }, [showNPC, triggerReaction]);

  const startNextRound = useCallback(() => {
    if (gamePhase !== "round-clear") return;
    clearTransientTimers();
    setCurrentRound((prev) => Math.min(TOTAL_ROUNDS, prev + 1) as RoundNumber);
    setCurrentQuestionIndex(0);
    resetLiveRoundState();
    setNpcType("hint");
    setIsNPCVisible(true);
    setGamePhase("playing");
  }, [clearTransientTimers, gamePhase, resetLiveRoundState, setIsNPCVisible, setNpcType]);

  // 정답: 입력 lock + 단어 settled 처리 후 다음 단어까지 대기 (모든 클라가 자연 만료에서 동시 전환).
  // 오답: lock하지 않아 같은 단어에 재입력 가능. 단, 콤보 break/fail은 즉시 발동 (failedRef로 단어당 1회).
  //       이미 fail 처리된 단어에선 정답을 맞혀도 점수는 받지만 콤보는 0부터 다시 시작.
  const judgeAnswer = useCallback(
    (inputValue: string) => {
      if (!currentQuestion || gamePhase !== "playing" || lockRef.current) return;

      const normalizedInput = inputValue.trim();
      const isCorrect = normalizedInput === expectedInput;

      setFeedbackState(isCorrect ? "correct" : "wrong");
      setUserInput("");

      if (isCorrect) {
        lockRef.current = true;
        setIsWordSettled(true);
        handleCorrectAnswer();
      } else if (!failedRef.current) {
        // 이 단어에서 처음 발생한 오답에서만 콤보 break + sad 메시지.
        failedRef.current = true;
        handleFailedAnswer();
      }

      // 피드백 색상은 잠깐 표시 후 idle 복귀.
      window.setTimeout(() => {
        setFeedbackState("idle");
      }, GAME_CONFIG.feedbackMs);
    },
    [currentQuestion, expectedInput, gamePhase, handleCorrectAnswer, handleFailedAnswer]
  );

  const startGame = useCallback(() => {
    const nextSeed = getKstMinuteSeed();
    const nextRng = createSeededRandom(nextSeed);
    clearTransientTimers();
    rngRef.current = nextRng;
    setSessionSeed(nextSeed);
    setIsIntro(false);
    setIsNPCVisible(false);
    setGamePhase("playing");
    setCurrentRound(1);
    setRoundSet(createRoundSet(nextSeed));
    setScore(0);
    setRoundScores([0, 0, 0]);
    setCombo(0);
    setMaxCombo(0);
    setPerfectCount(0);
    setLastGain(null);
    setComboBreakFlash(0);
    setCurrentQuestionIndex(0);
    resetLiveRoundState();
    showNPC("hint", BUTLER_DIALOG.start);
  }, [clearTransientTimers, resetLiveRoundState, setIsNPCVisible, showNPC]);

  const beginPlay = useCallback(() => {
    setGamePhase((prev) => (prev === "chapter-intro" ? "playing" : prev));
  }, []);

  // 새로고침 재합류 — startGame()은 시드를 새로 만들어 라운드 데이터가 달라지므로
  // 호출하지 않고, 보존된 상태를 단일 batch로 직접 적용. startGame과 동일한 phase 전환
  // 효과 + 보존된 score/round/qIndex 정확히 복원.
  // savedAt 부터 지난 시간만큼 currentQuestionIndex/round를 자동 advance해서 다른 사용자와 진행도 동기화.
  // 이후 점수 획득은 잠가서 같은 게임 두 번 플레이로 인한 뻥튀기 방지.
  const resyncToSavedState = useCallback(
    (saved: {
      score?: number;
      maxCombo?: number;
      perfectCount?: number;
      roundScores?: [number, number, number];
      currentRound?: RoundNumber;
      currentQuestionIndex?: number;
      sessionSeed?: number;
      savedAt?: number;
    }, getServerTime?: () => number) => {
      clearTransientTimers();
      const nowFn = getServerTime ?? Date.now;

      const seedToUse =
        typeof saved.sessionSeed === "number" && saved.sessionSeed > 0
          ? saved.sessionSeed
          : getKstMinuteSeed();
      const restoredRoundSet = createRoundSet(seedToUse);

      setSessionSeed(seedToUse);
      rngRef.current = createSeededRandom(seedToUse);
      setRoundSet(restoredRoundSet);

      setIsIntro(false);
      setIsNPCVisible(false);
      setGamePhase("playing");

      let advanceRound: RoundNumber =
        typeof saved.currentRound === "number" &&
        saved.currentRound >= 1 &&
        saved.currentRound <= TOTAL_ROUNDS
          ? (saved.currentRound as RoundNumber)
          : 1;
      let advanceQ =
        typeof saved.currentQuestionIndex === "number" &&
        saved.currentQuestionIndex > 0
          ? saved.currentQuestionIndex
          : 0;

      // 경과 시간만큼 질문/라운드를 advance해서 진행도 동기화.
      if (typeof saved.savedAt === "number" && saved.savedAt > 0) {
        let elapsedMs = Math.max(0, nowFn() - saved.savedAt);
        while (elapsedMs > 0) {
          const roundData = restoredRoundSet[advanceRound - 1];
          if (!roundData) break;
          const remainingQs = roundData.questions.length - advanceQ;
          const remainingRoundMs = remainingQs * roundData.speedMs;
          if (elapsedMs >= remainingRoundMs) {
            elapsedMs -= remainingRoundMs;
            if (advanceRound >= TOTAL_ROUNDS) {
              advanceQ = roundData.questions.length - 1;
              break;
            }
            advanceRound = (advanceRound + 1) as RoundNumber;
            advanceQ = 0;
            // 라운드 사이의 ChapterIntro 3s 도 차감.
            elapsedMs = Math.max(0, elapsedMs - 3000);
          } else {
            advanceQ = Math.min(
              roundData.questions.length - 1,
              advanceQ + Math.floor(elapsedMs / roundData.speedMs),
            );
            elapsedMs = 0;
          }
        }
      }

      setCurrentRound(advanceRound);
      setCurrentQuestionIndex(advanceQ);

      setScore(typeof saved.score === "number" && saved.score > 0 ? saved.score : 0);
      setMaxCombo(
        typeof saved.maxCombo === "number" && saved.maxCombo > 0 ? saved.maxCombo : 0,
      );
      setPerfectCount(
        typeof saved.perfectCount === "number" && saved.perfectCount > 0
          ? saved.perfectCount
          : 0,
      );
      if (
        Array.isArray(saved.roundScores) &&
        saved.roundScores.length === 3 &&
        saved.roundScores.every((n) => typeof n === "number")
      ) {
        setRoundScores(saved.roundScores);
      } else {
        setRoundScores([0, 0, 0]);
      }
      setCombo(0);
      setLastGain(null);
      setComboBreakFlash(0);
      // 재합류 후 추가 점수 잠금 — 같은 게임 두 번 플레이 뻥튀기 방지.
      scoreLockedRef.current = true;
      resetLiveRoundState();
      showNPC("hint", BUTLER_DIALOG.start);
    },
    [clearTransientTimers, resetLiveRoundState, setIsNPCVisible, showNPC],
  );

  /** 재합류 후 점수 잠금 상태인지 — UI 안내 표시용. */
  const isScoreLocked = scoreLockedRef.current;

  // 새로고침 재합류 — localStorage에 보존된 score/combo 등을 복원.
  // intro 건너뛰기는 외부(MirrorTypingGame.tsx)에서 startGame()을 직접 호출해 처리.
  // seed도 함께 복원해야 분 경계 넘었을 때도 동일한 라운드 데이터(질문) 재생성됨.
  const hydrateProgress = useCallback(
    (saved: {
      score?: number;
      maxCombo?: number;
      perfectCount?: number;
      roundScores?: [number, number, number];
      currentRound?: RoundNumber;
      currentQuestionIndex?: number;
      sessionSeed?: number;
    }) => {
      // seed 먼저 복원해서 roundSet을 원래 매치와 동일하게 재생성.
      // 그 후 currentQuestionIndex가 questions.length 이내인지 안전하게 확인 가능.
      let restoredRoundSet: RoundData[] | null = null;
      if (typeof saved.sessionSeed === "number" && saved.sessionSeed > 0) {
        setSessionSeed(saved.sessionSeed);
        rngRef.current = createSeededRandom(saved.sessionSeed);
        restoredRoundSet = createRoundSet(saved.sessionSeed);
        setRoundSet(restoredRoundSet);
      }
      if (typeof saved.score === "number" && saved.score > 0) setScore(saved.score);
      if (typeof saved.maxCombo === "number" && saved.maxCombo > 0)
        setMaxCombo(saved.maxCombo);
      if (typeof saved.perfectCount === "number" && saved.perfectCount > 0)
        setPerfectCount(saved.perfectCount);
      if (
        Array.isArray(saved.roundScores) &&
        saved.roundScores.length === 3 &&
        saved.roundScores.every((n) => typeof n === "number")
      ) {
        setRoundScores(saved.roundScores);
      }
      // 라운드/문제 인덱스 복원 — bounds check로 이상치 방지(undefined currentQuestion으로 timer freeze).
      let restoredRound: RoundNumber | null = null;
      if (
        typeof saved.currentRound === "number" &&
        saved.currentRound >= 1 &&
        saved.currentRound <= TOTAL_ROUNDS
      ) {
        restoredRound = saved.currentRound as RoundNumber;
        setCurrentRound(restoredRound);
      }
      if (
        typeof saved.currentQuestionIndex === "number" &&
        saved.currentQuestionIndex > 0
      ) {
        const targetRoundIdx = (restoredRound ?? 1) - 1;
        const effectiveRoundSet = restoredRoundSet ?? roundSet;
        const maxIdx = Math.max(
          0,
          (effectiveRoundSet[targetRoundIdx]?.questions.length ?? 1) - 1,
        );
        const safeIdx = Math.min(saved.currentQuestionIndex, maxIdx);
        setCurrentQuestionIndex(safeIdx);
      }
    },
    [roundSet],
  );

  const restartGame = useCallback(() => {
    clearTransientTimers();
    const nextSeed = getKstMinuteSeed();
    setSessionSeed(nextSeed);
    setGamePhase("start");
    setCurrentRound(1);
    setRoundSet(createRoundSet(nextSeed));
    setScore(0);
    setRoundScores([0, 0, 0]);
    setCombo(0);
    setMaxCombo(0);
    setPerfectCount(0);
    setLastGain(null);
    setComboBreakFlash(0);
    setCurrentQuestionIndex(0);
    resetLiveRoundState();
    setIsIntro(true);
    resetNpcState();
    setNpcMessage("");
    setNpcType("intro");
  }, [clearTransientTimers, resetLiveRoundState, resetNpcState, setNpcMessage, setNpcType]);

  useEffect(() => {
    if (gamePhase !== "playing" || !currentQuestion) return;

    setCurrentWord(currentQuestion.word);
    setCurrentPattern(currentQuestion.pattern);
    setWordPosition(100);
    setTimeLeftRatio(1);
    startedAtRef.current = performance.now();
    // 새 단어 시작 → 입력 lock + fail 플래그 해제 + 피드백/settled 초기화.
    lockRef.current = false;
    failedRef.current = false;
    setFeedbackState("idle");
    setUserInput("");
    setIsWordSettled(false);
  }, [currentQuestion, gamePhase]);

  useEffect(() => {
    if (gamePhase !== "playing" || !currentQuestion) return;

    const timer = window.setInterval(() => {
      const elapsed = performance.now() - startedAtRef.current;
      const progress = Math.min(1, elapsed / roundData.speedMs);
      // lock(이미 입력)이어도 단어는 계속 이동 — 자연 만료까지 모든 클라가 같이 대기.
      setWordPosition(100 - progress * 132);
      setTimeLeftRatio(1 - progress);
      if (progress >= 1) {
        // 단어가 왼쪽 끝 도달 → 모든 클라이언트 동시에 다음 단어로 전환.
        if (!lockRef.current && !failedRef.current) {
          // 정답도 오답도 없이 시간 만료 → 미입력 fail (점수 0, 콤보 끊김).
          // 오답을 이미 누른 경우엔 judgeAnswer에서 fail 처리했으므로 중복 호출 안 함.
          failedRef.current = true;
          handleFailedAnswer();
        }
        lockRef.current = true;
        moveNext();
      }
    }, GAME_CONFIG.tickMs);

    return () => window.clearInterval(timer);
  }, [currentQuestion, gamePhase, roundData.speedMs, handleFailedAnswer, moveNext]);

  const result: GameResult = useMemo(
    () => ({
      score,
      maxCombo,
      perfectCount,
      round1Score: roundScores[0],
      round2Score: roundScores[1],
      round3Score: roundScores[2]
    }),
    [score, maxCombo, perfectCount, roundScores]
  );

  return {
    gamePhase,
    currentRound,
    totalRounds: TOTAL_ROUNDS,
    totalQuestionsAll: TOTAL_QUESTIONS_ALL_ROUNDS,
    sessionSeed,
    score,
    combo,
    maxCombo,
    perfectCount,
    comboMultiplier,
    currentQuestionIndex,
    currentWord,
    currentPattern,
    currentGimmick,
    currentRoundData,
    userInput,
    feedbackState,
    wordPosition,
    timeLeftRatio,
    isWordSettled,
    expectedInput,
    inputMatchState,
    totalQuestions,
    remainQuestions,
    isIntro,
    isNPCVisible,
    npcMessage,
    npcType,
    npcReaction,
    npcDialogCycle,
    scoreGainFlash,
    lastGain,
    comboBreakFlash,
    result,
    setUserInput,
    startGame,
    beginPlay,
    startNextRound,
    restartGame,
    judgeAnswer,
    hydrateProgress,
    resyncToSavedState,
    isScoreLocked
  };
}
