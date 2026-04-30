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
      setScore((prev) => prev + breakdown.total);
      setRoundScores((prev) => {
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

  // 입력 시 점수 결정 + 단어를 settled 상태로 마킹(반투명 처리). 다음 단어 전환은 timer effect가 만료 시 처리.
  // 모든 클라이언트가 단어 자연 만료(왼쪽 끝 도달) 시점에 동시에 다음 단어로 전환됨.
  const judgeAnswer = useCallback(
    (inputValue: string) => {
      if (!currentQuestion || gamePhase !== "playing" || lockRef.current) return;

      lockRef.current = true;
      const normalizedInput = inputValue.trim();
      const isCorrect = normalizedInput === expectedInput;

      setFeedbackState(isCorrect ? "correct" : "wrong");
      setUserInput("");
      setIsWordSettled(true);
      if (isCorrect) handleCorrectAnswer();
      else handleFailedAnswer();

      // 피드백 잠깐 표시 후 idle 로 복귀 — 단어는 settled 상태로 흐릿하게 계속 흘러감.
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
    // 새 단어 시작 → 입력 lock 해제 + 피드백/settled 초기화 (이전 단어 점수 결정 후 잔여 상태 리셋)
    lockRef.current = false;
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
        if (!lockRef.current) {
          // 입력 없이 시간 만료 → 미입력 fail (점수 0, 콤보 끊김)
          lockRef.current = true;
          handleFailedAnswer();
        }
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
    judgeAnswer
  };
}
