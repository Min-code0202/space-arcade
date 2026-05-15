import { useEffect, useMemo, useState } from "react";
import {
  cx,
  cy,
  fsize,
  FONT_DISPLAY,
  FONT_NUMERIC,
  SHADOW_OUTLINE,
  pixelBorder,
} from "./hud/tokens.js";

// ── FinalRanking ──────────────────────────────────
// DASH_DASH 종료 직후 노출되는 최종 순위 오버레이 (다른 게임의 MinigameResultRanking과 같은 역할).
// 톤: 갈색/앰버/골드 + Cinzel + DotGothic16 + 픽셀 보더 — 게임 내부 HUD와 동일 계열.
// - rank 오름차순 정렬 보장 (BE participants가 정렬되어 오지만 방어)
// - TOP 10 노출, 본인이 11위 이상이면 구분선 + 본인 행
// - 1/2/3위는 gold/silver/bronze 강조

const RANK_ACCENT = {
  1: { color: "#ffd26b", border: "rgba(255,210,107,0.55)", label: "1ST" },
  2: { color: "#e8d5a8", border: "rgba(232,213,168,0.45)", label: "2ND" },
  3: { color: "#ff9d5c", border: "rgba(255,157,92,0.45)", label: "3RD" },
};

// hold time = 7s — BE DashDashHandler.FINAL_RESULT_HOLD_SECONDS(7)와 정확히 동기화.
// BE가 7초 동안 GameEndedEvent를 보류해주므로 FE의 onComplete가 그 안에 발화 → race 없음.
// (HEXA/PLAGUE/BLOSSOM 모두 BE 7s + FE 7s 일치 패턴)
export default function FinalRanking({
  participants,
  myNickname,
  durationMs = 7000,
  onComplete,
}) {
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(durationMs / 1000));

  useEffect(() => {
    const completedAt = Date.now() + durationMs;
    const tick = window.setInterval(() => {
      const remaining = Math.max(0, completedAt - Date.now());
      setSecondsLeft(Math.ceil(remaining / 1000));
    }, 250);
    const timer = window.setTimeout(() => {
      window.clearInterval(tick);
      onComplete?.();
    }, durationMs);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(timer);
    };
  }, [durationMs, onComplete]);

  // TOP 5 + 본인 (본인이 6등 이상이면 별도 row 추가) — LiveRanking과 통일.
  const { topList, me, meInTop5 } = useMemo(() => {
    const sorted = [...(participants ?? [])].sort((a, b) => {
      const ra = Number.parseInt(a.rank, 10) || Infinity;
      const rb = Number.parseInt(b.rank, 10) || Infinity;
      return ra - rb;
    });
    const meEntry = sorted.find((p) => p.nickname === myNickname) ?? null;
    const meRank = meEntry?.rank ?? 0;
    const inTop5 = meRank > 0 && meRank <= 5;
    const top = sorted.slice(0, 5);
    return { topList: top, me: meEntry, meInTop5: inTop5 };
  }, [participants, myNickname]);

  const showSelfRow = !meInTop5 && me !== null;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 200,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background:
          "radial-gradient(ellipse at center, rgba(40,16,4,0.85) 0%, rgba(8,4,2,0.92) 70%)",
        backdropFilter: "blur(4px)",
        pointerEvents: "auto",
      }}
    >
      <div
        style={{
          width: cx(440),
          minWidth: 320,
          maxWidth: "92%",
          padding: `${cy(20)} ${cx(24)}`,
          background:
            "linear-gradient(180deg, rgba(28,14,4,0.95) 0%, rgba(14,6,2,0.95) 100%)",
          border: "2px solid rgba(255,196,120,0.32)",
          borderRadius: 10,
          boxShadow:
            "0 0 48px rgba(255,140,66,0.22), inset 0 0 24px rgba(0,0,0,0.6)",
          fontFamily: FONT_DISPLAY,
          color: "#ffe9c2",
          display: "flex",
          flexDirection: "column",
          gap: cy(12),
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: cx(8),
            paddingBottom: cy(8),
            borderBottom: "1px solid rgba(255,196,120,0.18)",
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: fsize(22),
              letterSpacing: 4,
              color: "#ffd26b",
              textShadow: SHADOW_OUTLINE,
              textTransform: "uppercase",
            }}
          >
            경기 종료
          </h2>
          <span
            style={{
              fontSize: fsize(11),
              fontFamily: FONT_NUMERIC,
              color: "#ffba5c",
              letterSpacing: 1.5,
              padding: `${cy(3)} ${cx(8)}`,
              borderRadius: 999,
              background: "rgba(255,186,92,0.12)",
              border: "1px solid rgba(255,186,92,0.3)",
            }}
          >
            {secondsLeft}s
          </span>
        </div>

        {/* Ranking list */}
        <ol
          style={{
            margin: 0,
            padding: 0,
            listStyle: "none",
            display: "grid",
            gap: cy(4),
          }}
        >
          {topList.map((p) => (
            <Row
              key={`${p.nickname}-${p.rank}`}
              participant={p}
              isMe={p.nickname === myNickname}
            />
          ))}
          {showSelfRow && me && (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: cx(8),
                  fontSize: fsize(10),
                  color: "rgba(255,233,194,0.35)",
                  letterSpacing: 3,
                  padding: `${cy(2)} 0`,
                }}
              >
                <div
                  style={{
                    flex: 1,
                    height: 1,
                    background: "rgba(255,196,120,0.14)",
                  }}
                />
                <span>···</span>
                <div
                  style={{
                    flex: 1,
                    height: 1,
                    background: "rgba(255,196,120,0.14)",
                  }}
                />
              </div>
              <Row participant={me} isMe />
            </>
          )}
        </ol>
      </div>
    </div>
  );
}

