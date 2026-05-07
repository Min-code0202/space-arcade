// 5초 인트로 — 게임 설명 + 카운트다운.
// scheduledStartAt + INFO_MS 절대시각까지 (모든 클라이언트 동일).

import { useEffect, useState } from "react";
import { FROG_HOP_ASSETS } from "../render/assetRegistry";

interface Props {
  endAt: number; // 인트로 종료 절대시각 (epoch ms)
}

export function IntroOverlay({ endAt }: Props) {
  const [remain, setRemain] = useState(() =>
    Math.max(0, Math.ceil((endAt - Date.now()) / 1000)),
  );
  useEffect(() => {
    const t = setInterval(() => {
      setRemain(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    }, 100);
    return () => clearInterval(t);
  }, [endAt]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background:
          "linear-gradient(160deg, rgba(8,16,32,0.92), rgba(15,28,46,0.88))",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 30,
        color: "white",
        fontFamily: "Pretendard, sans-serif",
        padding: 40,
      }}
    >
      <div
        style={{
          fontSize: 12,
          letterSpacing: "0.4em",
          color: "#ffd166",
          marginBottom: 12,
        }}
      >
        ⚐ MISSION BRIEFING
      </div>
      <h1
        style={{
          fontSize: 44,
          fontWeight: 800,
          margin: 0,
          letterSpacing: "0.04em",
        }}
      >
        개구리 점프
      </h1>
      <div
        style={{
          width: 120,
          height: 1,
          background: "rgba(255,255,255,0.25)",
          margin: "20px 0",
        }}
      />
      <ul
        style={{
          listStyle: "none",
          padding: 0,
          margin: 0,
          fontSize: 16,
          lineHeight: 1.8,
          textAlign: "center",
          color: "rgba(255,255,255,0.85)",
        }}
      >
        <li>방향키 / WASD 로 한 칸씩 점프!</li>
        <li>전진(↑)할 때마다 +10점, 콤보 보너스도 있어요</li>
        <li>물 / 악어에 닿으면 즉사 — 출발점부터 다시</li>
        <li>50초 동안 도달한 최고 점수가 결과</li>
      </ul>

      {/* 발판/적 미리보기 */}
      <div
        style={{
          display: "flex",
          gap: 28,
          marginTop: 28,
          alignItems: "flex-end",
        }}
      >
        <Preview img={FROG_HOP_ASSETS.lotus} label="연꽃잎" />
        <Preview img={FROG_HOP_ASSETS.lotus} scale={0.62} label="작은 잎 +5" />
        <Preview img={FROG_HOP_ASSETS.rock} label="돌멩이" />
        <Preview img={FROG_HOP_ASSETS.crocodile} label="악어 (즉사)" />
      </div>

      <div style={{ marginTop: 36, display: "flex", alignItems: "baseline", gap: 10 }}>
        <span style={{ fontSize: 56, fontWeight: 800, color: "#ffd166" }}>
          {remain}
        </span>
        <span style={{ fontSize: 14, color: "rgba(255,255,255,0.6)", letterSpacing: "0.2em" }}>
          초 후 시작
        </span>
      </div>
    </div>
  );
}

function Preview({
  img,
  scale = 1,
  label,
}: {
  img: string;
  scale?: number;
  label: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <img
        src={img}
        alt={label}
        style={{
          width: 64 * scale,
          height: 64 * scale,
          objectFit: "contain",
          imageRendering: "pixelated",
        }}
      />
      <span style={{ fontSize: 11, color: "rgba(255,255,255,0.7)" }}>{label}</span>
    </div>
  );
}
