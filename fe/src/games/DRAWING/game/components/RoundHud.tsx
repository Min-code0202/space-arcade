import { KO } from "../data/classes";
import { TOTAL_ROUNDS } from "../hooks/useDrawingGame";

interface Props {
  roundIndex: number;
  target: string;
  secondsLeft: number;
  totalScore: number;
}

/**
 * 상단 HUD: 라운드 번호 + 키워드(타겟) + 30초 타이머 + 누적 점수.
 * 타이머 색은 30~11s 초록, 10~6s 노랑, 5~0s 빨강 깜빡임.
 */
export function RoundHud({ roundIndex, target, secondsLeft, totalScore }: Props) {
  const tone =
    secondsLeft <= 5 ? "danger" : secondsLeft <= 10 ? "warn" : "ok";
  const colors = {
    ok: "rgb(34, 197, 94)",
    warn: "rgb(234, 179, 8)",
    danger: "rgb(239, 68, 68)",
  } as const;

  return (
    <div
      style={{
        position: "absolute",
        top: 16,
        left: 16,
        right: 16,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        pointerEvents: "none",
        zIndex: 10,
      }}
    >
      <div
        style={{
          background: "rgba(15,23,42,0.7)",
          backdropFilter: "blur(8px)",
          borderRadius: 12,
          padding: "10px 18px",
          color: "rgba(255,255,255,0.85)",
          fontSize: 14,
          letterSpacing: "0.1em",
          fontWeight: 600,
        }}
      >
        ROUND {roundIndex + 1} / {TOTAL_ROUNDS}
      </div>

      <div
        style={{
          background: "rgba(79, 70, 229, 0.85)",
          backdropFilter: "blur(8px)",
          borderRadius: 16,
          padding: "14px 28px",
          color: "white",
          textAlign: "center",
          boxShadow: "0 4px 24px rgba(79, 70, 229, 0.5)",
        }}
      >
        <div
          style={{
            fontSize: 12,
            opacity: 0.85,
            letterSpacing: "0.2em",
            marginBottom: 4,
          }}
        >
          🎯 이 단어를 그리세요
        </div>
        <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1 }}>
          {KO[target] ?? target}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 8,
        }}
      >
        <div
          style={{
            background: "rgba(15,23,42,0.7)",
            backdropFilter: "blur(8px)",
            borderRadius: 12,
            padding: "8px 16px",
            color: colors[tone],
            fontSize: 28,
            fontWeight: 800,
            fontVariantNumeric: "tabular-nums",
            animation: tone === "danger" ? "drawingBlink 0.6s infinite" : undefined,
            minWidth: 80,
            textAlign: "center",
            boxShadow: `0 0 24px ${colors[tone]}55`,
          }}
        >
          {secondsLeft}s
        </div>
        <div
          style={{
            background: "rgba(15,23,42,0.7)",
            backdropFilter: "blur(8px)",
            borderRadius: 12,
            padding: "6px 14px",
            color: "rgba(255,255,255,0.85)",
            fontSize: 13,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          누적 <span style={{ color: "#fde68a", fontWeight: 700 }}>{totalScore.toFixed(1)}</span> / 300
        </div>
      </div>
    </div>
  );
}
