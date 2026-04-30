import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import type {
  TypingStartPayload,
  TypingSubmitPayload,
  WordResult,
} from "../socket/types";
import { WORD_MOTIONS, type WordMotion } from "../constants";
import { MS_PER_BEAT, MEASURE_SEC, RAVE_BPM, useBeatPhase, useKickOnBeat } from "../hooks/useBeatClock";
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

/** 단어마다 스테이지 9칸(모서리·변·중앙) + 정렬 */
const WORD_LAYOUTS = [
  { flex: "justify-start items-start", text: "text-left" },
  { flex: "justify-center items-start", text: "text-center" },
  { flex: "justify-end items-start", text: "text-right" },
  { flex: "justify-start items-center", text: "text-left" },
  { flex: "justify-center items-center", text: "text-center" },
  { flex: "justify-end items-center", text: "text-right" },
  { flex: "justify-start items-end", text: "text-left" },
  { flex: "justify-center items-end", text: "text-center" },
  { flex: "justify-end items-end", text: "text-right" },
] as const;

const WORD_SIZE_CLASSES = [
  "text-3xl md:text-5xl leading-tight",
  "text-4xl md:text-6xl leading-tight",
  "text-[clamp(1.6rem,5.5cqw,2.75rem)] md:text-[clamp(2.2rem,7cqw,3.75rem)] leading-tight",
  "text-5xl md:text-7xl leading-none",
  "text-3xl md:text-4xl leading-snug",
  "text-4xl md:text-5xl leading-tight",
  "text-[clamp(2rem,6cqw,3.25rem)] md:text-[clamp(2.75rem,8cqw,4.5rem)] leading-tight",
  "text-5xl md:text-6xl leading-tight",
] as const;

