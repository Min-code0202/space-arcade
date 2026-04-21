import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rounds } from "../data/rounds";
import type { FeedbackState, GamePhase, NPCType, WordPattern } from "../types";
import { getExpectedInput } from "../utils/rules";

const FEEDBACK_MS = 360;
const TICK_MS = 40;
const HINT_DURATION_MS = 1700;

const round2EntryMessage =
  "…조심하십시오, 손님.\n이제 당신은 거울 속 세계에 발을 들였습니다.\n이번에는 아래가 진실입니다.";

const reflectionHints = ["그대로입니다, 손님.", "거울이 진실을 말하고 있습니다."];
const noReflectionHints = ["허상입니다. 거꾸로 입력하십시오.", "비치지 않습니다… 뒤집어야 합니다."];
const round2Hints = ["이번엔 아래를 보셔야 합니다.", "진실은 아래에 있습니다."];

const pickOne = (items: string[]): string => items[Math.floor(Math.random() * items.length)] ?? "";

export function useMirrorTypingGame() {
  const [gamePhase, setGamePhase] = useState<GamePhase>("start");
  const [currentRound, setCurrentRound] = useState<1 | 2>(1);
  const [score, setScore] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [currentWord, setCurrentWord] = useState("");
  const [currentPattern, setCurrentPattern] = useState<WordPattern>("with-reflection");
  const [userInput, setUserInput] = useState("");
  const [feedbackState, setFeedbackState] = useState<FeedbackState>("idle");
  const [wordPosition, setWordPosition] = useState(100);

  const [isIntro, setIsIntro] = useState(true);
  const [isNPCVisible, setIsNPCVisible] = useState(false);
  const [npcMessage, setNpcMessage] = useState("");
  const [npcType, setNpcType] = useState<NPCType>("intro");

  const startedAtRef = useRef<number>(0);
  const lockRef = useRef(false);
  const hintTimerRef = useRef<number | null>(null);
  const wrongStreakRef = useRef(0);
  const previousPatternRef = useRef<WordPattern | null>(null);

  const roundData = rounds[currentRound - 1];
  const totalQuestions = roundData.questions.length;
  const remainQuestions = Math.max(0, totalQuestions - currentQuestionIndex);
  const currentQuestion = useMemo(() => roundData.questions[currentQuestionIndex], [roundData.questions, currentQuestionIndex]);

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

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
      if (round === 2 && Math.random() < 0.55) return pickOne(round2Hints);
      return pattern === "with-reflection" ? pickOne(reflectionHints) : pickOne(noReflectionHints);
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

  const startNextRound = useCallback(() => {
    if (gamePhase !== "round-clear") return;
    clearHintTimer();
    setCurrentRound(2);
    setCurrentQuestionIndex(0);
    setCurrentWord("");
    setCurrentPattern("with-reflection");
    setUserInput("");
    setFeedbackState("idle");
    setWordPosition(100);
    previousPatternRef.current = null;
    wrongStreakRef.current = 0;
    lockRef.current = false;
    setIsNPCVisible(false);
    setGamePhase("playing");
  }, [clearHintTimer, gamePhase]);

  const judgeAnswer = useCallback(
    (inputValue: string) => {
      if (!currentQuestion || gamePhase !== "playing" || lockRef.current) return;

      lockRef.current = true;
      const expected = getExpectedInput(currentRound, currentQuestion.word, currentQuestion.pattern);
      const normalizedInput = inputValue.trim();
      const isCorrect = normalizedInput === expected;

      setFeedbackState(isCorrect ? "correct" : "wrong");
      setScore((prev) => prev + (isCorrect ? 1 : 0));
      setUserInput("");

      if (isCorrect) {
        wrongStreakRef.current = 0;
      } else {
        wrongStreakRef.current += 1;
        if (wrongStreakRef.current >= 2) {
          showNPC("hint", buildHintMessage(currentRound, currentQuestion.pattern), HINT_DURATION_MS);
          wrongStreakRef.current = 0;
        }
      }

      window.setTimeout(() => {
        setFeedbackState("idle");
        lockRef.current = false;
        moveNext();
      }, FEEDBACK_MS);
    },
    [buildHintMessage, currentQuestion, currentRound, gamePhase, moveNext, showNPC]
  );

  const startGame = useCallback(() => {
    clearHintTimer();
    setIsIntro(false);
    setIsNPCVisible(false);
    setGamePhase("playing");
    setCurrentRound(1);
    setScore(0);
    setCurrentQuestionIndex(0);
    setUserInput("");
    setFeedbackState("idle");
    setWordPosition(100);
    previousPatternRef.current = null;
    wrongStreakRef.current = 0;
    lockRef.current = false;
  }, [clearHintTimer]);

  const restartGame = useCallback(() => {
    clearHintTimer();
    setGamePhase("start");
    setCurrentRound(1);
    setScore(0);
    setCurrentQuestionIndex(0);
    setCurrentWord("");
    setCurrentPattern("with-reflection");
    setUserInput("");
    setFeedbackState("idle");
    setWordPosition(100);
    setIsIntro(true);
    setIsNPCVisible(false);
    setNpcMessage("");
    setNpcType("intro");
    previousPatternRef.current = null;
    wrongStreakRef.current = 0;
    lockRef.current = false;
  }, [clearHintTimer]);

  useEffect(() => {
    if (gamePhase !== "playing" || !currentQuestion) return;

    setCurrentWord(currentQuestion.word);
    setCurrentPattern(currentQuestion.pattern);
    setWordPosition(100);
    startedAtRef.current = performance.now();

    const isPatternChanged = previousPatternRef.current !== null && previousPatternRef.current !== currentQuestion.pattern;
    const shouldShowByChance = Math.random() < 0.3;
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
      if (progress >= 1) judgeAnswer("");
    }, TICK_MS);

    return () => window.clearInterval(timer);
  }, [currentQuestion, gamePhase, judgeAnswer, roundData.speedMs]);

  useEffect(
    () => () => {
      clearHintTimer();
    },
    [clearHintTimer]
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
    totalQuestions,
    remainQuestions,
    isIntro,
    isNPCVisible,
    npcMessage,
    npcType,
    setUserInput,
    startGame,
    startNextRound,
    restartGame,
    judgeAnswer
  };
}
