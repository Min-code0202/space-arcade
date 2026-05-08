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
        /* 개구리가 아래→위(앞으로) 수영 — 도중에 돌, 그 다음 연꽃에 차례로 착지 */
        @keyframes frog-demo-swim-up {
          0%   { bottom: 6%; }
          18%  { bottom: 28%; }
          /* 돌 위 정지 */
          22%, 38% { bottom: 32%; }
          /* 다시 수영 */
          58%  { bottom: 58%; }
          /* 연꽃 위 정지 */
          62%, 78% { bottom: 62%; }
          /* 다시 수영, 위로 빠져나감 */
          82%  { bottom: 60%; }
          100% { bottom: 96%; }
        }
        /* 좌→우 악어 (양옆 가로 흐름) */
        @keyframes frog-demo-croc-right {
          0%   { left: -25%; opacity: 0; }
          8%   { opacity: 1; }
          92%  { opacity: 1; }
          100% { left: 110%; opacity: 0; }
        }
        /* 우→좌 악어 */
        @keyframes frog-demo-croc-left {
          0%   { left: 110%; opacity: 0; }
          8%   { opacity: 1; }
          92%  { opacity: 1; }
          100% { left: -25%; opacity: 0; }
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

        {/* 입력 안내: 방향키 키캡 + 메커닉 설명 */}
        <div
          style={{
            marginTop: 22,
            display: "flex",
            alignItems: "center",
            gap: 18,
          }}
        >
          <KeyboardArrows />
          <div
            style={{
              fontSize: 13.5,
              color: "rgba(231,253,235,0.88)",
              lineHeight: 1.7,
            }}
          >
            <div style={{ color: "rgba(167,233,192,0.9)", marginTop: 4 }}>
              악어를 피해 지나가세요!
            </div>
            <div style={{ color: "rgba(255,150,150,0.88)" }}>
              연꽃은 5초 후 가라앉아요
            </div>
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

// 개구리가 아래→위(앞으로) 수영하다 돌에 잠시 착지 → 다시 수영 → 연꽃에 착지 → 위로 빠져나감.
// 악어는 양옆에서 가로로 흐름 (좌→우, 우→좌).
function DemoStrip() {
  return (
    <div
      style={{
        position: "relative",
        width: 240,
        height: 220,
        background:
          "linear-gradient(180deg, rgba(78,195,214,0.25), rgba(45,141,180,0.15))",
        borderRadius: 14,
        border: "1px solid rgba(167,233,192,0.25)",
        overflow: "hidden",
        margin: "0 auto",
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

      {/* 아래쪽 가운데 돌멩이 — 첫 번째 착지 지점 */}
      <img
        src={FROG_HOP_ASSETS.rock}
        alt=""
        style={{
          position: "absolute",
          left: "50%",
          bottom: "26%",
          transform: "translate(-50%, 50%)",
          width: 60,
          height: 42,
          objectFit: "contain",
          imageRendering: "pixelated",
          filter: "drop-shadow(0 4px 6px rgba(0,30,50,0.4))",
          pointerEvents: "none",
        }}
      />

      {/* 위쪽 가운데 연꽃잎 — 두 번째 착지 지점 */}
      <img
        src={FROG_HOP_ASSETS.lotus}
        alt=""
        style={{
          position: "absolute",
          left: "50%",
          bottom: "56%",
          transform: "translate(-50%, 50%)",
          width: 64,
          height: 46,
          objectFit: "contain",
          imageRendering: "pixelated",
          filter: "drop-shadow(0 4px 6px rgba(0,30,50,0.4))",
          pointerEvents: "none",
        }}
      />

      {/* 악어 — 상단 좌→우. dir>0이라 sprite 좌우 반전 (게임 캔버스와 동일 룰) */}
      <img
        src={FROG_HOP_ASSETS.crocodile}
        alt=""
        style={{
          position: "absolute",
          top: "8%",
          width: 60,
          height: 44,
          objectFit: "contain",
          imageRendering: "pixelated",
          animation: "frog-demo-croc-right 5s linear infinite",
          animationDelay: "0.6s",
          transform: "scaleX(-1)",
          filter: "drop-shadow(0 4px 8px rgba(0,30,50,0.45))",
          pointerEvents: "none",
        }}
      />

      {/* 악어 — 중간 우→좌 (반대 방향) */}
      <img
        src={FROG_HOP_ASSETS.crocodile}
        alt=""
        style={{
          position: "absolute",
          top: "42%",
          width: 60,
          height: 44,
          objectFit: "contain",
          imageRendering: "pixelated",
          animation: "frog-demo-croc-left 6s linear infinite",
          animationDelay: "2.4s",
          filter: "drop-shadow(0 4px 8px rgba(0,30,50,0.45))",
          pointerEvents: "none",
        }}
      />

      {/* 개구리 — 아래→위 수영, 돌 → 연꽃 차례 착지 후 위로 빠져나감 */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: "50%",
          width: 52,
          height: 52,
          backgroundImage: `url(${FROG_HOP_ASSETS.frogSheet})`,
          backgroundRepeat: "no-repeat",
          backgroundSize: "300% 300%",
          backgroundPosition: "0% 0%",
          imageRendering: "pixelated",
          transform: "translateX(-50%)",
          animation: "frog-demo-swim-up 7s ease-in-out infinite",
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
