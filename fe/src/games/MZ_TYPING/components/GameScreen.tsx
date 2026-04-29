import { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import type { TypingStartPayload } from "../socket/types";
import { TimerBar } from "./TimerBar";

interface GameScreenProps {
  roundData: TypingStartPayload;
  onSubmit: (text: string) => void;
}

export function GameScreen({ roundData, onSubmit }: GameScreenProps) {
  const { sentence, allowPaste, roundNumber, totalRounds, timer } = roundData;

  const durationSec = timer.durationSeconds;
  const startedAt = new Date(timer.serverStartedAt).getTime();
  const serverNow = new Date(timer.serverNow).getTime();
  const localOffsetRef = useRef(Date.now() - serverNow);

  const calcRemaining = () => {
    const nowElapsed = (Date.now() - localOffsetRef.current - startedAt) / 1000;
    return Math.max(0, durationSec - nowElapsed);
  };

  const [input, setInput] = useState("");
  const [timeLeft, setTimeLeft] = useState(calcRemaining);
  const [isShake, setIsShake] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  type SentenceEffect = "normal" | "corner" | "shake";
  // cqw/cqh: ShellAdapter의 containerType="size" 기준 — vw/vh 쓰면 overflow:hidden에 잘림
  const CORNER_POSITIONS = [
    { x: "30cqw",  y: "-20cqh" },
    { x: "-30cqw", y: "-20cqh" },
    { x: "30cqw",  y: "20cqh"  },
    { x: "-30cqw", y: "20cqh"  },
  ];
  const [sentenceEffect] = useState<SentenceEffect>(() => {
    const r = Math.random();
    if (r < 0.5) return "normal";
    if (r < 0.75) return "corner";
    return "shake";
  });
  const [cornerPos] = useState(
    () => CORNER_POSITIONS[Math.floor(Math.random() * CORNER_POSITIONS.length)],
  );

  const inputElRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef(false);
  const inputValueRef = useRef(input);
  useEffect(() => {
    inputValueRef.current = input;
  }, [input]);

  const handleSubmit = useCallback(
    (text: string) => {
      if (submitRef.current) return;
      submitRef.current = true;
      setSubmitted(true);
      onSubmit(text);
    },
    [onSubmit],
  );

  useEffect(() => {
    setInput("");
    setSubmitted(false);
    submitRef.current = false;
    localOffsetRef.current = Date.now() - serverNow;
    setTimeLeft(calcRemaining());
    inputElRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundNumber]);

  useEffect(() => {
    const interval = setInterval(() => {
      const remaining = calcRemaining();
      setTimeLeft(remaining);

      if (remaining <= 0) {
        clearInterval(interval);
        handleSubmit(inputValueRef.current);
      }
    }, 100);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleSubmit]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !submitted && input.trim().length > 0) {
      handleSubmit(input);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (submitted) return;
    const val = e.target.value;
    setInput(val);

    if (val.length > 0 && val.length <= sentence.length) {
      if (val[val.length - 1] !== sentence[val.length - 1]) {
        setIsShake(true);
        setTimeout(() => setIsShake(false), 200);
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (!allowPaste) {
      e.preventDefault();
    }
  };

  const renderSentence = () => {
    return sentence.split("").map((char, index) => {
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
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="flex flex-col items-center justify-center h-full p-6 w-full max-w-4xl mx-auto"
    >
      <div className="w-full flex justify-between items-center mb-8">
        <h2 className="text-3xl font-bold text-primary">
          라운드 {roundNumber}/{totalRounds}
        </h2>
      </div>

      <TimerBar current={timeLeft} max={durationSec} />

      <div className="my-16 text-center w-full">
        <motion.div
          className="mb-12"
          initial={
            sentenceEffect === "corner"
              ? { scale: 0.28, x: cornerPos.x, y: cornerPos.y }
              : { scale: 1, x: 0, y: 0 }
          }
          animate={
            sentenceEffect === "corner"
              ? { scale: 0.28, x: cornerPos.x, y: cornerPos.y }
              : sentenceEffect === "shake"
                ? { x: [-18, 18, -18, 18, -12, 12, -6, 6, 0] }
                : { scale: 1, x: 0, y: 0 }
          }
          transition={
            sentenceEffect === "shake"
              ? { repeat: Infinity, duration: 0.4, ease: "linear" }
              : { duration: 0 }
          }
        >
          <div className="text-4xl md:text-5xl font-mono tracking-wider p-8 bg-card/50 rounded-2xl border border-border shadow-inner min-h-[160px] flex items-center justify-center">
            <p className="text-center leading-relaxed">
              {renderSentence()}
            </p>
          </div>
        </motion.div>

        {!submitted && allowPaste && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="inline-flex items-center gap-2 px-5 py-2 mb-4 rounded-full text-sm font-bold tracking-wide bg-accent/20 text-accent border-2 border-accent/60 shadow-[0_0_18px_rgba(34,197,94,0.25)]"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>
              <rect x="9" y="3" width="6" height="4" rx="1"/>
            </svg>
            붙여넣기 허용!
          </motion.div>
        )}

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
            onPaste={handlePaste}
            disabled={submitted}
            className={`w-full bg-background border-2 p-6 text-3xl font-mono text-center rounded-xl focus:outline-none transition-colors disabled:opacity-60
              ${
                submitted
                  ? "border-muted"
                  : input.length > 0
                    ? input === sentence.substring(0, input.length)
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

        {submitted && (
          <p className="mt-4 text-muted-foreground text-sm">전송 완료! 결과를 기다려주세요..</p>
        )}
      </div>
    </motion.div>
  );
}
