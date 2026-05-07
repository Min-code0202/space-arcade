// 5초 인트로 — 게임 설명 + 카운트다운.
// scheduledStartAt + INFO_MS 절대시각까지 (모든 클라이언트 동일).
// 연못 톤: 청록↔진녹색 그라데이션 + 잔물결 SVG + 떠다니는 연꽃.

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
          "radial-gradient(ellipse at 50% 30%, #4ec3d6 0%, #2d8db4 35%, #1c5a7e 70%, #0f3c5a 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 30,
        color: "white",
        fontFamily: "Pretendard, sans-serif",
        padding: 40,
        overflow: "hidden",
      }}
    >
      {/* 잔물결 — 가로 줄무늬 살짝 흐름 */}
      <RippleLayer />

      {/* 떠다니는 연꽃잎 (장식) */}
      <FloatingLeaf top="12%" left="8%" size={70} delay={0} />
      <FloatingLeaf top="22%" left="86%" size={56} delay={1.2} />
      <FloatingLeaf top="78%" left="14%" size={62} delay={2.4} />
      <FloatingLeaf top="72%" left="82%" size={80} delay={0.6} />

      {/* 본문 카드 */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          background:
            "linear-gradient(180deg, rgba(8,38,52,0.55), rgba(8,38,52,0.35))",
          border: "1px solid rgba(186,230,243,0.35)",
          borderRadius: 24,
          padding: "32px 44px",
          backdropFilter: "blur(6px)",
          boxShadow:
            "0 0 0 1px rgba(255,255,255,0.05) inset, 0 12px 40px rgba(0,30,50,0.4)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div
          style={{
            fontSize: 12,
            letterSpacing: "0.45em",
            color: "#a7e9c0",
            marginBottom: 10,
            textShadow: "0 0 12px rgba(123,227,199,0.6)",
          }}
        >
          ❀ 연못의 점프 ❀
        </div>
        <h1
          style={{
            fontSize: 48,
            fontWeight: 900,
            margin: 0,
            letterSpacing: "0.06em",
            color: "#fff",
            textShadow:
              "0 0 18px rgba(123,227,199,0.45), 0 4px 16px rgba(0,30,50,0.5)",
          }}
        >
          개구리 점프
        </h1>
        <div
          style={{
            width: 160,
            height: 1,
            background:
              "linear-gradient(90deg, transparent, rgba(167,233,192,0.6), transparent)",
            margin: "20px 0",
          }}
        />
        <ul
          style={{
            listStyle: "none",
            padding: 0,
            margin: 0,
            fontSize: 16,
            lineHeight: 1.9,
            textAlign: "center",
            color: "rgba(231,253,235,0.92)",
          }}
        >
          <li>방향키 / WASD 로 한 칸씩 점프!</li>
          <li>악어를 피해서 점프하세요!</li>
        </ul>

        <div
          style={{
            display: "flex",
            gap: 28,
            marginTop: 26,
            alignItems: "flex-end",
          }}
        >
          <Preview img={FROG_HOP_ASSETS.lotus} label="연꽃잎" />
          <Preview img={FROG_HOP_ASSETS.lotus} scale={0.62} label="작은 잎 +5" />
          <Preview img={FROG_HOP_ASSETS.rock} label="돌멩이" />
          <Preview img={FROG_HOP_ASSETS.crocodile} label="악어 (즉사)" />
        </div>

        <div
          style={{
            marginTop: 32,
            display: "flex",
            alignItems: "baseline",
            gap: 10,
          }}
        >
          <span
            style={{
              fontSize: 60,
              fontWeight: 900,
              color: "#fff7b3",
              textShadow: "0 0 18px rgba(255,221,102,0.55)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {remain}
          </span>
          <span
            style={{
              fontSize: 14,
              color: "rgba(231,253,235,0.65)",
              letterSpacing: "0.25em",
            }}
          >
            초 후 시작
          </span>
        </div>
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
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 6,
      }}
    >
      <img
        src={img}
        alt={label}
        style={{
          width: 64 * scale,
          height: 64 * scale,
          objectFit: "contain",
          imageRendering: "pixelated",
          filter: "drop-shadow(0 4px 8px rgba(0,30,50,0.4))",
        }}
      />
      <span
        style={{
          fontSize: 11,
          color: "rgba(231,253,235,0.75)",
          letterSpacing: "0.05em",
        }}
      >
        {label}
      </span>
    </div>
  );
}

// 가로로 흐르는 잔물결 — 흰색 줄무늬가 천천히 옆으로 흘러가며 수면 느낌.
function RippleLayer() {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        backgroundImage:
          "repeating-linear-gradient(180deg, transparent 0 26px, rgba(255,255,255,0.06) 26px 28px, transparent 28px 60px)",
        animation: "frog-pond-ripple 14s linear infinite",
      }}
    >
      <style>{`
        @keyframes frog-pond-ripple {
          0% { transform: translateX(0); }
          100% { transform: translateX(-60px); }
        }
        @keyframes frog-pond-bob {
          0%, 100% { transform: translateY(0) rotate(-4deg); }
          50% { transform: translateY(-6px) rotate(4deg); }
        }
      `}</style>
    </div>
  );
}

function FloatingLeaf({
  top,
  left,
  size,
  delay,
}: {
  top: string;
  left: string;
  size: number;
  delay: number;
}) {
  return (
    <img
      src={FROG_HOP_ASSETS.lotus}
      alt=""
      style={{
        position: "absolute",
        top,
        left,
        width: size,
        height: size * 0.68,
        objectFit: "contain",
        opacity: 0.55,
        filter:
          "drop-shadow(0 8px 14px rgba(0,30,50,0.45)) saturate(0.85) brightness(0.95)",
        animation: `frog-pond-bob 4.5s ease-in-out ${delay}s infinite`,
        pointerEvents: "none",
        imageRendering: "pixelated",
      }}
    />
  );
}
