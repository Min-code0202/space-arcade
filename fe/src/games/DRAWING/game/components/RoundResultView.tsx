import { motion } from "framer-motion";
import { useEffect } from "react";
import { KO, EMOJI } from "../data/classes";
import { rankFor } from "../data/ranks";
import type { LiveParticipant, RoundResult } from "../types";
import { AIPreview } from "./AIPreview";
import { fireBigBurst, fireMediumBurst } from "../utils/confetti";

interface Props {
  result: RoundResult;
  liveRanking: LiveParticipant[];
  myNickname: string;
}

/**
 * 라운드 종료 화면 (5초 노출) — 딸기우유 톤.
 *
 * 핑크 배경 위 흰 카드, 큰 등급 이모지(celebrate 애니메이션), AI Top-5, 28×28 미리보기, 누적 랭킹.
 */
export function RoundResultView({ result, liveRanking, myNickname }: Props) {
  const rank = rankFor(result.score);

  // 마운트 시 등급에 따라 색종이. S 등급이 빈도 낮으니 큰 burst, A는 중간.
  useEffect(() => {
    if (rank.grade === "S") fireBigBurst();
    else if (rank.grade === "A") fireMediumBurst();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "rgba(255, 245, 247, 0.92)",
        backdropFilter: "blur(12px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "30px 60px",
        gap: 20,
        zIndex: 20,
      }}
    >
      <div
        style={{
          fontSize: 12,
          color: "#ff6b9d",
          letterSpacing: "0.3em",
        }}
      >
        ROUND RESULT
      </div>

      {/* 상단 — 등급 + 점수 */}
      <div style={{ textAlign: "center" }}>
        <motion.div
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.1 }}
          style={{
            fontSize: 72,
            lineHeight: 1,
            animation: "dgCelebrate 0.8s ease-out 0.4s",
          }}
        >
          {rank.emoji}
        </motion.div>
        <div
          style={{
            fontSize: 24,
            marginTop: 8,
            color: "#e84b83",
          }}
        >
          {rank.grade}등급 · {rank.title}
        </div>
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 240, delay: 0.3 }}
          style={{
            fontSize: 64,
            background: "linear-gradient(135deg, #ff6b9d, #ffd93d)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
            fontVariantNumeric: "tabular-nums",
            marginTop: 4,
            lineHeight: 1.1,
          }}
        >
          +{Math.round(result.score)}점
        </motion.div>
        <div style={{ fontSize: 14, color: "#718096", marginTop: 4 }}>
          "{rank.message}"
        </div>
      </div>

      {/* 가운데 — Top-5 + AI 미리보기 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr auto",
          gap: 32,
          alignItems: "center",
          width: "100%",
          maxWidth: 720,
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
        background: "white",
        borderRadius: 20,
        padding: 16,
        border: "2px solid #ffe4ec",
        boxShadow: "0 4px 14px rgba(255, 107, 157, 0.1)",
      }}
    >
      <div
        style={{
          fontSize: 12,
          color: "#ff6b9d",
          letterSpacing: "0.15em",
          marginBottom: 10,
        }}
      >
        🤖 AI 추측 TOP 5
      </div>
      {predictions.length === 0 ? (
        <div style={{ color: "#a0aec0", fontSize: 14, padding: "8px 0" }}>
          빈 캔버스
        </div>
      ) : (
        predictions.slice(0, 5).map((p, i) => {
          const pct = Math.round(p.prob * 100);
          const isTarget = p.className === target;
          return (
            <div
              key={p.className}
              style={{
                display: "grid",
                gridTemplateColumns: "24px 1fr 50px",
                alignItems: "center",
                gap: 10,
                padding: "6px 4px",
                color: isTarget ? "#3a9648" : "#2d3748",
                fontSize: 14,
              }}
            >
              <span style={{ color: "#a0aec0" }}>{i + 1}</span>
              <span>
                {EMOJI[p.className] ?? "❓"} {KO[p.className] ?? p.className}
                {isTarget && <span style={{ marginLeft: 6 }}>✓</span>}
              </span>
              <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                {pct}%
              </span>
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
  const sortedAll = [...ranking].sort((a, b) => b.totalScore - a.totalScore);
  const top = sortedAll.slice(0, 5);
  const myIndex = sortedAll.findIndex((p) => p.nickname === myNickname);
  // top 5 안에 내가 없을 때만 별도 표시. (동점 처리는 정렬 후 index 기준)
  const showMeSeparately =
    myIndex >= 0 && !top.some((p) => p.nickname === myNickname);
  const meEntry = showMeSeparately ? sortedAll[myIndex] : null;

  return (
    <div
      style={{
        background: "white",
        borderRadius: 20,
        padding: "12px 20px",
        width: "100%",
        maxWidth: 720,
        border: "2px solid #ffe4ec",
        boxShadow: "0 4px 14px rgba(255, 107, 157, 0.1)",
      }}
    >
      <div
        style={{
          fontSize: 12,
          color: "#ff6b9d",
          letterSpacing: "0.15em",
          marginBottom: 8,
        }}
      >
        🏆 누적 랭킹
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        {top.map((p, i) => (
          <RankChip
            key={p.nickname}
            rank={i + 1}
            nickname={p.nickname}
            totalScore={p.totalScore}
            isMe={p.nickname === myNickname}
          />
        ))}
        {showMeSeparately && meEntry && (
          <>
            <span
              style={{
                color: "#cbd5e0",
                fontSize: 18,
                letterSpacing: 2,
                padding: "0 2px",
              }}
              aria-hidden
            >
              ⋯
            </span>
            <RankChip
              rank={myIndex + 1}
              nickname={meEntry.nickname}
              totalScore={meEntry.totalScore}
              isMe
            />
          </>
        )}
      </div>
    </div>
  );
}

function RankChip({
  rank,
  nickname,
  totalScore,
  isMe,
}: {
  rank: number;
  nickname: string;
  totalScore: number;
  isMe: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        gap: 8,
        alignItems: "center",
        padding: "6px 14px",
        borderRadius: 999,
        background: isMe ? "#ffe4ec" : "#fafafa",
        border: isMe ? "2px solid #ff6b9d" : "1px solid transparent",
        fontSize: 13,
        color: isMe ? "#e84b83" : "#4a5568",
      }}
    >
      <span style={{ color: "#a0aec0" }}>#{rank}</span>
      <span>{nickname}</span>
      <span style={{ color: "#e84b83", fontVariantNumeric: "tabular-nums" }}>
        {Math.round(totalScore)}
      </span>
    </div>
  );
}
