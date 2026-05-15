import { motion } from "framer-motion";
import { useEffect } from "react";
import { rankFor } from "../data/ranks";
import { MAX_TOTAL_SCORE } from "../hooks/useDrawingGame";
import type { DrawingRankEntry } from "../types";
import { fireBigBurst, fireMediumBurst } from "../utils/confetti";

interface Props {
  /** 게임 참여자 전체 누적 랭킹 (BE의 DRAWING_END leaderboard). */
  leaderboard: DrawingRankEntry[];
  myNickname: string;
}

/**
 * 최종 결과 — 모든 유저 누적 랭킹 표시.
 *
 * 핑크 톤 오버레이 + 큰 트로피(평균 등급) + 내 점수/등수 강조 + 전체 랭킹 표.
 * 라운드별 카드(perRound) 제거 — 자기 점수가 아니라 참여자 비교를 보여주는 게 의도.
 */
export function FinalView({ leaderboard, myNickname }: Props) {
  // 내 행 찾아서 강조용 정보 추출.
  const me = leaderboard.find((e) => e.nickname === myNickname);
  const myScore = me?.totalScore ?? 0;
  const myRank = me?.rank ?? 0;
  // 내 점수 기준 등급 — 자기 평가용 호칭은 유지 (S/A/B/C/D/F).
  const myGrade = rankFor(myScore / 5); // 5라운드 평균

  // 등장 시 등급에 따라 색종이.
  useEffect(() => {
    if (myGrade.grade === "S") fireBigBurst();
    else if (myGrade.grade === "A") fireMediumBurst();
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

      {/* 트로피 + 내 등급/순위 */}
      <motion.div
        initial={{ scale: 0, rotate: -180 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.1 }}
        style={{
          fontSize: 88,
          lineHeight: 1,
          animation: "dgCelebrate 0.8s ease-out 0.5s",
        }}
      >
        {myGrade.emoji}
      </motion.div>

      <div
        style={{
          fontSize: 26,
          color: "#e84b83",
          marginTop: -4,
        }}
      >
        {myGrade.grade}등급 · {myGrade.title}
      </div>

      {/* 내 점수 + 순위 */}
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 240, delay: 0.4 }}
        style={{ display: "flex", alignItems: "baseline", gap: 16 }}
      >
        <span
          style={{
            background: "linear-gradient(135deg, #ff6b9d, #ffd93d)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
            fontSize: 72,
            lineHeight: 1.1,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {Math.round(myScore)}
        </span>
        <span style={{ fontSize: 28, color: "#a0aec0" }}>/ {MAX_TOTAL_SCORE}</span>
        {myRank > 0 && (
          <span
            style={{
              fontSize: 32,
              fontWeight: 700,
              color: "#ff6b9d",
              marginLeft: 24,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {myRank}위
          </span>
        )}
      </motion.div>

      {/* 전체 랭킹 표 — TOP 5 + 내가 5위 밖이면 내 행 별도 표시. */}
      {(() => {
        const top = leaderboard.slice(0, 5);
        const inTop = top.some((e) => e.nickname === myNickname);
        const meRow = !inTop ? leaderboard.find((e) => e.nickname === myNickname) : null;
        return (
          <div
            style={{
              marginTop: 12,
              background: "white",
              borderRadius: 24,
              padding: "18px 28px",
              minWidth: 480,
              maxWidth: 720,
              border: "2px solid #ffe4ec",
              boxShadow: "0 8px 24px rgba(255, 107, 157, 0.15)",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "#ff6b9d",
                letterSpacing: "0.25em",
                marginBottom: 10,
                textAlign: "center",
              }}
            >
              🏆 전체 랭킹
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {top.map((e, i) => (
                <LeaderboardRow
                  key={`${e.nickname}-${e.rank}`}
                  entry={e}
                  isMe={e.nickname === myNickname}
                  animDelay={0.6 + i * 0.08}
                />
              ))}
              {meRow && (
                <>
                  <div
                    style={{
                      textAlign: "center",
                      color: "#cbd5e0",
                      padding: "2px 0",
                      fontSize: 20,
                      letterSpacing: 4,
                      lineHeight: 1,
                    }}
                    aria-hidden
                  >
                    ⋯
                  </div>
                  <LeaderboardRow
                    key={`${meRow.nickname}-${meRow.rank}-self`}
                    entry={meRow}
                    isMe
                    animDelay={0.6 + top.length * 0.08}
                  />
                </>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function LeaderboardRow({
  entry,
  isMe,
  animDelay,
}: {
  entry: DrawingRankEntry;
  isMe: boolean;
  animDelay: number;
}) {
  const rankBadge = rankBadgeFor(entry.rank);
  return (
    <motion.div
      initial={{ x: -16, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ delay: animDelay, type: "spring", stiffness: 260 }}
      style={{
        display: "grid",
        gridTemplateColumns: "48px 1fr auto",
        alignItems: "center",
        gap: 14,
        padding: "8px 16px",
        borderRadius: 14,
        background: isMe ? "linear-gradient(135deg, #ffe4ec, #fff5e7)" : "#fafafa",
        border: isMe ? "2px solid #ff6b9d" : "1px solid transparent",
        boxShadow: isMe ? "0 4px 14px rgba(255, 107, 157, 0.18)" : undefined,
      }}
    >
      <span
        style={{
          fontSize: rankBadge.emoji ? 24 : 18,
          color: isMe ? "#e84b83" : "#718096",
          fontVariantNumeric: "tabular-nums",
          textAlign: "center",
        }}
      >
        {rankBadge.emoji ?? `#${entry.rank}`}
      </span>
      <span
        style={{
          fontSize: 16,
          color: isMe ? "#2d3748" : "#4a5568",
        }}
      >
        {entry.nickname}
        {isMe && <span style={{ color: "#ff6b9d", marginLeft: 6, fontSize: 13 }}>(나)</span>}
      </span>
      <span
        style={{
          fontSize: 22,
          color: isMe ? "#e84b83" : "#2d3748",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {Math.round(entry.totalScore)}
        <span style={{ fontSize: 12, color: "#a0aec0", marginLeft: 4 }}>점</span>
      </span>
    </motion.div>
  );
}

function rankBadgeFor(rank: number): { emoji: string | null } {
  if (rank === 1) return { emoji: "🥇" };
  if (rank === 2) return { emoji: "🥈" };
  if (rank === 3) return { emoji: "🥉" };
  return { emoji: null };
}
