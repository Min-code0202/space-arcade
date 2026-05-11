import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { KO, EMOJI } from "../data/classes";
import type { Prediction } from "../types";

interface Props {
  target: string;
  /** 실시간 Top-K 예측. null이면 "아직 추측 중" 상태. AI 멘트/Top-3는 이걸 기준 (떨어질 수 있음). */
  predictions: Prediction[] | null;
  /** 라운드 동안 정답 클래스의 max 확률 (0~1). 게이지/점수는 이걸 기준 — 떨어지지 않음. */
  maxProb: number;
  /** maxProb로부터 derive된 현재 라운드 점수 (떨어지지 않음). */
  currentScore: number;
}

/**
 * 우측 AI 패널 — 딸기우유 톤.
 *
 * 흰 카드 + 핑크 보더 + 큰 AI 캐릭터 (둥실둥실) + 말풍선 + 핑크 점수 박스.
 *
 * 두 가지 정보 분리:
 *   1. AI 현재 추측 — 현재 prediction 기준 (떨어질 수 있음, 자연스러운 AI 반응)
 *   2. 내 라운드 점수 — maxProb 기준 (떨어지지 않음, max 갱신 시 spring + 노란 flash)
 */
export function AIThinkingPanel({ target, predictions, maxProb, currentScore }: Props) {
  const topPred = predictions?.[0] ?? null;
  const currentTargetPred = predictions?.find((p) => p.className === target) ?? null;
  const currentTargetPct = currentTargetPred ? currentTargetPred.prob * 100 : 0;
  const maxPct = maxProb * 100;
  const isTargetTop = topPred?.className === target;

  // 최고점 갱신 감지 → +delta floating + 패널 글로우 flash
  const prevScoreRef = useRef(0);
  const [pulses, setPulses] = useState<Array<{ id: number; delta: number }>>([]);
  const pulseIdRef = useRef(0);
  const [flashKey, setFlashKey] = useState(0);

  useEffect(() => {
    const prev = prevScoreRef.current;
    if (currentScore > prev) {
      const delta = currentScore - prev;
      if (delta >= 1) {
        const id = ++pulseIdRef.current;
        setPulses((arr) => [...arr, { id, delta }]);
        window.setTimeout(() => {
          setPulses((arr) => arr.filter((p) => p.id !== id));
        }, 1200);
      }
      setFlashKey((k) => k + 1);
    }
    prevScoreRef.current = currentScore;
  }, [currentScore]);

  useEffect(() => {
    prevScoreRef.current = 0;
    setPulses([]);
  }, [target]);

  // AI 표정 — 현재 prediction 기준. 사용자 가이드 매핑.
  // 0(미시작) 😐 / >0 🤔 / 30+ 🧐 / 60+ 😊 / 80+ 🤩
  const aiFace = (() => {
    if (!predictions) return "😐";
    if (currentTargetPct >= 80) return "🤩";
    if (currentTargetPct >= 60) return "😊";
    if (currentTargetPct >= 30) return "🧐";
    if (currentTargetPct > 0) return "🤔";
    return "🤔"; // 그림은 있는데 정답 클래스 추측 못 한 경우 — Top-1이 다른 거
  })();

  return (
    <div
      style={{
        position: "relative",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: 18,
        background: "linear-gradient(180deg, #ffffff 0%, #fff5f7 100%)",
        borderRadius: 24,
        border: "3px solid #ffc2d7",
        boxShadow: "0 8px 24px rgba(255, 107, 157, 0.15)",
        overflow: "hidden",
      }}
    >
      {/* 최고점 갱신 시 노란 glow flash */}
      <AnimatePresence>
        <motion.div
          key={`flash-${flashKey}`}
          initial={{ opacity: 0.55 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: "radial-gradient(circle at 50% 30%, rgba(255, 217, 61, 0.45), transparent 65%)",
          }}
        />
      </AnimatePresence>

      <div
        style={{
          fontSize: 13,
          color: "#ff6b9d",
          letterSpacing: "0.15em",
          textAlign: "center",
        }}
      >
        🤖 AI THINKING
      </div>

      {/* AI 캐릭터 (큰 이모지 + float) */}
      <div style={{ textAlign: "center" }}>
        <div
          key={aiFace}
          style={{
            fontSize: 72,
            lineHeight: 1,
            animation: "dgFloat 3s ease-in-out infinite",
          }}
        >
          {aiFace}
        </div>
      </div>

      {/* 말풍선 — AI 멘트 */}
      <div
        style={{
          position: "relative",
          background: "#fff5f7",
          borderRadius: 16,
          padding: "12px 16px",
          fontSize: 15,
          color: "#2d3748",
          textAlign: "center",
          marginTop: 6,
        }}
      >
        {/* 말풍선 꼬리 */}
        <span
          style={{
            position: "absolute",
            top: -8,
            left: "50%",
            transform: "translateX(-50%)",
            width: 0,
            height: 0,
            borderLeft: "8px solid transparent",
            borderRight: "8px solid transparent",
            borderBottom: "8px solid #fff5f7",
          }}
        />
        {comment({ predictions, target, isTargetTop, currentTargetPct })}
      </div>

      {/* 현재 라운드 점수 — maxProb 기준 (떨어지지 않음) */}
      {maxProb > 0 && (
        <div
          style={{
            position: "relative",
            background: "linear-gradient(135deg, #ffe4ec, #fff5e7)",
            borderRadius: 16,
            padding: "10px 16px",
            textAlign: "center",
            border: "2px solid #ffc2d7",
          }}
        >
          <div
            style={{
              fontSize: 12,
              color: "#e84b83",
              letterSpacing: "0.05em",
            }}
          >
            현재 점수 (최고점)
          </div>
          <motion.div
            key={currentScore}
            initial={{ scale: 1.3 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 280, damping: 12 }}
            style={{
              fontSize: 40,
              background: "linear-gradient(135deg, #ff6b9d, #ffd93d)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1.1,
            }}
          >
            {Math.round(currentScore)}
          </motion.div>

          {/* +delta floating texts */}
          <AnimatePresence>
            {pulses.map((p) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 8, scale: 0.9 }}
                animate={{ opacity: 1, y: -28, scale: 1 }}
                exit={{ opacity: 0, y: -44 }}
                transition={{ duration: 1.0, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  position: "absolute",
                  top: 6,
                  right: 14,
                  color: "#6bcb77",
                  fontSize: 20,
                  pointerEvents: "none",
                  textShadow: "0 0 12px rgba(107, 203, 119, 0.6)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                +{Math.round(p.delta)}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* 정답 확신도 게이지 — maxProb 기준 */}
      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            marginBottom: 6,
            fontSize: 12,
            color: "#718096",
          }}
        >
          {/* 정답 이모지 노출 X — 따라 그리기 방지. KO만 표시. */}
          <span>{KO[target] ?? target} 최고</span>
          <span
            style={{
              fontSize: 16,
              color: maxPct >= 80 ? "#6bcb77" : maxPct >= 50 ? "#e84b83" : "#2d3748",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {Math.round(maxPct)}%
          </span>
        </div>
        <div
          style={{
            height: 10,
            background: "#ffe4ec",
            borderRadius: 999,
            overflow: "hidden",
            position: "relative",
          }}
        >
          <div
            style={{
              width: `${Math.min(100, maxPct)}%`,
              height: "100%",
              background:
                maxPct >= 80
                  ? "linear-gradient(90deg, #6bcb77, #ffd93d)"
                  : "linear-gradient(90deg, #ff6b9d, #ffb347)",
              transition: "width 0.35s ease, background 0.3s ease",
              borderRadius: 999,
            }}
          />
          {/* 현재 확률 마커 — max보다 낮을 때만 */}
          {currentTargetPct > 0 && currentTargetPct < maxPct && (
            <div
              style={{
                position: "absolute",
                left: `${currentTargetPct}%`,
                top: -3,
                height: 16,
                width: 2,
                background: "rgba(45, 55, 72, 0.5)",
                borderRadius: 2,
              }}
            />
          )}
        </div>
      </div>

      {/* Top-3 후보 */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, marginTop: 2 }}>
        <div style={{ fontSize: 11, color: "#a0aec0", letterSpacing: "0.1em" }}>
          AI가 본 다른 후보
        </div>
        {(predictions ?? []).slice(0, 3).map((p) => {
          const isTarget = p.className === target;
          const pct = Math.round(p.prob * 100);
          return (
            <div
              key={p.className}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 36px",
                alignItems: "center",
                gap: 8,
                padding: "5px 10px",
                borderRadius: 10,
                background: isTarget ? "#dff7e4" : "#fafafa",
                fontSize: 13,
                color: isTarget ? "#3a9648" : "#4a5568",
                border: isTarget ? "1px solid #a8e6b3" : "1px solid transparent",
              }}
            >
              <span>
                {EMOJI[p.className] ?? "❓"} {KO[p.className] ?? p.className}
              </span>
              <span
                style={{
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {pct}%
              </span>
            </div>
          );
        })}
        {!predictions && (
          <div
            style={{
              color: "#a0aec0",
              fontSize: 13,
              padding: "8px 4px",
              textAlign: "center",
            }}
          >
            그림을 그리기 시작하면…
          </div>
        )}
      </div>
    </div>
  );
}

function comment({
  predictions,
  target,
  isTargetTop,
  currentTargetPct,
}: {
  predictions: Prediction[] | null;
  target: string;
  isTargetTop: boolean;
  currentTargetPct: number;
}): string {
  if (!predictions || predictions.length === 0) return "그려보세요!";
  const top = predictions[0];
  const ko = KO[target] ?? target;
  // 사용자 가이드 매핑: 80+ 완벽 / 60+ 같아요 / 40+ 거의 / 20+ 비슷한가 / >0 뭐를?
  if (isTargetTop) {
    if (currentTargetPct >= 80) return `완벽한 ${ko}이에요!`;
    if (currentTargetPct >= 60) return `${ko} 같아요!`;
    if (currentTargetPct >= 40) return "거의 다 됐어요!";
    if (currentTargetPct >= 20) return "음… 비슷한가?";
    return `${ko}인가요?`;
  }
  return `${KO[top.className] ?? top.className} 같은데… 🤔`;
}
