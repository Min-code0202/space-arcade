import { KO } from "../data/classes";
import { rankFor } from "../data/ranks";
import type { LiveParticipant, RoundResult } from "../types";
import { AIPreview } from "./AIPreview";

interface Props {
  result: RoundResult;
  /** 누적 점수 기준 다른 플레이어 랭킹. dev에선 mock 데이터. */
  liveRanking: LiveParticipant[];
  myNickname: string;
}

/**
 * 라운드 종료 화면 (5초간 노출).
 *
 * 구성:
 *   - 좌측: 등급 호칭 + 라운드 점수 + 메시지
 *   - 가운데: AI Top-5 추측
 *   - 우측: AI가 본 28×28 미리보기
 *   - 하단: 현재 누적 랭킹
 */
export function RoundResultView({ result, liveRanking, myNickname }: Props) {
  const rank = rankFor(result.score);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "rgba(8, 4, 28, 0.85)",
        backdropFilter: "blur(12px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 60px",
        gap: 24,
        color: "white",
        zIndex: 20,
      }}
    >
      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", letterSpacing: "0.4em" }}>
        ROUND RESULT
      </div>

      {/* 상단 — 등급 + 점수 */}
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 64, lineHeight: 1 }}>{rank.emoji}</div>
        <div
          style={{
            fontSize: 28,
            fontWeight: 800,
            marginTop: 6,
            color: "#fde68a",
          }}
        >
          {rank.grade}등급 · {rank.title}
        </div>
        <div
          style={{
            fontSize: 56,
            fontWeight: 800,
            color: "#a78bfa",
            fontVariantNumeric: "tabular-nums",
            marginTop: 4,
          }}
        >
          +{result.score.toFixed(1)}점
        </div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", marginTop: 4 }}>
          "{rank.message}"
        </div>
      </div>

      {/* 가운데 — Top-5 + AI 미리보기 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr auto",
          gap: 36,
          alignItems: "center",
          width: "100%",
          maxWidth: 760,
        }}
      >
        <TopKPanel target={result.target} predictions={result.predictions} />
        <AIPreview preview={result.preview} />
      </div>

      {/* 하단 — 누적 랭킹 */}
      <RankingPanel ranking={liveRanking} myNickname={myNickname} />
    </div>
  );
}

function TopKPanel({
  target,
  predictions,
}: {
  target: string;
  predictions: RoundResult["predictions"];
}) {
  return (
    <div
      style={{
        background: "rgba(255,255,255,0.05)",
        border: "1px solid rgba(255,255,255,0.12)",
        borderRadius: 14,
        padding: 16,
      }}
    >
      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", letterSpacing: "0.2em", marginBottom: 10 }}>
        AI 추측 TOP 5
      </div>
      {predictions.length === 0 ? (
        <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, padding: "8px 0" }}>
          빈 캔버스
        </div>
      ) : (
        predictions.slice(0, 5).map((p, i) => {
          const pct = (p.prob * 100).toFixed(1);
          const isTarget = p.className === target;
          return (
            <div
              key={p.className}
              style={{
                display: "grid",
                gridTemplateColumns: "24px 1fr 60px",
                alignItems: "center",
                gap: 10,
                padding: "6px 0",
                color: isTarget ? "#34d399" : "rgba(255,255,255,0.85)",
                fontWeight: isTarget ? 700 : 400,
                fontSize: 14,
              }}
            >
              <span style={{ color: "rgba(255,255,255,0.4)" }}>{i + 1}</span>
              <span>
                {KO[p.className] ?? p.className}
                {isTarget && <span style={{ marginLeft: 6 }}>✓</span>}
              </span>
              <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{pct}%</span>
            </div>
          );
        })
      )}
    </div>
  );
}

function RankingPanel({
  ranking,
  myNickname,
}: {
  ranking: LiveParticipant[];
  myNickname: string;
}) {
  const sorted = [...ranking].sort((a, b) => b.totalScore - a.totalScore).slice(0, 5);
  return (
    <div
      style={{
        background: "rgba(255,255,255,0.05)",
        border: "1px solid rgba(255,255,255,0.12)",
        borderRadius: 14,
        padding: "12px 20px",
        width: "100%",
        maxWidth: 720,
      }}
    >
      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", letterSpacing: "0.2em", marginBottom: 8 }}>
        누적 랭킹
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {sorted.map((p, i) => {
          const isMe = p.nickname === myNickname;
          return (
            <div
              key={p.nickname}
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                padding: "6px 14px",
                borderRadius: 10,
                background: isMe ? "rgba(168,85,247,0.25)" : "rgba(255,255,255,0.04)",
                border: isMe ? "1px solid rgba(168,85,247,0.6)" : "1px solid transparent",
                fontSize: 13,
                color: isMe ? "white" : "rgba(255,255,255,0.75)",
                fontWeight: isMe ? 600 : 400,
              }}
            >
              <span style={{ color: "rgba(255,255,255,0.4)" }}>#{i + 1}</span>
              <span>{p.nickname}</span>
              <span style={{ color: "#fde68a", fontVariantNumeric: "tabular-nums" }}>
                {p.totalScore.toFixed(1)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
