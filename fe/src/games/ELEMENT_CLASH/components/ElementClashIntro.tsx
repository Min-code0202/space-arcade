import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ELEMENT_IMAGES } from "../assets";
import type { StartMinigamePayload } from "../socket/types";

interface ElementClashIntroProps {
  /**
   * matchInfo가 null이면 BE START 미수신 — "대기 중..." 표시.
   * 있으면 scheduledStartAt까지 카운트다운.
   */
  matchInfo: StartMinigamePayload | null;
  /**
   * BE 시계 기준 wall-clock 보정 함수. 미주입 시 Date.now() fallback.
   */
  getServerTime?: () => number;
}

/**
 * 게임 시작 전 인트로 화면. 룰 + 시각 가이드 + 카운트다운.
 * scheduledStartAt 도달 직전까지 노출되고, 도달 시 ElementClashApp이 ElementClashGame으로 전환.
 */
export function ElementClashIntro({
  matchInfo,
  getServerTime,
}: ElementClashIntroProps) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!matchInfo) {
      setSecondsLeft(null);
      return;
    }
    const nowFn = getServerTime ?? Date.now;
    const tick = () => {
      const ms = matchInfo.scheduledStartAt - nowFn();
      setSecondsLeft(Math.max(0, Math.ceil(ms / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [matchInfo, getServerTime]);

  return (
    <div className="absolute inset-0 flex items-center justify-center px-6 z-10">
      <motion.div
        initial={{ scale: 0.92, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 220, damping: 22 }}
        className="w-full max-w-md text-center rounded-2xl px-8 py-7"
        style={{
          background:
            "linear-gradient(135deg, rgba(62,39,35,0.92) 0%, rgba(93,64,55,0.85) 100%)",
          border: "2px solid rgba(251,191,36,0.45)",
          backdropFilter: "blur(12px)",
          boxShadow:
            "inset 0 1px 0 rgba(255,255,255,0.12), 0 12px 36px rgba(92,51,23,0.5), 0 0 60px rgba(251,191,36,0.18)",
        }}
      >
        {/* 제목 */}
        <h1
          className="text-5xl font-black mb-2"
          style={{
            color: "#fde047",
            textShadow:
              "-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000, 0 4px 8px rgba(0,0,0,0.5)",
          }}
        >
          원소팡
        </h1>
        <p className="text-amber-100/90 text-xl mb-7 tracking-wide font-semibold">
          같은 원소 3개를 맞춰 점수를 얻으세요
        </p>

        {/* 시각 가이드: 🔥 + 🔥 + 🔥 = 팡! */}
        <div className="flex items-center justify-center gap-2 mb-6">
          {[0, 1, 2].map((i) => (
            <motion.img
              key={i}
              src={ELEMENT_IMAGES["🔥"]}
              alt=""
              draggable={false}
              className="w-12 h-12 object-contain"
              style={{
                imageRendering: "pixelated",
                filter:
                  "drop-shadow(0 2px 4px rgba(0,0,0,0.5)) drop-shadow(0 0 10px #ff9aa288)",
              }}
              animate={{ y: [0, -4, 0] }}
              transition={{
                duration: 1.4,
                repeat: Infinity,
                delay: i * 0.18,
                ease: "easeInOut",
              }}
            />
          ))}
          <span className="text-2xl text-amber-200/80 mx-2">▶</span>
          <span
            className="text-3xl font-black tracking-wider"
            style={{
              color: "#fde047",
              textShadow:
                "0 0 14px #fbbf24, 0 0 28px #f59e0b, 0 3px 0 rgba(0,0,0,0.4)",
            }}
          >
            팡!
          </span>
        </div>

        {/* 핵심 룰 */}
        <ul className="text-left space-y-3 mb-7 text-amber-50/95 text-lg tracking-wide font-medium">
          <li className="flex items-start gap-2.5">
            <span className="text-amber-300 mt-1">●</span>
            <span>연쇄 콤보로 점수 폭발</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="text-amber-300 mt-1">●</span>
            <span>60초 동안 최고 점수에 도전</span>
          </li>
        </ul>

        {/* 카운트다운 */}
        <div
          className="rounded-xl py-3 px-4"
          style={{
            background: "rgba(0,0,0,0.3)",
            border: "1px solid rgba(251,191,36,0.3)",
          }}
        >
          {secondsLeft === null ? (
            <p className="text-white/60 text-xl">대기 중...</p>
          ) : secondsLeft > 0 ? (
            <p className="text-amber-100 text-xl font-bold tracking-wider">
              <motion.span
                key={secondsLeft}
                initial={{ scale: 1.4, color: "#fde047" }}
                animate={{ scale: 1, color: "#fef3c7" }}
                transition={{ duration: 0.3 }}
                className="inline-block tabular-nums text-3xl mr-1.5"
              >
                {secondsLeft}
              </motion.span>
              초 후 시작
            </p>
          ) : (
            <motion.p
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="text-4xl font-black"
              style={{
                color: "#4ade80",
                textShadow:
                  "-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 0 16px #4ade80",
              }}
            >
              시작!
            </motion.p>
          )}
        </div>
      </motion.div>
    </div>
  );
}
