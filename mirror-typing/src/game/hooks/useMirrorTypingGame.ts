import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BUTLER_DIALOG } from "../constants/butlerDialog";
import { GAME_CONFIG } from "../constants/gameConfig";
import { createRoundSet } from "../data/rounds";
import type { FeedbackState, GamePhase, InputMatchState, NPCReaction, NPCType, RoundData, WordPattern } from "../types";
import { createSeededRandom, getKstMinuteSeed, pickOneWithRng } from "../utils/random";
import { getExpectedInput } from "../utils/rules";
import { calculateScoreGain } from "../utils/scoring";

export function useMirrorTypingGame() {
  const [sessionSeed, setSessionSeed] = useState<number>(getKstMinuteSeed());
  const [roundSet, setRoundSet] = useState<RoundData[]>(() => createRoundSet(getKstMinuteSeed()));
  const [gamePhase, setGamePhase] = useState<GamePhase>("start");
  const [currentRound, setCurrentRound] = useState<1 | 2>(1);
  const [score, setScore] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [currentWord, setCurrentWord] = useState("");
  const [currentPattern, setCurrentPattern] = useState<WordPattern>("with-reflection");
  const [userInput, setUserInput] = useState("");
  const [feedbackState, setFeedbackState] = useState<FeedbackState>("idle");
  const [wordPosition, setWordPosition] = useState(100);
  const [timeLeftRatio, setTimeLeftRatio] = useState(1);
  const [scoreGainFlash, setScoreGainFlash] = useState<{ key: number; value: number } | null>(null);

  const [isIntro, setIsIntro] = useState(true);
  const [isNPCVisible, setIsNPCVisible] = useState(false);
  const [npcMessage, setNpcMessage] = useState("");
  const [npcType, setNpcType] = useState<NPCType>("intro");
  const [npcReaction, setNpcReaction] = useState<NPCReaction>("idle");
  const [npcDialogCycle, setNpcDialogCycle] = useState(0);

  const startedAtRef = useRef<number>(0);
  const lockRef = useRef(false);
  const hintTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const scoreFlashTimerRef = useRef<number | null>(null);
  const scoreFlashKeyRef = useRef(0);
  const rngRef = useRef(createSeededRandom(sessionSeed));
  const wrongStreakRef = useRef(0);

  const roundData = roundSet[currentRound - 1];
  const totalQuestions = roundData.questions.length;
  const remainQuestions = Math.max(0, totalQuestions - currentQuestionIndex);
  const currentQuestion = useMemo(() => roundData.questions[currentQuestionIndex], [roundData.questions, currentQuestionIndex]);

  const expectedInput = useMemo(
    () => (currentQuestion ? getExpectedInput(currentRound, currentQuestion.word, currentQuestion.pattern) : ""),
    [currentQuestion, currentRound]
  );

  const inputMatchState = useMemo<InputMatchState>(() => {
    if (userInput.length === 0) return "idle";
    return expectedInput.startsWith(userInput) ? "match" : "mismatch";
  }, [expectedInput, userInput]);

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  const clearReactionTimer = useCallback(() => {
    if (reactionTimerRef.current !== null) {
      window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = null;
    }
  }, []);

  const clearScoreFlashTimer = useCallback(() => {
    if (scoreFlashTimerRef.current !== null) {
      window.clearTimeout(scoreFlashTimerRef.current);
      scoreFlashTimerRef.current = null;
    }
  }, []);

  const clearTransientTimers = useCallback(() => {
    clearHintTimer();
    clearReactionTimer();
    clearScoreFlashTimer();
  }, [clearHintTimer, clearReactionTimer, clearScoreFlashTimer]);

  const resetLiveRoundState = useCallback(() => {
    setCurrentWord("");
    setCurrentPattern("with-reflection");
    setUserInput("");
    setFeedbackState("idle");
    setWordPosition(100);
    setTimeLeftRatio(1);
    setNpcReaction("idle");
    setScoreGainFlash(null);
    wrongStreakRef.current = 0;
    lockRef.current = false;
  }, []);

  const showNPC = useCallback(
    (type: NPCType, message: string, durationMs?: number) => {
      clearHintTimer();
      setNpcType(type);
      setNpcMessage(message);
      setNpcDialogCycle((prev) => prev + 1);
      setIsNPCVisible(true);
      if (type === "hint") return;
      if (durationMs && durationMs > 0) {
        hintTimerRef.current = window.setTimeout(() => {
          setIsNPCVisible(false);
        }, durationMs);
      }
    },
    [clearHintTimer]
  );

  const triggerReaction = useCallback(
    (reaction: NPCReaction) => {
      clearReactionTimer();
      setNpcReaction(reaction);
      reactionTimerRef.current = window.setTimeout(() => {
        setNpcReaction("idle");
      }, GAME_CONFIG.reactionMs);
    },
    [clearReactionTimer]
  );

  const triggerScoreGainFlash = useCallback(
    (value: number) => {
      clearScoreFlashTimer();
      scoreFlashKeyRef.current += 1;
      setScoreGainFlash({ key: scoreFlashKeyRef.current, value });
      scoreFlashTimerRef.current = window.setTimeout(() => {
        setScoreGainFlash(null);
      }, GAME_CONFIG.scoreFloatMs);
    },
    [clearScoreFlashTimer]
  );

  const moveNext = useCallback(() => {
    setCurrentQuestionIndex((prev) => {
      const next = prev + 1;
      if (next < roundData.questions.length) return next;

      if (currentRound === 1) {
        setGamePhase("round-clear");
        showNPC("round", BUTLER_DIALOG.round2);
      } else {
        setGamePhase("result");
        setIsNPCVisible(false);
      }
      return prev;
    });
  }, [currentRound, roundData.questions.length, showNPC]);

  const calcRemainingTimeRatio = useCallback((): number => {
    const elapsed = performance.now() - startedAtRef.current;
    const progress = Math.min(1, Math.max(0, elapsed / roundData.speedMs));
    return 1 - progress;
  }, [roundData.speedMs]);

  const handleCorrectAnswer = useCallback(() => {
    const remainingTime = calcRemainingTimeRatio();
    const gainedScore = calculateScoreGain(remainingTime, GAME_CONFIG.scoreBase, GAME_CONFIG.scoreTimeWeight);
    setScore((prev) => prev + gainedScore);
    triggerScoreGainFlash(gainedScore);
    showNPC("hint", pickOneWithRng([...BUTLER_DIALOG.success], rngRef.current) ?? BUTLER_DIALOG.success[0]);
    wrongStreakRef.current = 0;
    triggerReaction("happy");
  }, [calcRemainingTimeRatio, showNPC, triggerReaction, triggerScoreGainFlash]);

  const handleFailedAnswer = useCallback(() => {
    triggerReaction("sad");
    showNPC("hint", pickOneWithRng([...BUTLER_DIALOG.fail], rngRef.current) ?? BUTLER_DIALOG.fail[0]);
    wrongStreakRef.current += 1;
    if (wrongStreakRef.current >= 2) wrongStreakRef.current = 0;
  }, [showNPC, triggerReaction]);

  const startNextRound = useCallback(() => {
    if (gamePhase !== "round-clear") return;
    clearTransientTimers();
    setCurrentRound(2);
    setCurrentQuestionIndex(0);
    resetLiveRoundState();
    setNpcType("hint");
    setIsNPCVisible(true);
    setGamePhase("playing");
  }, [clearTransientTimers, gamePhase, resetLiveRoundState]);

  const judgeAnswer = useCallback(
    (inputValue: string) => {
      if (!currentQuestion || gamePhase !== "playing" || lockRef.current) return;

      lockRef.current = true;
      const normalizedInput = inputValue.trim();
      const isCorrect = normalizedInput === expectedInput;

      setFeedbackState(isCorrect ? "correct" : "wrong");
      setUserInput("");
      if (isCorrect) handleCorrectAnswer();
      else handleFailedAnswer();

      window.setTimeout(() => {
        setFeedbackState("idle");
        lockRef.current = false;
        moveNext();
      }, GAME_CONFIG.feedbackMs);
    },
    [currentQuestion, expectedInput, gamePhase, handleCorrectAnswer, handleFailedAnswer, moveNext]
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
    setCurrentQuestionIndex(0);
    resetLiveRoundState();
    showNPC("hint", BUTLER_DIALOG.start);
  }, [clearTransientTimers, resetLiveRoundState, showNPC]);

  const restartGame = useCallback(() => {
    clearTransientTimers();
    setGamePhase("start");
    setCurrentRound(1);
    setRoundSet(createRoundSet(sessionSeed));
    setScore(0);
    setCurrentQuestionIndex(0);
    resetLiveRoundState();
    setIsIntro(true);
    setIsNPCVisible(false);
    setNpcMessage("");
    setNpcType("intro");
  }, [clearTransientTimers, resetLiveRoundState, sessionSeed]);

  useEffect(() => {
    if (gamePhase !== "playing" || !currentQuestion) return;

    setCurrentWord(currentQuestion.word);
    setCurrentPattern(currentQuestion.pattern);
    setWordPosition(100);
    setTimeLeftRatio(1);
    startedAtRef.current = performance.now();

  }, [currentQuestion, gamePhase]);

  useEffect(() => {
    if (gamePhase !== "playing" || !currentQuestion) return;

    const timer = window.setInterval(() => {
      if (lockRef.current) return;
      const elapsed = performance.now() - startedAtRef.current;
      const progress = Math.min(1, elapsed / roundData.speedMs);
      setWordPosition(100 - progress * 132);
      setTimeLeftRatio(1 - progress);
      if (progress >= 1) judgeAnswer("");
    }, GAME_CONFIG.tickMs);

    return () => window.clearInterval(timer);
  }, [currentQuestion, gamePhase, judgeAnswer, roundData.speedMs]);

  useEffect(
    () => () => {
      clearTransientTimers();
    },
    [clearTransientTimers]
  );

  return {
    gamePhase,
    currentRound,
    score,
    currentQuestionIndex,
    currentWord,
    currentPattern,
    userInput,
    feedbackState,
    wordPosition,
    timeLeftRatio,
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
    setUserInput,
    startGame,
    startNextRound,
    restartGame,
    judgeAnswer
  };
}