function Row({ participant, isMe }) {
  const rank = Number.parseInt(participant.rank, 10) || 0;
  const accent = RANK_ACCENT[rank];
  const baseColor = accent?.color ?? (isMe ? "#fff1c2" : "#ffe9c2");

  const rowBg = isMe
    ? accent
      ? `rgba(255,196,90,0.22)`
      : "rgba(180,120,60,0.20)"
    : accent
      ? `rgba(255,196,90,0.10)`
      : "rgba(255,255,255,0.04)";

  const borderColor =
    accent?.border ??
    (isMe ? "rgba(255,196,120,0.32)" : "rgba(255,196,120,0.10)");

  return (
    <li
      style={{
        display: "flex",
        alignItems: "center",
        gap: cx(12),
        padding: `${cy(8)} ${cx(12)}`,
        borderRadius: 4,
        background: rowBg,
        border: `1px solid ${borderColor}`,
        ...(accent ? pixelBorder(accent.border, 1) : {}),
        minHeight: cy(28),
      }}
    >
      <span
        style={{
          flex: "0 0 auto",
          minWidth: cx(46),
          textAlign: "right",
          fontSize: fsize(16),
          fontFamily: FONT_NUMERIC,
          color: baseColor,
          letterSpacing: 0.5,
          textShadow: accent ? SHADOW_OUTLINE : "none",
          whiteSpace: "nowrap",
        }}
      >
        #{rank || "-"}
      </span>

      {accent && (
        <span
          style={{
            flex: "0 0 auto",
            fontSize: fsize(9),
            fontFamily: FONT_NUMERIC,
            padding: `${cy(2)} ${cx(6)}`,
            borderRadius: 3,
            background: "rgba(0,0,0,0.45)",
            color: accent.color,
            border: `1px solid ${accent.border}`,
            letterSpacing: 1.2,
          }}
        >
          {accent.label}
        </span>
      )}

      <span
        style={{
          flex: "1 1 auto",
          minWidth: 0,
          fontSize: fsize(14),
          color: baseColor,
          fontWeight: isMe ? 700 : 400,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {participant.nickname}
        {isMe && (
          <span
            style={{
              marginLeft: cx(6),
              fontSize: fsize(10),
              color: "#ffba5c",
              letterSpacing: 1.5,
            }}
          >
            YOU
          </span>
        )}
      </span>

      <strong
        style={{
          flex: "0 0 auto",
          fontSize: fsize(14),
          fontFamily: FONT_NUMERIC,
          color: baseColor,
          whiteSpace: "nowrap",
        }}
      >
        {Number(participant.score ?? 0).toLocaleString()}
      </strong>
    </li>
  );
}
