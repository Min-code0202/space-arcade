import { rankFor } from "../data/ranks";
import { TOTAL_ROUNDS } from "../hooks/useDrawingGame";
import type { RoundResult } from "../types";
import { KO } from "../data/classes";

interface Props {
  totalScore: number;
  perRound: RoundResult[];
}

/**
 * 최종 결과 화면. 평균 점수로 등급 산정 + 라운드별 점수 리스트.
 * GamePage 셸이 onEnd 호출 후 minigame-result 화면으로 자연스럽게 넘어가므로
 * 이 화면은 짧게 노출되고 곧 사라진다.
 */
export function FinalView({ totalScore, perRound }: Props) {
  const avg = totalScore / TOTAL_ROUNDS;
  const finalRank = rankFor(avg);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "rgba(8, 4, 28, 0.92)",
        backdropFilter: "blur(12px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 20,
        color: "white",
        zIndex: 30,
      }}
    >
      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", letterSpacing: "0.4em" }}>
        FINAL RESULT
      </div>
      <div style={{ fontSize: 72, lineHeight: 1 }}>{finalRank.emoji}</div>
      <div style={{ fontSize: 32, fontWeight: 800, color: "#fde68a" }}>
        {finalRank.grade}등급 · {finalRank.title}
      </div>
      <div
        style={{
          fontSize: 64,
          fontWeight: 800,
          color: "#a78bfa",
          fontVariantNumeric: "tabular-nums",
          textShadow: "0 0 32px rgba(168,85,247,0.5)",
        }}
      >
        {totalScore.toFixed(1)}
        <span style={{ fontSize: 32, color: "rgba(255,255,255,0.5)" }}> / 300</span>
      </div>
      <div style={{ fontSize: 14, color: "rgba(255,255,255,0.75)" }}>"{finalRank.message}"</div>

      <div style={{ display: "flex", gap: 14, marginTop: 16 }}>
        {perRound.map((r, i) => {
          const rank = rankFor(r.score);
          return (
            <div
              key={i}
              style={{
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 12,
                padding: "12px 18px",
                minWidth: 140,
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", letterSpacing: "0.2em" }}>
                R{i + 1} · {KO[r.target] ?? r.target}
              </div>
              <div style={{ fontSize: 24, marginTop: 4 }}>{rank.emoji}</div>
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  color: "white",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {r.score.toFixed(1)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
