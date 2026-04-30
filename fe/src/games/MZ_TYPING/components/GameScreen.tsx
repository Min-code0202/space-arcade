import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import { motion } from "framer-motion";
import type {
  TypingStartPayload,
  TypingSubmitPayload,
  WordResult,
} from "../socket/types";
import { TimerBar } from "./TimerBar";
import { ComboIndicator } from "./ComboIndicator";
import { MS_PER_BEAT, RAVE_BPM } from "../hooks/useBeatClock";
import { useRaveAudio } from "../hooks/useRaveAudio";

interface GameScreenProps {
  roundData: TypingStartPayload;
  onSubmit: (payload: TypingSubmitPayload) => void;
}

function wordAccuracyPercent(original: string, typed: string): number {
  if (original.length === 0) return 100;
  let correct = 0;
  for (let i = 0; i < original.length; i++) {
    if (typed[i] === original[i]) correct++;
  }
  return Math.min(100, Math.round((correct / original.length) * 100));
}

function maxComboStreak(results: WordResult[]): number {
  let streak = 0;
  let best = 0;
  for (const r of results) {
    if (wordAccuracyPercent(r.original, r.typed) >= 80) {
      streak += 1;
      best = Math.max(best, streak);
    } else {
      streak = 0;
    }
  }
  return best;
}

function buildPayload(
  results: WordResult[],
  timeLeftSec: number,
  serverElapsedMs: number,
  durationCapMs: number,
): TypingSubmitPayload {
  const accs = results.map((r) => wordAccuracyPercent(r.original, r.typed));
  const accuracy =
    accs.length > 0 ? accs.reduce((a, b) => a + b, 0) / accs.length : 0;
  const timeBonus = Math.round(Math.max(0, timeLeftSec) * 10);
  const baseScore = Math.round(accuracy * 100);
  const combo = maxComboStreak(results);
  const comboBonus = combo >= 2 ? (combo - 1) * 20 : 0;
  const score = Math.min(1_000_000, baseScore + timeBonus + comboBonus);
  const elapsedMs = Math.min(
    Math.max(0, Math.round(serverElapsedMs)),
    durationCapMs,
  );
  return {
    score,
    accuracy: Math.min(100, Math.max(0, Math.round(accuracy * 10) / 10)),
    elapsedMs,
    combo,
    results,
  };
}

