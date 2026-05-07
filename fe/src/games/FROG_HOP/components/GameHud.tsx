// 게임 진행 중 상단 HUD.
// 좌측: 타이틀 + InfoTooltip (i 버튼).
// 우측: 남은 시간 / 현재 시도 점수 / 최고 점수.

import { InfoTooltip } from "./InfoTooltip";

interface Props {
  remainingSec: number;
  currentScore: number;
  bestScore: number;
  combo: number;
  blinkInfo?: boolean;
}

export function GameHud({
  remainingSec,
  currentScore,
  bestScore,
  combo,
  blinkInfo,
}: Props) {
  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        padding: "16px 22px",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        pointerEvents: "none",
        zIndex: 10,
      }}
    >
      {/* 좌측 — 타이틀 + i 버튼 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          background: "rgba(8, 16, 28, 0.55)",
          padding: "8px 14px",
          borderRadius: 14,
          border: "1px solid rgba(255,255,255,0.15)",
          backdropFilter: "blur(6px)",
          pointerEvents: "auto",
        }}
      >
        <span
          style={{
            color: "white",
            fontWeight: 700,
            fontSize: 16,
            letterSpacing: "0.05em",
          }}
        >
          개구리 점프
        </span>
        <InfoTooltip blink={blinkInfo} />
      </div>

      {/* 우측 — HUD */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          alignItems: "flex-end",
          background: "rgba(8, 16, 28, 0.55)",
          padding: "10px 16px",
          borderRadius: 14,
          border: "1px solid rgba(255,255,255,0.15)",
          backdropFilter: "blur(6px)",
          minWidth: 180,
        }}
      >
        <HudRow
          label="남은 시간"
          value={`${remainingSec}s`}
          valueColor={remainingSec <= 10 ? "#ff6b6b" : "#ffd166"}
          big
        />
        <HudRow label="현재 점수" value={currentScore.toLocaleString()} />
        <HudRow
          label="최고 점수"
          value={bestScore.toLocaleString()}
          valueColor="#7be3c7"
        />
        {combo >= 2 && (
          <HudRow
            label="콤보"
            value={`x${combo}`}
            valueColor="#ff9f1c"
          />
        )}
      </div>
    </div>
  );
}

function HudRow({
  label,
  value,
  valueColor = "white",
  big = false,
}: {
  label: string;
  value: string;
  valueColor?: string;
  big?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        gap: 8,
        color: "white",
      }}
    >
      <span
        style={{
          fontSize: 11,
          letterSpacing: "0.18em",
          color: "rgba(255,255,255,0.55)",
          textTransform: "uppercase",
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: big ? 22 : 16,
          fontWeight: 700,
          color: valueColor,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </span>
    </div>
  );
}
