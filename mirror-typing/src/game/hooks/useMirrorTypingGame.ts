import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BUTLER_DIALOG } from "../constants/butlerDialog";
import { GAME_CONFIG } from "../constants/gameConfig";
import { createRoundSet } from "../data/rounds";
import { useButlerNpc } from "../hooks/useButlerNpc";
import type { FeedbackState, GamePhase, InputMatchState, RoundData, WordPattern } from "../types";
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
  const [isIntro, setIsIntro] = useState(true);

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
  }, [setNpcReaction, setScoreGainFlash]);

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
  }, [currentRound, roundData.questions.length, setIsNPCVisible, showNPC]);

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
  }, [clearTransientTimers, gamePhase, resetLiveRoundState, setIsNPCVisible, setNpcType]);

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
  }, [clearTransientTimers, resetLiveRoundState, setIsNPCVisible, showNPC]);

  const restartGame = useCallback(() => {
    clearTransientTimers();
    setGamePhase("start");
    setCurrentRound(1);
    setRoundSet(createRoundSet(sessionSeed));
    setScore(0);
    setCurrentQuestionIndex(0);
    resetLiveRoundState();
    setIsIntro(true);
    resetNpcState();
    setNpcMessage("");
    setNpcType("intro");
  }, [clearTransientTimers, resetLiveRoundState, resetNpcState, sessionSeed, setNpcMessage, setNpcType]);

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
