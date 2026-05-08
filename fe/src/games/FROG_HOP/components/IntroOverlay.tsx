// 5초 인트로 — 게임 설명. 카운트다운은 ReadyOverlay(다음 phase)가 담당.
// 미리보기: "개구리가 lotus → stone 점프 + 악어가 옆을 스윽 지나감" CSS 애니메이션.
// 입력 키 안내: 키보드 ↑↓←→ 키캡 그림 (방향키 only).

import { FROG_HOP_ASSETS } from "../render/assetRegistry";

// IntroOverlay는 phase 계산을 외부(App)에 맡긴다 — 카운트다운 자체는 표시 안 함.
export function IntroOverlay() {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        // 캔버스(정지된 게임 화면)를 그대로 두고 그 위에 blur + 어두운 overlay만 — "게임 정지" 시각.
        background: "rgba(8, 28, 44, 0.4)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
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
          ❀ 늪건너 개굴개굴 ❀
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
          늪을 지나가세요!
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

        {/* 가로 레이아웃 — 왼쪽 DemoStrip(애니메이션), 오른쪽 키캡 + 설명 */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 28,
            marginTop: 6,
          }}
        >
          <DemoStrip />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 18,
            }}
          >
            <KeyboardArrows />
            <div
              style={{
                fontSize: 18,
                color: "rgba(231,253,235,0.88)",
                lineHeight: 1.7,
                textAlign: "center",
              }}
            >
              <div style={{ color: "rgba(167,233,192,0.95)" }}>
                악어를 피하세요!
              </div>
              <div style={{ color: "rgba(255,150,150,0.9)", marginTop: 2 }}>
                연꽃은 잠시 후 가라앉아요
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 개구리가 아래→위(앞으로) hop — 땅(빈 칸)에서 점프해 발판(연꽃/돌) 위에 무한 반복 착지.
// 옆으로 악어 한 마리도 가로로 스윽 지나감.
function DemoStrip() {
  // 4 stop (아래에서 위로) — 1:땅, 2:연꽃, 3:땅, 4:돌. 1·3은 sprite 없음.
  const tiles: Array<{ kind: "rock" | "lotus" | null; bottom: string }> = [
    { kind: null, bottom: "10%" },
    { kind: "lotus", bottom: "33%" },
    { kind: null, bottom: "56%" },
    { kind: "rock", bottom: "79%" },
  ];
  return (
    <div
      style={{
        position: "relative",
        width: 220,
        height: 300,
        // 게임 배경(늪)과 동일한 이미지 — 사용자가 실제 게임 분위기를 미리 본다.
        backgroundImage: `url(${FROG_HOP_ASSETS.back})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "repeat",
        borderRadius: 14,
        border: "1px solid rgba(167,233,192,0.25)",
        overflow: "hidden",
        margin: "0 auto",
        imageRendering: "pixelated",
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

      {/* 발판들 — 가운데 col에 세로 배치. null은 땅(빈 칸) */}
      {tiles.map((t, i) =>
        t.kind ? (
          <img
            key={i}
            src={
              t.kind === "rock" ? FROG_HOP_ASSETS.rock : FROG_HOP_ASSETS.lotus
            }
            alt=""
            style={{
              position: "absolute",
              left: "50%",
              bottom: t.bottom,
              transform: "translateX(-50%)",
              width: 56,
              height: 40,
              objectFit: "contain",
              imageRendering: "pixelated",
              filter: "drop-shadow(0 4px 6px rgba(0,30,50,0.4))",
              pointerEvents: "none",
            }}
          />
        ) : null,
      )}

      {/* 악어 — 중간 row 좌→우 흐름 (게임처럼 dir>0이면 sprite flip) */}
      <img
        src={FROG_HOP_ASSETS.crocodile}
        alt=""
        style={{
          position: "absolute",
          bottom: "44%",
          width: 70,
          height: 24,
          objectFit: "contain",
          imageRendering: "pixelated",
          animation: "frog-demo-croc-right 6s linear infinite",
          animationDelay: "1.5s",
          transform: "scaleX(-1)",
          filter: "drop-shadow(0 4px 8px rgba(0,30,50,0.45))",
          pointerEvents: "none",
        }}
      />

      <style>{`
        /* 캐릭터 아래→위 hop — 4 stop 사이 무한 */
        @keyframes frog-demo-hop-up {
          0%   { bottom: 14%; }
          12%  { bottom: 25%; }
          24%  { bottom: 37%; }
          36%  { bottom: 48%; }
          48%  { bottom: 60%; }
          60%  { bottom: 71%; }
          72%  { bottom: 83%; }
          80%, 100% { bottom: 83%; }
        }
        /* sprite 시트 frame [1,3,4,6]만 사용 — 게임 내 점프 시퀀스와 동일 4 frame */
        @keyframes frog-demo-sprite {
          0%, 24%   { background-position: 50%  0%; }   /* frame 1 */
          25%, 49%  { background-position: 0%   50%; }  /* frame 3 */
          50%, 74%  { background-position: 50%  50%; }  /* frame 4 */
          75%, 100% { background-position: 0%   100%; } /* frame 6 */
        }
      `}</style>

      {/* 개구리 — bottom hop + sprite 시퀀스 */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: "50%",
          width: 44,
          height: 44,
          backgroundImage: `url(${FROG_HOP_ASSETS.frogSheet})`,
          backgroundRepeat: "no-repeat",
          backgroundSize: "300% 300%",
          imageRendering: "pixelated",
          transform: "translateX(-50%)",
          animation:
            "frog-demo-hop-up 5s ease-in-out infinite, frog-demo-sprite 0.9s steps(1) infinite",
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