/** Typing-Battle.zip `GameScreen` 레이아웃 + 서버 다단어·동시 시작 로직 + DJ 비트(오디오만). */
export function GameScreen({ roundData, onSubmit }: GameScreenProps) {
  const {
    roundNumber,
    totalRounds,
    words,
    serverNow,
    scheduledStartAt,
    durationSeconds,
  } = roundData;

  const durationMs = durationSeconds * 1000;
  const roundEndAt = scheduledStartAt + durationMs;

  const localOffsetRef = useRef(Date.now() - serverNow);

  const serverNowMs = useCallback(
    () => Date.now() - localOffsetRef.current,
    [],
  );

  const calcRemainingSec = useCallback(() => {
    const sec = (roundEndAt - serverNowMs()) / 1000;
    return Math.max(0, sec);
  }, [roundEndAt, serverNowMs]);

  const [input, setInput] = useState("");
  const [timeLeft, setTimeLeft] = useState(calcRemainingSec);
  const [isShake, setIsShake] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [wordIndex, setWordIndex] = useState(0);
  const [comboDisplay, setComboDisplay] = useState(0);
  const prevInputLenRef = useRef(0);

  const currentWord = words[wordIndex] ?? "";
  const wordStartRef = useRef(Date.now());
  const inputElRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef(false);
  const resultsRef = useRef<WordResult[]>([]);
  const inputValueRef = useRef(input);
  useEffect(() => {
    inputValueRef.current = input;
  }, [input]);

  const onSubmitRef = useRef(onSubmit);
  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  const raveActive = !submitted && words.length > 0;

  const { resume, playHitCorrect, playHitWrong } = useRaveAudio(
    serverNowMs,
    scheduledStartAt,
    raveActive,
  );

  const handleFinalSubmit = useCallback(
    (timeLeftOnSubmit: number) => {
      if (submitRef.current) return;
      submitRef.current = true;
      setSubmitted(true);
      const serverElapsed = serverNowMs() - scheduledStartAt;
      const payload = buildPayload(
        resultsRef.current,
        timeLeftOnSubmit,
        serverElapsed,
        durationMs,
      );
      onSubmitRef.current(payload);
    },
    [scheduledStartAt, durationMs, serverNowMs],
  );

  useEffect(() => {
    localOffsetRef.current = Date.now() - serverNow;
    setInput("");
    prevInputLenRef.current = 0;
    setSubmitted(false);
    submitRef.current = false;
    setWordIndex(0);
    setComboDisplay(0);
    resultsRef.current = [];
    wordStartRef.current = Date.now();
    setTimeLeft(calcRemainingSec());
    inputElRef.current?.focus();
  }, [roundNumber, serverNow, calcRemainingSec]);

  useEffect(() => {
    wordStartRef.current = Date.now();
  }, [wordIndex]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (submitRef.current) {
        clearInterval(interval);
        return;
      }
      const remaining = calcRemainingSec();
      setTimeLeft(remaining);

      if (remaining <= 0) {
        clearInterval(interval);
        if (submitRef.current) return;
        const w = words;
        const out: WordResult[] = [...resultsRef.current];
        if (out.length < w.length) {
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
          setComboDisplay(maxComboStreak(out));
        }
        handleFinalSubmit(0);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [calcRemainingSec, handleFinalSubmit, words]);

  const pushWordResult = useCallback(
    (typed: string) => {
      const original = words[wordIndex]!;
      const elapsedMs = Math.max(0, Date.now() - wordStartRef.current);
      const next = [...resultsRef.current, { original, typed, elapsedMs }];
      resultsRef.current = next;
      setComboDisplay(maxComboStreak(next));
    },
    [words, wordIndex],
  );

  const tryFinishOrNext = useCallback(
    (typed: string) => {
      if (wordIndex >= words.length - 1) {
        pushWordResult(typed);
        setInput("");
        handleFinalSubmit(calcRemainingSec());
        return;
      }
      pushWordResult(typed);
      setInput("");
      prevInputLenRef.current = 0;
      setWordIndex((i) => i + 1);
    },
    [
      wordIndex,
      words.length,
      pushWordResult,
      handleFinalSubmit,
      calcRemainingSec,
    ],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || submitted) return;
    e.preventDefault();
    void resume();
    tryFinishOrNext(input);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (submitted) return;
    void resume();
    const val = e.target.value;
    const prevLen = prevInputLenRef.current;

    if (val.length > prevLen) {
      const idx = val.length - 1;
      const typedChar = val[idx]!;
      const expected = currentWord[idx];
      if (expected !== undefined) {
        if (typedChar === expected) playHitCorrect();
        else playHitWrong();
      }
    }

    prevInputLenRef.current = val.length;
    setInput(val);

    if (val.length > 0 && val.length <= currentWord.length) {
      if (val[val.length - 1] !== currentWord[val.length - 1]) {
        setIsShake(true);
        setTimeout(() => setIsShake(false), 200);
      }
    }
  };

  const renderWord = useMemo(() => {
    return currentWord.split("").map((char, index) => {
      let colorClass = "text-muted-foreground";
      if (index < input.length) {
        colorClass =
          input[index] === char
            ? "text-accent font-bold"
            : "text-destructive font-bold";
      }
      return (
        <span
          key={index}
          className={`transition-colors duration-150 ${colorClass}`}
        >
          {char}
        </span>
      );
    });
  }, [currentWord, input]);

  if (words.length === 0) {
    return (
      <div className="flex items-center justify-center h-full p-6 text-destructive">
        단어 목록이 비어 있습니다.
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="flex flex-col items-center justify-center h-full p-6 w-full max-w-4xl mx-auto overflow-y-auto"
    >
      <div className="w-full flex justify-between items-center mb-8 gap-4">
        <div>
          <h2 className="text-3xl font-bold text-primary">
            라운드 {roundNumber}/{totalRounds}
          </h2>
          <p className="text-xs text-muted-foreground font-mono tracking-widest mt-1 uppercase">
            DJ booth · {RAVE_BPM} BPM · {(MS_PER_BEAT / 1000).toFixed(2)}s/beat
          </p>
        </div>
        <ComboIndicator combo={comboDisplay} />
      </div>

      <TimerBar current={timeLeft} max={durationSeconds} />

      <div className="my-16 text-center w-full">
        <p className="text-sm text-muted-foreground mb-3 tabular-nums">
          단어 {wordIndex + 1} / {words.length}
        </p>
        <div className="text-4xl md:text-5xl font-mono tracking-wider mb-12 p-8 bg-card/50 rounded-2xl border border-border shadow-inner min-h-[160px] flex items-center justify-center">
          {renderWord}
        </div>

        <motion.div
          animate={isShake ? { x: [-10, 10, -10, 10, 0] } : {}}
          transition={{ duration: 0.2 }}
        >
          <input
            ref={inputElRef}
            type="text"
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            disabled={submitted}
            className={`w-full bg-background border-2 p-6 text-3xl font-mono text-center rounded-xl focus:outline-none transition-colors disabled:opacity-60
              ${
                submitted
                  ? "border-muted"
                  : input.length > 0
                    ? input === currentWord.substring(0, input.length)
                      ? "border-accent shadow-[0_0_15px_rgba(34,197,94,0.3)]"
                      : "border-destructive shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                    : "border-muted focus:border-primary focus:shadow-[0_0_15px_rgba(124,58,237,0.3)]"
              }
            `}
            placeholder={submitted ? "제출 완료..." : "여기에 입력하세요"}
            autoComplete="off"
            spellCheck={false}
          />
        </motion.div>

        <p className="mt-4 text-muted-foreground text-sm">
          Enter를 눌러 단어를 제출하세요 · 라운드 {durationSeconds}초 · 종료 시
          미완료는 자동 제출
        </p>

        {submitted && (
          <p className="mt-2 text-muted-foreground text-sm">
            전송 완료! 결과를 기다려주세요.
          </p>
        )}
      </div>
    </motion.div>
  );
}
