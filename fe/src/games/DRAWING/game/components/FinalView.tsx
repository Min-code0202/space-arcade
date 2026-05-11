import { motion } from "framer-motion";
import { useEffect } from "react";
import { rankFor, type Rank } from "../data/ranks";
import { MAX_TOTAL_SCORE, TOTAL_ROUNDS } from "../hooks/useDrawingGame";
import type { RoundResult } from "../types";
import { KO, EMOJI } from "../data/classes";
import { fireBigBurst, fireMediumBurst } from "../utils/confetti";

/** 등급별 카드 스타일 — S 노랑 / A 핑크 / B 민트 / C 하늘 / D, F 회색. */
function gradeCardStyle(grade: Rank["grade"]) {
  switch (grade) {
    case "S":
      return {
        background: "linear-gradient(135deg, #fff8e1, #ffffff)",
        border: "#ffd700",
        shadow: "0 6px 18px rgba(255, 215, 0, 0.32)",
        scoreColor: "#b8860b",
        gradeColor: "#b8860b",
      };
    case "A":
      return {
        background: "linear-gradient(135deg, #fff0f5, #ffffff)",
        border: "#ff6b9d",
        shadow: "0 6px 18px rgba(255, 107, 157, 0.25)",
        scoreColor: "#e84b83",
        gradeColor: "#e84b83",
      };
    case "B":
      return {
        background: "linear-gradient(135deg, #f0fff0, #ffffff)",
        border: "#6bcb77",
        shadow: "0 6px 18px rgba(107, 203, 119, 0.22)",
        scoreColor: "#3a9648",
        gradeColor: "#3a9648",
      };
    case "C":
      return {
        background: "linear-gradient(135deg, #f0f8ff, #ffffff)",
        border: "#87ceeb",
        shadow: "0 6px 18px rgba(135, 206, 235, 0.22)",
        scoreColor: "#3a7ca5",
        gradeColor: "#3a7ca5",
      };
    case "D":
    case "F":
    default:
      return {
        background: "#fafafa",
        border: "#cbd5e0",
        shadow: "0 4px 12px rgba(0, 0, 0, 0.06)",
        scoreColor: "#718096",
        gradeColor: "#a0aec0",
      };
  }
}

interface Props {
  totalScore: number;
  perRound: RoundResult[];
}

/**
 * 최종 결과 — 딸기우유 톤.
 * 큰 트로피 이모지(celebrate) + 그라데이션 점수 + 라운드별 카드(등급별 색상).
 */
export function FinalView({ totalScore, perRound }: Props) {
  const avg = totalScore / TOTAL_ROUNDS;
  const finalRank = rankFor(avg);

  // 게임 종료 화면 등장 시 평균 등급에 따라 색종이.
  useEffect(() => {
    if (finalRank.grade === "S") fireBigBurst();
    else if (finalRank.grade === "A") fireMediumBurst();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "rgba(255, 245, 247, 0.96)",
        backdropFilter: "blur(12px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        zIndex: 30,
        padding: "30px 60px",
      }}
    >
      <div style={{ fontSize: 12, color: "#ff6b9d", letterSpacing: "0.3em" }}>
        🎉 GAME RESULT
      </div>

      <motion.div
        initial={{ scale: 0, rotate: -180 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.1 }}
        style={{
          fontSize: 96,
          lineHeight: 1,
          animation: "dgCelebrate 0.8s ease-out 0.5s",
        }}
      >
        {finalRank.emoji}
      </motion.div>

      <div
        style={{
          fontSize: 32,
          color: "#e84b83",
          marginTop: -4,
        }}
      >
        {finalRank.grade}등급 · {finalRank.title}
      </div>

      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 240, delay: 0.4 }}
        style={{
          background: "linear-gradient(135deg, #ff6b9d, #ffd93d)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          backgroundClip: "text",
          fontSize: 88,
          lineHeight: 1.1,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {Math.round(totalScore)}
        <span style={{ fontSize: 36, color: "#a0aec0" }}> / {MAX_TOTAL_SCORE}</span>
      </motion.div>

      <div style={{ fontSize: 16, color: "#718096" }}>"{finalRank.message}"</div>

      {/* 라운드별 카드 — 등급별 색상 */}
      <div style={{ display: "flex", gap: 14, marginTop: 16, flexWrap: "wrap", justifyContent: "center" }}>
        {perRound.map((r, i) => {
          const rank = rankFor(r.score);
          const style = gradeCardStyle(rank.grade);
          return (
            <motion.div
              key={i}
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.6 + i * 0.1, type: "spring", stiffness: 280 }}
              style={{
                background: style.background,
                borderRadius: 20,
                padding: "14px 18px",
                minWidth: 130,
                textAlign: "center",
                border: `2px solid ${style.border}`,
                boxShadow: style.shadow,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: "#a0aec0",
                  letterSpacing: "0.1em",
                  marginBottom: 4,
                }}
              >
                R{i + 1} · {EMOJI[r.target] ?? ""} {KO[r.target] ?? r.target}
              </div>
              <div style={{ fontSize: 30, marginTop: 2 }}>{rank.emoji}</div>
              <div
                style={{
                  fontSize: 26,
                  color: style.scoreColor,
                  fontVariantNumeric: "tabular-nums",
                  marginTop: 2,
                }}
              >
                {Math.round(r.score)}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: style.gradeColor,
                  letterSpacing: "0.15em",
                  marginTop: 2,
                }}
              >
                {rank.grade}등급
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
