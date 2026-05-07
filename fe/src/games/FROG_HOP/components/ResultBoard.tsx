// 7초 결과 보드 — 개인 결과 + 최종 랭킹.
// BE의 FROG_HOP_FINAL_RANKING이 도착하면 그걸 표시. 안 오면 nickname/score만.

import { useEffect, useRef, useState } from "react";

export interface FrogHopFinalRow {
  nickname: string;
  rank: number;
  score: number;
}

interface Props {
  myNickname: string;
  myScore: number;
  rankings: FrogHopFinalRow[] | null; // null이면 "집계 중"
  holdMs?: number;
  onComplete: () => void;
}

export function ResultBoard({
  myNickname,
  myScore,
  rankings,
  holdMs = 7000,
  onComplete,
}: Props) {
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(holdMs / 1000));
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const completedAt = Date.now() + holdMs;
    const tick = setInterval(() => {
      const remain = Math.max(0, completedAt - Date.now());
      setSecondsLeft(Math.ceil(remain / 1000));
    }, 250);
    const timer = setTimeout(() => onCompleteRef.current?.(), holdMs);
    return () => {
      clearInterval(tick);
      clearTimeout(timer);
    };
  }, [holdMs]);

  const myRow = rankings?.find((r) => r.nickname === myNickname);
  const myRank = myRow?.rank ?? null;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background:
          "linear-gradient(160deg, rgba(8,16,32,0.94), rgba(15,28,46,0.9))",
        zIndex: 40,
        color: "white",
        fontFamily: "Pretendard, sans-serif",
        padding: 32,
      }}
    >
      <div
        style={{
          width: "min(640px, 92%)",
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.12)",
          borderRadius: 24,
          padding: 32,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 20,
        }}
      >
        <div
          style={{
            fontSize: 12,
            letterSpacing: "0.4em",
            color: "#7be3c7",
          }}
        >
          ✓ 게임 종료
        </div>
        <h2 style={{ margin: 0, fontSize: 32, fontWeight: 800 }}>최종 결과</h2>

        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 12,
            marginTop: 8,
          }}
        >
          {myRank != null && (
            <span style={{ fontSize: 48, fontWeight: 800, color: "#ffd166" }}>
              {myRank}위
            </span>
          )}
          <span style={{ fontSize: 24, color: "rgba(255,255,255,0.85)" }}>
            {myScore.toLocaleString()}점
          </span>
        </div>

        <div
          style={{
            width: "100%",
            height: 1,
            background: "rgba(255,255,255,0.1)",
            margin: "8px 0",
          }}
        />

        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 6 }}>
          {rankings ? (
            rankings.slice(0, 8).map((r) => {
              const isMe = r.nickname === myNickname;
              return (
                <div
                  key={r.nickname}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "44px 1fr auto",
                    alignItems: "center",
                    gap: 12,
                    padding: "10px 16px",
                    borderRadius: 10,
                    background: isMe
                      ? "rgba(255,221,102,0.12)"
                      : "rgba(255,255,255,0.04)",
                    border: isMe
                      ? "1px solid rgba(255,221,102,0.4)"
                      : "1px solid rgba(255,255,255,0.06)",
                  }}
                >
                  <span style={{ fontWeight: 700, textAlign: "center" }}>
                    {r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : `#${r.rank}`}
                  </span>
                  <span
                    style={{
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {r.nickname}
                  </span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>
                    {r.score.toLocaleString()}
                  </span>
                </div>
              );
            })
          ) : (
            <div
              style={{
                textAlign: "center",
                color: "rgba(255,255,255,0.6)",
                padding: 12,
              }}
            >
              랭킹 집계 중...
            </div>
          )}
        </div>

        <div
          style={{
            marginTop: 12,
            display: "flex",
            alignItems: "baseline",
            gap: 8,
            color: "rgba(255,255,255,0.5)",
            fontSize: 13,
            letterSpacing: "0.2em",
          }}
        >
          <span style={{ fontSize: 22, fontWeight: 700, color: "#ffd166" }}>
            {secondsLeft}
          </span>
          <span>초 후 다음 차원</span>
        </div>
      </div>
    </div>
  );
}