export function GameScreen({ roundData, onSubmit }: GameScreenProps) {
  const {
    roundNumber,
    totalRounds,
    words,
    serverNow,
    durationSeconds,
  } = roundData;

  const durationMs = durationSeconds * 1000;

  const localOffsetRef = useRef(Date.now() - serverNow);
  const serverNowMs = useCallback(
    () => Date.now() - localOffsetRef.current,
    [],
  );

  const [countdownLabel, setCountdownLabel] = useState<
    null | "3" | "2" | "1" | "GO"
  >(null);
  const [playActive, setPlayActive] = useState(false);
  const roundEndMsRef = useRef(0);
  const playStartMsRef = useRef(0);

  const [input, setInput] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [badInput, setBadInput] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [wordIndex, setWordIndex] = useState(0);
  const [comboWords, setComboWords] = useState(0);
  const [keysTyped, setKeysTyped] = useState(0);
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
  const inputValueRef = useRef(input);
  const composingRef = useRef(false);
  useEffect(() => {
    inputValueRef.current = input;
  }, [input]);

  const onSubmitRef = useRef(onSubmit);
  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    localOffsetRef.current = Date.now() - serverNow;
  }, [serverNow, roundNumber]);

  useEffect(() => {
    let cancelled = false;
    const seq: Array<"3" | "2" | "1" | "GO"> = ["3", "2", "1", "GO"];
    (async () => {
      for (const label of seq) {
        if (cancelled) return;
        setCountdownLabel(label);
        await new Promise((r) => setTimeout(r, 850));
      }
      if (cancelled) return;
      setCountdownLabel(null);
      const t = serverNowMs();
      setMusicAnchor(t);
      playStartMsRef.current = t;
      roundEndMsRef.current = t + durationMs;
      setPlayActive(true);
      setTimeLeft(durationMs / 1000);
      wordStartRef.current = Date.now();
    })();
    return () => {
      cancelled = true;
    };
  }, [roundNumber, durationMs, serverNowMs]);

  const handleFinalSubmit = useCallback(
    (timeLeftOnSubmit: number) => {
      if (submitRef.current) return;
      submitRef.current = true;
      setSubmitted(true);
      const serverElapsed = serverNowMs() - playStartMsRef.current;
      const payload = buildPayload(
        resultsRef.current,
        timeLeftOnSubmit,
        serverElapsed,
        durationMs,
      );
      onSubmitRef.current(payload);
    },
    [durationMs, serverNowMs],
  );

  useEffect(() => {
    if (!playActive || submitted) return;
    const id = window.setInterval(() => {
      const end = roundEndMsRef.current;
      if (!end) return;
      const sec = Math.max(0, (end - serverNowMs()) / 1000);
      setTimeLeft(sec);
      if (sec <= 0) {
        window.clearInterval(id);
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
        }
        handleFinalSubmit(0);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [playActive, submitted, handleFinalSubmit, words, serverNowMs]);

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
    const id = window.setInterval(() => {
      inputElRef.current?.focus({ preventScroll: true });
    }, 400);
    return () => window.clearInterval(id);
  }, [playActive, submitted]);

  const pushWordResult = useCallback(
    (typed: string) => {
      const original = words[wordIndex]!;
      const elapsedMs = Math.max(0, Date.now() - wordStartRef.current);
      resultsRef.current = [...resultsRef.current, { original, typed, elapsedMs }];
    },
    [words, wordIndex],
  );

  const advanceWord = useCallback(
    (typed: string) => {
      void resume();
      const nextStreak = comboWords + 1;
      playWordComplete(nextStreak);
      pushWordResult(typed);
      setComboWords(nextStreak);
      setInput("");
      if (wordIndex >= words.length - 1) {
        handleFinalSubmit(
          Math.max(0, (roundEndMsRef.current - serverNowMs()) / 1000),
        );
        return;
      }
      setWordIndex((i) => i + 1);
      wordStartRef.current = Date.now();
    },
    [
      wordIndex,
      words.length,
      pushWordResult,
      handleFinalSubmit,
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
    setInput("");
    setBadInput(true);
    setRedPulse((n) => n + 1);
    window.setTimeout(() => setBadInput(false), 320);
  }, [playBuzzer, resume]);

  const flushCommittedInput = useCallback(
    (val: string) => {
      if (!playActive || submitted) return;
      const w = currentWord;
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
        onTypo();
        return;
      }

      if (val.length > prevLen) {
        const idx = val.length - 1;
        if (val[idx] === w[idx]) {
          setKeysTyped((k) => k + 1);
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

  const wordLayout =
    WORD_LAYOUTS[wordIndex % WORD_LAYOUTS.length] ?? WORD_LAYOUTS[0]!;
  const wordSizeClass =
    WORD_SIZE_CLASSES[wordIndex % WORD_SIZE_CLASSES.length] ??
    WORD_SIZE_CLASSES[0]!;

  const pulseScale =
    wordMotion === "PULSE_BEAT"
      ? 1 + 0.22 * Math.sin(beatPhase * Math.PI * 2)
      : 1;

  const renderWordInner = () => {
    if (wordMotion === "LETTER_DANCE") {
      return (
        <span className="mz-letter-dance mz-ko-word">
          {currentWord.split("").map((ch, i) => (
            <span key={`${i}-${ch}`}>{ch}</span>
          ))}
        </span>
      );
    }
    return <span className="mz-ko-word">{currentWord}</span>;
  };

  const wordMotionClass =
    wordMotion === "SPIN_360"
      ? "mz-word-fx-spin"
      : wordMotion === "WOBBLE"
        ? "mz-word-fx-wobble"
        : wordMotion === "SIDE_SLIDE"
          ? "mz-word-fx-side"
          : wordMotion === "VERT_BOUNCE"
            ? "mz-word-fx-vert"
            : wordMotion === "GHOST_FADE"
              ? "mz-word-fx-ghost"
              : wordMotion === "SHRINK_GROW"
                ? "mz-word-fx-shrink"
                : "";

  return (
    <div className="relative h-full w-full overflow-hidden text-white">
      <div className="mz-club-bg">
        <div className="mz-club-conic" />
        <div className="mz-club-conic mz-club-conic--rev" />
      </div>
      <div className="mz-club-crt" />
      <div className="mz-club-vignette" />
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

      <div className="mz-eq-col mz-eq-col--l" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className={`mz-eq-bar ${beatBurst ? "mz-eq-bar--pop" : ""}`}
            style={{ animationDelay: `${i * 40}ms` }}
          />
        ))}
      </div>
      <div className="mz-eq-col mz-eq-col--r" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className={`mz-eq-bar ${beatBurst ? "mz-eq-bar--pop" : ""}`}
            style={{ animationDelay: `${(5 - i) * 40}ms` }}
          />
        ))}
      </div>

      {comboWords >= 2 && playActive && !submitted && (
        <div className="mz-combo-mega" aria-hidden>
          ×{comboWords}
        </div>
      )}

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

      <header className="absolute top-0 left-0 right-0 z-20 px-3 pt-2 pb-1 flex flex-col gap-2">
        <div className="flex justify-between items-end mz-hud-pill text-[11px] text-white/70 uppercase">
          <div>
            <span className="text-[#1AFFFF]/90">KPM</span>
            <span className="ml-2 text-white tabular-nums text-sm">
              {kpm}
            </span>
          </div>
          <div className="text-center">
            <span className="text-[#1AFFFF]/90">Time</span>
            <span
              className={`ml-2 text-sm tabular-nums ${
                dangerTime ? "text-red-400 [text-shadow:0_0_12px_red]" : "text-white"
              }`}
            >
              {playActive ? timeLeft.toFixed(1) : "—"}
            </span>
          </div>
          <div className="text-right">
            <span className="text-[#1AFFFF]/90">Words</span>
            <span className="ml-2 text-white tabular-nums text-sm">
              {wordIndex + 1}/{words.length}
            </span>
          </div>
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

        <p className="text-center text-[10px] mz-font-mono text-white/40 tracking-[0.25em]">
          SET {roundNumber}/{totalRounds} · {RAVE_BPM} BPM · 1마디{" "}
          {MEASURE_SEC.toFixed(2)}s · 4/4
        </p>
      </header>

      <div
        className={`pointer-events-none absolute inset-x-0 top-20 bottom-44 z-10 flex px-3 sm:px-5 min-h-[9rem] ${wordLayout.flex}`}
        style={{ containerType: "size" }}
      >
        <div className={`relative max-w-[min(100%,34rem)] px-2 py-2 ${wordLayout.text}`}>
          <motion.div
            key={`${wordIndex}-${wordMotion}`}
            className="inline-block"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 22 }}
          >
            <div
              className={`inline-block ${wordSizeClass} px-3 py-2 sm:px-4 sm:py-3 rounded-2xl border border-transparent bg-black/20 backdrop-blur-sm ${wordMotion === "PULSE_BEAT" ? "" : wordMotionClass}`}
              style={{
                boxShadow: `0 0 36px color-mix(in srgb, #FF1F8F 22%, transparent)`,
                transform:
                  wordMotion === "PULSE_BEAT"
                    ? `scale(${pulseScale})`
                    : undefined,
              }}
            >
              {renderWordInner()}
            </div>
          </motion.div>
        </div>
      </div>

      <footer className="absolute bottom-0 left-0 right-0 z-30 px-4 pb-4 pt-2 bg-gradient-to-t from-black/80 to-transparent">
        <div className="flex justify-between text-[10px] mz-font-mono uppercase tracking-widest text-[#1AFFFF]/80 mb-2">
          <span>{wordMotion}</span>
          <span>
            Combo <span className="text-[#1AFFFF]">×{comboWords}</span>
          </span>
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
            disabled={submitted || !playActive}
            className={`w-full rounded-xl px-4 py-4 text-center text-2xl mz-font-mono bg-[#0F081A]/90 text-white placeholder:text-white/25 ${
              badInput ? "mz-input-neon--bad" : "mz-input-neon"
            } disabled:opacity-50`}
            placeholder={playActive ? "타이핑…" : "대기"}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </motion.div>
      </footer>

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

      {submitted && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 text-sm mz-font-mono text-white/70">
          전송 완료 — 결과 대기
        </div>
      )}
    </div>
  );
}
