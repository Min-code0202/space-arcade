import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoundSet } from "../data/rounds";
import type { FeedbackState, GamePhase, InputMatchState, NPCReaction, NPCType, RoundData, WordPattern } from "../types";
import { getExpectedInput } from "../utils/rules";
import { createSeededRandom, getKstMinuteSeed, pickOneWithRng } from "../utils/random";

const FEEDBACK_MS = 360;
const TICK_MS = 40;
const HINT_DURATION_MS = 1700;
const REACTION_MS = 640;
const SCORE_FLOAT_MS = 1000;
const SCORE_BASE = 10;
const SCORE_TIME_WEIGHT = 10;

const round2EntryMessage =
  "…조심하십시오, 손님.\n이제 당신은 거울 속 세계에 발을 들였습니다.\n이번에는 아래가 진실입니다.";

const reflectionHints = ["그대로입니다, 손님.", "거울이 진실을 말하고 있습니다."];
const noReflectionHints = ["허상입니다. 거꾸로 입력하십시오.", "비치지 않습니다… 뒤집어야 합니다."];
const round2Hints = ["이번엔 아래를 보셔야 합니다.", "진실은 아래에 있습니다."];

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

  const startedAtRef = useRef<number>(0);
  const lockRef = useRef(false);
  const hintTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const scoreFlashTimerRef = useRef<number | null>(null);
  const scoreFlashKeyRef = useRef(0);
  const rngRef = useRef(createSeededRandom(sessionSeed));
  const wrongStreakRef = useRef(0);
  const previousPatternRef = useRef<WordPattern | null>(null);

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

  const triggerScoreGainFlash = useCallback(
    (value: number) => {
      clearScoreFlashTimer();
      scoreFlashKeyRef.current += 1;
      setScoreGainFlash({ key: scoreFlashKeyRef.current, value });
      scoreFlashTimerRef.current = window.setTimeout(() => {
        setScoreGainFlash(null);
      }, SCORE_FLOAT_MS);
    },
    [clearScoreFlashTimer]
  );

  const triggerReaction = useCallback(
    (reaction: NPCReaction) => {
      clearReactionTimer();
      setNpcReaction(reaction);
      reactionTimerRef.current = window.setTimeout(() => {
        setNpcReaction("idle");
      }, REACTION_MS);
    },
    [clearReactionTimer]
  );

  const showNPC = useCallback(
    (type: NPCType, message: string, durationMs?: number) => {
      clearHintTimer();
      setNpcType(type);
      setNpcMessage(message);
      setIsNPCVisible(true);
      if (durationMs && durationMs > 0) {
        hintTimerRef.current = window.setTimeout(() => {
          setIsNPCVisible(false);
        }, durationMs);
      }
    },
    [clearHintTimer]
  );

  const buildHintMessage = useCallback(
    (round: 1 | 2, pattern: WordPattern): string => {
      if (round === 2 && rngRef.current() < 0.55) return pickOneWithRng(round2Hints, rngRef.current) ?? "";
      return pattern === "with-reflection"
        ? (pickOneWithRng(reflectionHints, rngRef.current) ?? "")
        : (pickOneWithRng(noReflectionHints, rngRef.current) ?? "");
    },
    []
  );

  const moveNext = useCallback(() => {
    setCurrentQuestionIndex((prev) => {
      const next = prev + 1;
      if (next < roundData.questions.length) return next;

      if (currentRound === 1) {
        setGamePhase("round-clear");
        showNPC("round", round2EntryMessage);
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
    const gainedScore = SCORE_BASE + Math.round(remainingTime * SCORE_TIME_WEIGHT);
    setScore((prev) => prev + gainedScore);
    triggerScoreGainFlash(gainedScore);
    wrongStreakRef.current = 0;
    triggerReaction("happy");
  }, [calcRemainingTimeRatio, triggerReaction, triggerScoreGainFlash]);

  const handleFailedAnswer = useCallback(() => {
    triggerReaction("sad");
    wrongStreakRef.current += 1;
    if (!currentQuestion) return;
    if (wrongStreakRef.current >= 2) {
      showNPC("hint", buildHintMessage(currentRound, currentQuestion.pattern), HINT_DURATION_MS);
      wrongStreakRef.current = 0;
    }
  }, [buildHintMessage, currentQuestion, currentRound, showNPC, triggerReaction]);

  const startNextRound = useCallback(() => {
    if (gamePhase !== "round-clear") return;
    clearHintTimer();
    clearReactionTimer();
    clearScoreFlashTimer();
    setCurrentRound(2);
    setCurrentQuestionIndex(0);
    setCurrentWord("");
    setCurrentPattern("with-reflection");
    setUserInput("");
    setFeedbackState("idle");
    setWordPosition(100);
    setTimeLeftRatio(1);
    setNpcReaction("idle");
    setScoreGainFlash(null);
    previousPatternRef.current = null;
    wrongStreakRef.current = 0;
    lockRef.current = false;
    setIsNPCVisible(false);
    setGamePhase("playing");
  }, [clearHintTimer, clearReactionTimer, clearScoreFlashTimer, gamePhase]);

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
      }, FEEDBACK_MS);
    },
    [currentQuestion, expectedInput, gamePhase, handleCorrectAnswer, handleFailedAnswer, moveNext]
  );

  const startGame = useCallback(() => {
    const nextSeed = getKstMinuteSeed();
    const nextRng = createSeededRandom(nextSeed);
    clearHintTimer();
    clearReactionTimer();
    clearScoreFlashTimer();
    rngRef.current = nextRng;
    setSessionSeed(nextSeed);
    setIsIntro(false);
    setIsNPCVisible(false);
    setGamePhase("playing");
    setCurrentRound(1);
    setRoundSet(createRoundSet(nextSeed));
    setScore(0);
    setCurrentQuestionIndex(0);
    setUserInput("");
    setFeedbackState("idle");
    setWordPosition(100);
    setTimeLeftRatio(1);
    setNpcReaction("idle");
    setScoreGainFlash(null);
    previousPatternRef.current = null;
    wrongStreakRef.current = 0;
    lockRef.current = false;
  }, [clearHintTimer, clearReactionTimer, clearScoreFlashTimer]);

  const restartGame = useCallback(() => {
    clearHintTimer();
    clearReactionTimer();
    clearScoreFlashTimer();
    setGamePhase("start");
    setCurrentRound(1);
    setRoundSet(createRoundSet(sessionSeed));
    setScore(0);
    setCurrentQuestionIndex(0);
    setCurrentWord("");
    setCurrentPattern("with-reflection");
    setUserInput("");
    setFeedbackState("idle");
    setWordPosition(100);
    setTimeLeftRatio(1);
    setIsIntro(true);
    setIsNPCVisible(false);
    setNpcMessage("");
    setNpcType("intro");
    setNpcReaction("idle");
    setScoreGainFlash(null);
    previousPatternRef.current = null;
    wrongStreakRef.current = 0;
    lockRef.current = false;
  }, [clearHintTimer, clearReactionTimer, clearScoreFlashTimer, sessionSeed]);

  useEffect(() => {
    if (gamePhase !== "playing" || !currentQuestion) return;

    setCurrentWord(currentQuestion.word);
    setCurrentPattern(currentQuestion.pattern);
    setWordPosition(100);
    setTimeLeftRatio(1);
    startedAtRef.current = performance.now();

    const isPatternChanged = previousPatternRef.current !== null && previousPatternRef.current !== currentQuestion.pattern;
    const shouldShowByChance = rngRef.current() < 0.3;
    previousPatternRef.current = currentQuestion.pattern;

    if (isPatternChanged || shouldShowByChance) {
      showNPC("hint", buildHintMessage(currentRound, currentQuestion.pattern), HINT_DURATION_MS);
    }
  }, [buildHintMessage, currentQuestion, currentRound, gamePhase, showNPC]);

  useEffect(() => {
    if (gamePhase !== "playing" || !currentQuestion) return;

    const timer = window.setInterval(() => {
      if (lockRef.current) return;
      const elapsed = performance.now() - startedAtRef.current;
      const progress = Math.min(1, elapsed / roundData.speedMs);
      setWordPosition(100 - progress * 132);
      setTimeLeftRatio(1 - progress);
      if (progress >= 1) judgeAnswer("");
    }, TICK_MS);

    return () => window.clearInterval(timer);
  }, [currentQuestion, gamePhase, judgeAnswer, roundData.speedMs]);

  useEffect(
    () => () => {
      clearHintTimer();
      clearReactionTimer();
      clearScoreFlashTimer();
    },
    [clearHintTimer, clearReactionTimer, clearScoreFlashTimer]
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
    scoreGainFlash,
    setUserInput,
    startGame,
    startNextRound,
    restartGame,
    judgeAnswer
  };
}
