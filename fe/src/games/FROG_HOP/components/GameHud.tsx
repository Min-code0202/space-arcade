// 게임 진행 중 상단 HUD.
// 좌측: 실시간 랭킹 보드 (top N + 내 row 하이라이팅) + i 인포 툴팁 (옆에 붙여서)
// 우측: 남은 시간 / 현재 점수 / 최고 점수
//
// liveRanking은 GameModuleProps에서 내려와 FrogHopGame을 통해 전달.

import type { RankEntry } from "../../../types/game";
import { InfoTooltip } from "./InfoTooltip";

interface Props {
  remainingSec: number;
  currentScore: number;
  bestScore: number;
  blinkInfo?: boolean;
  liveRanking?: RankEntry[];
  myNickname?: string;
}

export function GameHud({
  remainingSec,
  currentScore,
  bestScore,
  blinkInfo,
  liveRanking = [],
  myNickname = "",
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
      {/* 좌측 — 실시간 랭킹 보드 + i 툴팁 옆에 붙임 */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
          pointerEvents: "auto",
        }}
      >
        <LiveRankingBoard rankings={liveRanking} myNickname={myNickname} />
        <div style={{ paddingTop: 8 }}>
          <InfoTooltip blink={blinkInfo} />
        </div>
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
      </div>
    </div>
  );
}

// 좌상단 — 셸이 내려준 누적 랭킹(GAME_INTERMEDIATE_RANK 기반)을 top 5 + 내 row 보여줌.
function LiveRankingBoard({
  rankings,
  myNickname,
}: {
  rankings: RankEntry[];
  myNickname: string;
}) {
  if (!rankings || rankings.length === 0) {
    return (
      <div
        style={{
          background: "rgba(8, 16, 28, 0.55)",
          padding: "10px 14px",
          borderRadius: 14,
          border: "1px solid rgba(255,255,255,0.15)",
          backdropFilter: "blur(6px)",
          color: "rgba(255,255,255,0.6)",
          fontSize: 12,
          letterSpacing: "0.15em",
          minWidth: 200,
        }}
      >
        랭킹 대기 중
      </div>
    );
  }
  const me = rankings.find((r) => r.nickname === myNickname);
  const myRank = me?.rank ?? 0;
  const meInTop3 = myRank > 0 && myRank <= 3;
  const top3 = rankings.slice(0, 3);
  const showSelfRow = !meInTop3 && me !== undefined;
  return (
    <div
      style={{
        background: "rgba(8, 16, 28, 0.6)",
        padding: "10px 12px",
        borderRadius: 14,
        border: "1px solid rgba(255,255,255,0.15)",
        backdropFilter: "blur(6px)",
        minWidth: 200,
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <div
        style={{
          fontSize: 10,
          letterSpacing: "0.3em",
          color: "rgba(167,233,192,0.8)",
          fontWeight: 600,
          marginBottom: 2,
        }}
      >
        실시간 랭킹
      </div>
      {top3.map((r) => (
        <RankRowMini
          key={`top-${r.nickname}-${r.rank}`}
          row={r}
          isMe={r.nickname === myNickname}
        />
      ))}
      {showSelfRow && me && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              margin: "1px 2px",
              color: "rgba(255,255,255,0.25)",
              fontSize: 9,
              letterSpacing: "0.2em",
            }}
          >
            <div
              style={{
                flex: 1,
                height: 1,
                background: "rgba(255,255,255,0.1)",
              }}
            />
            <span>···</span>
            <div
              style={{
                flex: 1,
                height: 1,
                background: "rgba(255,255,255,0.1)",
              }}
            />
          </div>
          <RankRowMini row={me} isMe />
        </>
      )}
    </div>
  );
}

function RankRowMini({
  row,
  isMe,
}: {
  row: RankEntry;
  isMe: boolean;
}) {
  const rankColor =
    row.rank === 1
      ? "#ffd54a"
      : row.rank === 2
        ? "#d8e2ec"
        : row.rank === 3
          ? "#e5a064"
          : "rgba(255,255,255,0.5)";
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "26px 1fr auto",
        alignItems: "center",
        gap: 8,
        padding: "3px 6px",
        borderRadius: 6,
        background: isMe ? "rgba(255,221,102,0.18)" : "transparent",
        border: isMe
          ? "1px solid rgba(255,221,102,0.5)"
          : "1px solid transparent",
      }}
    >
      <span
        style={{
          fontWeight: 800,
          fontSize: 11,
          color: rankColor,
          textAlign: "center",
        }}
      >
        #{row.rank}
      </span>
      <span
        style={{
          fontSize: 11,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          color: isMe ? "#fff7b3" : "rgba(255,255,255,0.85)",
          fontWeight: isMe ? 700 : 500,
        }}
      >
        {row.nickname}
      </span>
      <span
        style={{
          fontSize: 11,
          fontVariantNumeric: "tabular-nums",
          color: isMe ? "#fff7b3" : "rgba(255,255,255,0.7)",
          fontWeight: isMe ? 700 : 500,
        }}
      >
        {row.score.toLocaleString()}
      </span>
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
