// 5초 인트로 — 게임 설명 + 카운트다운.
// 연못 톤: 청록↔진녹색 그라데이션 + 잔물결 + 떠다니는 연꽃.
// 미리보기: "개구리가 lotus → stone 점프 + 악어가 옆을 스윽 지나감" CSS 애니메이션.
// 입력 키 안내: 키보드 ↑↓←→ 키캡 그림 (방향키 only).

import { useEffect, useState } from "react";
import { FROG_HOP_ASSETS } from "../render/assetRegistry";

interface Props {
  endAt: number;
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
      {/* 잔물결 + 떠다니는 연꽃 (장식) */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          backgroundImage:
            "repeating-linear-gradient(180deg, transparent 0 26px, rgba(255,255,255,0.06) 26px 28px, transparent 28px 60px)",
          animation: "frog-pond-ripple 14s linear infinite",
        }}
      />
      <FloatingLeaf top="10%" left="6%" size={70} delay={0} />
      <FloatingLeaf top="22%" left="88%" size={56} delay={1.2} />
      <FloatingLeaf top="80%" left="10%" size={62} delay={2.4} />
      <FloatingLeaf top="76%" left="84%" size={80} delay={0.6} />

      <style>{`
        @keyframes frog-pond-ripple { 0% { transform: translateX(0);} 100% { transform: translateX(-60px);} }
        @keyframes frog-pond-bob { 0%,100% { transform: translateY(0) rotate(-4deg);} 50% { transform: translateY(-6px) rotate(4deg);} }
        @keyframes frog-demo-jump {
          0%, 18%   { left: 18%; transform: translateY(0); }
          22%, 24%  { left: 32%; transform: translateY(-22px); }
          28%, 50%  { left: 50%; transform: translateY(0); }
          54%, 56%  { left: 68%; transform: translateY(-22px); }
          60%, 100% { left: 84%; transform: translateY(0); }
        }
        @keyframes frog-demo-croc {
          0%   { left: -16%; opacity: 0; }
          10%  { opacity: 1; }
          70%  { opacity: 1; }
          80%  { opacity: 0; }
          100% { left: 110%; opacity: 0; }
        }
      `}</style>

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
          minWidth: 520,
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

        {/* 인게임 시뮬 — 개구리 점프 + 악어 스윽 */}
        <DemoStrip />

        {/* 입력 안내: 방향키 키캡 */}
        <div
          style={{
            marginTop: 22,
            display: "flex",
            alignItems: "center",
            gap: 16,
          }}
        >
          <KeyboardArrows />
          <div
            style={{
              fontSize: 14,
              color: "rgba(231,253,235,0.85)",
              lineHeight: 1.6,
            }}
          >
            <span style={{ color: "rgba(255,221,102,0.85)", fontWeight: 600 }}>
              악어를 피해서 멀리 가세요
            </span>
          </div>
        </div>

        <div
          style={{
            marginTop: 28,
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

// 개구리가 lotus → stone → lotus → stone → lotus 순서로 점프, 그 위로 악어 한 마리 스윽 지나감.
function DemoStrip() {
  // 발판 5개를 가로로 배치. 인덱스 0,2,4 = lotus / 1,3 = stone (개구리가 번갈아 밟는 패턴).
  const tileLefts = ["18%", "32%", "50%", "68%", "84%"];
  const tileKinds: Array<"lotus" | "stone"> = [
    "lotus",
    "stone",
    "lotus",
    "stone",
    "lotus",
  ];

  return (
    <div
      style={{
        position: "relative",
        width: 460,
        height: 110,
        background:
          "linear-gradient(180deg, rgba(78,195,214,0.25), rgba(45,141,180,0.15))",
        borderRadius: 14,
        border: "1px solid rgba(167,233,192,0.25)",
        overflow: "hidden",
      }}
    >
      {/* 잔물결 */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "repeating-linear-gradient(180deg, transparent 0 14px, rgba(255,255,255,0.08) 14px 16px, transparent 16px 32px)",
          animation: "frog-pond-ripple 9s linear infinite",
          pointerEvents: "none",
        }}
      />

      {/* 발판 */}
      {tileLefts.map((left, i) => (
        <img
          key={i}
          src={
            tileKinds[i] === "lotus"
              ? FROG_HOP_ASSETS.lotus
              : FROG_HOP_ASSETS.rock
          }
          alt=""
          style={{
            position: "absolute",
            left,
            bottom: 16,
            transform: "translateX(-50%)",
            width: 60,
            height: 42,
            objectFit: "contain",
            imageRendering: "pixelated",
            filter: "drop-shadow(0 4px 6px rgba(0,30,50,0.4))",
          }}
        />
      ))}

      {/* 악어 — 위쪽 가로 흐름 */}
      <img
        src={FROG_HOP_ASSETS.crocodile}
        alt=""
        style={{
          position: "absolute",
          top: 14,
          width: 70,
          height: 50,
          objectFit: "contain",
          imageRendering: "pixelated",
          animation: "frog-demo-croc 4s linear infinite",
          animationDelay: "1.5s",
          filter: "drop-shadow(0 4px 8px rgba(0,30,50,0.45))",
          pointerEvents: "none",
        }}
      />

      {/* 개구리 — 발판 위 점프 시퀀스. frog_jump.png 3x3 시트의 1행1열(idle) 셀만 노출. */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          bottom: 36,
          width: 56,
          height: 56,
          backgroundImage: `url(${FROG_HOP_ASSETS.frogSheet})`,
          backgroundRepeat: "no-repeat",
          backgroundSize: "300% 300%", // 시트 3x3 → 한 셀이 컨테이너 크기와 동일
          backgroundPosition: "0% 0%", // 1행1열 (idle)
          imageRendering: "pixelated",
          transform: "translateX(-50%)",
          left: "18%",
          animation: "frog-demo-jump 4.5s ease-in-out infinite",
          filter: "drop-shadow(0 4px 8px rgba(0,30,50,0.45))",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}

// 키보드 방향키 모양 — 4개 키캡(↑/↓/←/→)을 십자가 배치.
function KeyboardArrows() {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 36px)",
        gridTemplateRows: "repeat(2, 36px)",
        gap: 4,
      }}
    >
      <KeyCap label="" empty />
      <KeyCap label="↑" />
      <KeyCap label="" empty />
      <KeyCap label="←" />
      <KeyCap label="↓" />
      <KeyCap label="→" />
    </div>
  );
}

function KeyCap({ label, empty }: { label: string; empty?: boolean }) {
  if (empty) return <div />;
  return (
    <div
      style={{
        width: 36,
        height: 36,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 8,
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.95), rgba(220,235,242,0.9))",
        color: "#0f3c5a",
        fontSize: 18,
        fontWeight: 800,
        boxShadow:
          "inset 0 -2px 0 rgba(0,30,50,0.18), 0 2px 4px rgba(0,20,40,0.4)",
        border: "1px solid rgba(15,60,90,0.25)",
      }}
    >
      {label}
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
