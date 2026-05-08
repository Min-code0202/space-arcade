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
          "radial-gradient(ellipse at 50% 30%, #4ec3d6 0%, #2d8db4 35%, #1c5a7e 70%, #0f3c5a 100%)",
        zIndex: 40,
        color: "white",
        fontFamily: "Pretendard, sans-serif",
        padding: 32,
        overflow: "hidden",
      }}
    >
      {/* 잔물결 */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          backgroundImage:
            "repeating-linear-gradient(180deg, transparent 0 26px, rgba(255,255,255,0.06) 26px 28px, transparent 28px 60px)",
          animation: "frog-pond-ripple 14s linear infinite",
        }}
      />
      <style>{`
        @keyframes frog-pond-ripple { 0% { transform: translateX(0);} 100% { transform: translateX(-60px);} }
      `}</style>

      <div
        style={{
          position: "relative",
          zIndex: 1,
          width: "min(640px, 92%)",
          background:
            "linear-gradient(180deg, rgba(8,38,52,0.55), rgba(8,38,52,0.35))",
          border: "1px solid rgba(186,230,243,0.35)",
          borderRadius: 24,
          padding: 32,
          backdropFilter: "blur(6px)",
          boxShadow:
            "0 0 0 1px rgba(255,255,255,0.05) inset, 0 12px 40px rgba(0,30,50,0.45)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 20,
        }}
      >
        {/* 우상단 원형 타이머 — 당근 게임 스타일 */}
        <CircleTimer
          secondsLeft={secondsLeft}
          totalSec={Math.ceil(holdMs / 1000)}
        />
        <div
          style={{
            fontSize: 12,
            letterSpacing: "0.45em",
            color: "#a7e9c0",
            textShadow: "0 0 12px rgba(123,227,199,0.55)",
          }}
        >
          ❀ 연못 횡단 완료 ❀
        </div>
        <h2
          style={{
            margin: 0,
            fontSize: 34,
            fontWeight: 900,
            letterSpacing: "0.04em",
            textShadow: "0 0 16px rgba(123,227,199,0.4)",
          }}
        >
          최종 결과
        </h2>

        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 12,
          }}
        >
          {myRank != null && (
            <span
              style={{
                fontSize: 52,
                fontWeight: 900,
                color: "#fff7b3",
                textShadow: "0 0 18px rgba(255,221,102,0.55)",
              }}
            >
              {myRank}위
            </span>
          )}
          <span
            style={{
              fontSize: 24,
              color: "rgba(231,253,235,0.92)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {myScore.toLocaleString()}점
          </span>
        </div>

        <div
          style={{
            width: "100%",
            height: 1,
            background:
              "linear-gradient(90deg, transparent, rgba(167,233,192,0.5), transparent)",
            margin: "8px 0",
          }}
        />

        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          {rankings ? (
            (() => {
              const me = rankings.find((r) => r.nickname === myNickname);
              const myRank = me?.rank ?? 0;
              const meInTop5 = myRank > 0 && myRank <= 5;
              const top5 = rankings.slice(0, 5);
              const showSelfRow = !meInTop5 && me !== undefined;
              return (
                <>
                  {top5.map((r) => (
                    <RankRow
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
                          gap: 8,
                          margin: "4px 0 2px",
                          color: "rgba(255,255,255,0.3)",
                          fontSize: 11,
                          letterSpacing: "0.3em",
                        }}
                      >
                        <div
                          style={{
                            flex: 1,
                            height: 1,
                            background: "rgba(255,255,255,0.12)",
                          }}
                        />
                        <span>...</span>
                        <div
                          style={{
                            flex: 1,
                            height: 1,
                            background: "rgba(255,255,255,0.12)",
                          }}
                        />
                      </div>
                      <RankRow row={me} isMe />
                    </>
                  )}
                </>
              );
            })()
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

      </div>
    </div>
  );
}

// 우상단 원형 타이머 — 당근을 지켜라 게임 스타일.
function CircleTimer({
  secondsLeft,
  totalSec,
}: {
  secondsLeft: number;
  totalSec: number;
}) {
  const r = 18;
  const C = 2 * Math.PI * r;
  const progress = Math.max(0, Math.min(1, secondsLeft / Math.max(1, totalSec)));
  const dashOffset = C * (1 - progress);
  const isUrgent = secondsLeft <= 3;
  const stroke = isUrgent ? "#ff6b6b" : "#ffd166";
  return (
    <svg
      width={48}
      height={48}
      viewBox="0 0 48 48"
      style={{
        position: "absolute",
        top: 14,
        right: 14,
        filter: `drop-shadow(0 0 6px ${stroke}55)`,
      }}
    >
      <circle
        cx={24}
        cy={24}
        r={r}
        fill="rgba(8,38,52,0.55)"
        stroke="rgba(255,255,255,0.15)"
        strokeWidth={3}
      />
      <circle
        cx={24}
        cy={24}
        r={r}
        fill="none"
        stroke={stroke}
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 24 24)"
        style={{ transition: "stroke-dashoffset 0.25s linear, stroke 0.2s" }}
      />
      <text
        x={24}
        y={28}
        textAnchor="middle"
        fontSize={14}
        fontWeight={800}
        fill="#fff"
        style={{ fontFamily: "Pretendard, sans-serif" }}
      >
        {secondsLeft}
      </text>
    </svg>
  );
}

function RankRow({ row, isMe }: { row: FrogHopFinalRow; isMe: boolean }) {
  // 1, 2, 3위만 색상 다르게 — gold/silver/bronze.
  const rankColor =
    row.rank === 1
      ? "#ffd54a"
      : row.rank === 2
        ? "#d8e2ec"
        : row.rank === 3
          ? "#e5a064"
          : "rgba(255,255,255,0.55)";
  const rankShadow =
    row.rank <= 3
      ? `0 0 8px ${rankColor}aa`
      : "none";
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "44px 1fr auto",
        alignItems: "center",
        gap: 12,
        padding: "10px 16px",
        borderRadius: 10,
        background: isMe ? "rgba(255,221,102,0.18)" : "rgba(255,255,255,0.04)",
        border: isMe
          ? "1.5px solid rgba(255,221,102,0.6)"
          : "1px solid rgba(255,255,255,0.06)",
        boxShadow: isMe ? "0 0 18px rgba(255,221,102,0.25)" : "none",
        color: isMe ? "#fff7b3" : "rgba(255,255,255,0.85)",
        fontWeight: isMe ? 700 : 500,
      }}
    >
      <span
        style={{
          fontWeight: 800,
          textAlign: "center",
          color: rankColor,
          textShadow: rankShadow,
          fontSize: row.rank <= 3 ? 17 : 15,
        }}
      >
        #{row.rank}
      </span>
      <span
        style={{
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {row.nickname}
        {isMe && (
          <span
            style={{
              marginLeft: 8,
              fontSize: 11,
              color: "rgba(255,221,102,0.8)",
              letterSpacing: "0.2em",
            }}
          >
            (나)
          </span>
        )}
      </span>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>
        {row.score.toLocaleString()}
      </span>
    </div>
  );
}
