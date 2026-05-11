import { motion } from "framer-motion";
import { KO, EMOJI } from "../data/classes";
import { ROUND_SECONDS, TOTAL_ROUNDS } from "../hooks/useDrawingGame";

interface Props {
  roundIndex: number;
  target: string;
  secondsLeft: number;
  totalScore: number;
}

/**
 * 상단 HUD — 딸기우유 톤.
 *
 * 좌측: 라운드 캡슐 (핑크 배경)
 * 중앙: 키워드 박스 (노란 그라데이션 + 큰 이모지 + wiggle 애니메이션)
 * 우측: 점수 (핑크→노랑 그라데이션 텍스트)
 * 하단: 가로 타이머 게이지 (민트→노랑→코랄 그라데이션)
 */
export function RoundHud({ roundIndex, target, secondsLeft, totalScore }: Props) {
  const ratio = secondsLeft / ROUND_SECONDS;
  const urgent = secondsLeft <= 5;
  const warn = secondsLeft <= 10;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        // 우측 padding 60px — DrawingGame absolute MuteToggle(우상단 40px 버튼 + 16px 모서리 마진)과 안 겹치게.
        padding: "14px 60px 14px 22px",
        background: "rgba(255, 255, 255, 0.9)",
        backdropFilter: "blur(10px)",
        borderRadius: 24,
        border: "2px solid rgba(255, 107, 157, 0.15)",
        boxShadow: "0 4px 16px rgba(255, 107, 157, 0.12)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {/* 좌측 — 라운드 진행 점 */}
        <RoundDots roundIndex={roundIndex} />

        {/* 가운데 — 키워드 박스 (wiggle) */}
        <motion.div
          key={target}
          initial={{ scale: 0.6, opacity: 0, rotate: -8 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 280, damping: 16 }}
          style={{ flex: 1, display: "flex", justifyContent: "center" }}
        >
          <div
            style={{
              background: "linear-gradient(135deg, #ffd93d, #ffb347)",
              color: "#2d3748",
              padding: "10px 28px",
              borderRadius: 24,
              boxShadow: "0 8px 20px rgba(255, 217, 61, 0.4)",
              display: "flex",
              alignItems: "center",
              gap: 12,
              animation: "dgWiggle 3s ease-in-out infinite",
            }}
          >
            <span style={{ fontSize: 16, opacity: 0.85 }}>🎯 이 단어!</span>
            <span style={{ fontSize: 36, lineHeight: 1 }}>{EMOJI[target] ?? "❓"}</span>
            <span style={{ fontSize: 28, fontWeight: 400, letterSpacing: "0.02em" }}>
              {KO[target] ?? target}
            </span>
          </div>
        </motion.div>

        {/* 우측 — 누적 점수 */}
        <div style={{ textAlign: "right", minWidth: 130 }}>
          <div
            style={{
              fontSize: 12,
              color: "#718096",
              letterSpacing: "0.1em",
            }}
          >
            💎 누적 점수
          </div>
          <motion.div
            key={Math.floor(totalScore)}
            initial={{ scale: 1.25 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 280, damping: 14 }}
            style={{
              fontSize: 30,
              background: "linear-gradient(135deg, #ff6b9d, #ffd93d)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1.1,
              textShadow: "0 2px 8px rgba(255, 107, 157, 0.15)",
            }}
          >
            {Math.round(totalScore)}
          </motion.div>
        </div>
      </div>

      {/* 타이머 가로 게이지 */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ fontSize: 16 }}>⏰</span>
        <div
          style={{
            flex: 1,
            height: 12,
            background: "#ffe4ec",
            borderRadius: 999,
            overflow: "hidden",
            position: "relative",
          }}
        >
          <div
            style={{
              width: `${Math.max(0, ratio * 100)}%`,
              height: "100%",
              background: urgent
                ? "linear-gradient(90deg, #ff6b6b, #ff8e8e)"
                : warn
                  ? "linear-gradient(90deg, #ffd93d, #ffb347)"
                  : "linear-gradient(90deg, #6bcb77, #ffd93d)",
              transition: "width 0.25s linear, background 0.3s ease",
              borderRadius: 999,
              boxShadow: urgent ? "0 0 12px rgba(255, 107, 107, 0.6)" : undefined,
              animation: urgent ? "dgUrgentPulse 0.5s infinite" : undefined,
            }}
          />
        </div>
        <span
          style={{
            fontSize: 24,
            color: urgent ? "#ff6b6b" : warn ? "#e08800" : "#2d3748",
            fontVariantNumeric: "tabular-nums",
            minWidth: 50,
            textAlign: "right",
            animation: urgent ? "dgUrgentPulse 0.5s infinite" : undefined,
          }}
        >
          {secondsLeft}s
        </span>
      </div>
    </div>
  );
}

/**
 * 라운드 진행 점 — TOTAL_ROUNDS개 점.
 * 완료된 라운드: 핑크 (꽉찬)
 * 현재 라운드: 노랑 (글로우 + 펄스)
 * 미진행: 연한 핑크
 */
function RoundDots({ roundIndex }: { roundIndex: number }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 14px",
        background: "white",
        borderRadius: 999,
        border: "2px solid #ffe4ec",
        boxShadow: "0 2px 8px rgba(255, 107, 157, 0.1)",
      }}
    >
      <span style={{ fontSize: 12, color: "#718096" }}>🎨 라운드</span>
      <div style={{ display: "flex", gap: 6 }}>
        {Array.from({ length: TOTAL_ROUNDS }).map((_, i) => {
          const isCompleted = i < roundIndex;
          const isActive = i === roundIndex;
          return (
            <span
              key={i}
              style={{
                width: 11,
                height: 11,
                borderRadius: "50%",
                background: isCompleted
                  ? "#ff6b9d"
                  : isActive
                    ? "#ffd93d"
                    : "#ffd6e1",
                boxShadow: isActive ? "0 0 10px rgba(255, 217, 61, 0.85)" : undefined,
                animation: isActive ? "dgPulseDot 1.5s ease-in-out infinite" : undefined,
                transition: "all 0.3s",
              }}
            />
          );
        })}
      </div>
      <span
        style={{
          fontSize: 13,
          color: "#e84b83",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {roundIndex + 1} / {TOTAL_ROUNDS}
      </span>
    </div>
  );
}
