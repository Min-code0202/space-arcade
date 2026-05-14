import { motion } from "framer-motion";
import { useEffect, useState } from "react";

interface Props {
  /** 노출 총 시간(초). BE GO_SEQUENCE_SECONDS와 동일해야 첫 라운드 그리기 시간 손해가 없음. */
  totalSeconds: number;
  /** 카운트다운 종료 시 호출. */
  onComplete: () => void;
}

/**
 * Draw-AI 첫 진입 튜토리얼 — 7초 노출.
 *
 * 목적: TF.js 모델 다운로드 동안의 렉을 가리고, 게임 룰을 짧게 소개.
 * BUBBLE_BOOM의 GameOverlay(tutorial kind) 패턴을 차용 — 큰 카드 + 시각 데모 + 카운트다운.
 *
 * 디자인: 핑크/딸기우유 톤(.drawing-game 변수). 다른 phase 위에 덮이도록 z-index 40.
 */
export function TutorialView({ totalSeconds, onComplete }: Props) {
  const [countdown, setCountdown] = useState(totalSeconds);

  useEffect(() => {
    let remaining = totalSeconds;
    const tick = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(tick);
        onComplete();
      }
      setCountdown(Math.max(0, remaining));
    }, 1000);
    return () => window.clearInterval(tick);
    // totalSeconds/onComplete는 mount 시점 값만 사용 — 부모 재렌더 시 카운트다운 리셋 방지.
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
        alignItems: "center",
        justifyContent: "center",
        zIndex: 40,
        padding: "30px 60px",
      }}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 220, damping: 18 }}
        style={{
          background: "white",
          borderRadius: 28,
          padding: "32px 48px",
          width: "100%",
          maxWidth: 760,
          border: "2px solid #ffe4ec",
          boxShadow: "0 12px 32px rgba(255, 107, 157, 0.22)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 18,
        }}
      >
        <div
          style={{
            fontSize: 12,
            color: "#ff6b9d",
            letterSpacing: "0.35em",
          }}
        >
          TUTORIAL
        </div>

        <div style={{ textAlign: "center" }}>
          <div
            style={{
              fontSize: 40,
              background: "linear-gradient(135deg, #ff6b9d, #ffd93d)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              lineHeight: 1.1,
            }}
          >
            그림 그리기 AI
          </div>
          <div style={{ fontSize: 16, color: "#718096", marginTop: 4 }}>
            주어진 단어를 그려 AI에게 맞춰보세요
          </div>
        </div>

        {/* 시각 데모 — 캔버스 → 화살표 → AI 추측 미니 패널 */}
        <div
          aria-hidden
          style={{
            display: "grid",
            gridTemplateColumns: "auto auto auto",
            alignItems: "center",
            gap: 18,
            marginTop: 4,
          }}
        >
          {/* 미니 캔버스 */}
          <motion.div
            initial={{ rotate: -3 }}
            animate={{ rotate: [-3, 3, -3] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            style={{
              width: 140,
              height: 100,
              borderRadius: 14,
              background: "#fffafa",
              border: "2px dashed #ffc2d7",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 44,
              boxShadow: "0 4px 14px rgba(255, 107, 157, 0.12)",
            }}
          >
            🐱
          </motion.div>

          <div style={{ fontSize: 28, color: "#ff6b9d" }}>➡️</div>

          {/* AI 추측 미니 패널 */}
          <div
            style={{
              width: 170,
              padding: "10px 12px",
              borderRadius: 14,
              background: "#fff5f7",
              border: "2px solid #ffe4ec",
              fontSize: 12,
              color: "#4a5568",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ color: "#ff6b9d", letterSpacing: "0.1em", marginBottom: 2 }}>
              🤖 AI 추측
            </div>
            <DemoRow label="🐱 고양이" pct={88} highlight />
            <DemoRow label="🐶 강아지" pct={9} />
            <DemoRow label="🐰 토끼" pct={3} />
          </div>
        </div>

        {/* 룰 bullets */}
        <ul
          style={{
            margin: "0 auto",
            padding: 0,
            listStyle: "none",
            display: "flex",
            flexDirection: "column",
            gap: 8,
            fontSize: 15,
            color: "#4a5568",
            alignSelf: "stretch",
            maxWidth: 520,
            width: "100%",
          }}
        >
          <Bullet emoji="🎯" text="제시되는 단어를 12초 안에 그려요" />
          <Bullet emoji="🤖" text="AI가 실시간으로 그림을 추측해요" />
          <Bullet emoji="⭐" text="AI가 정답을 더 확신할수록 높은 점수!" />
        </ul>

        {/* 카운트다운 */}
        <motion.div
          key={countdown}
          initial={{ scale: 0.85, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 18 }}
          style={{
            marginTop: 4,
            padding: "8px 22px",
            borderRadius: 999,
            background: "linear-gradient(135deg, #ff6b9d, #ffd93d)",
            color: "white",
            fontSize: 18,
            letterSpacing: "0.05em",
            boxShadow: "0 6px 18px rgba(255, 107, 157, 0.32)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {countdown}초 뒤 시작
        </motion.div>
      </motion.div>
    </div>
  );
}

function Bullet({ emoji, text }: { emoji: string; text: string }) {
  return (
    <li style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span style={{ fontSize: 20 }}>{emoji}</span>
      <span>{text}</span>
    </li>
  );
}

function DemoRow({
  label,
  pct,
  highlight,
}: {
  label: string;
  pct: number;
  highlight?: boolean;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 36px",
        alignItems: "center",
        color: highlight ? "#3a9648" : "#718096",
      }}
    >
      <span>
        {label}
        {highlight && <span style={{ marginLeft: 4 }}>✓</span>}
      </span>
      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{pct}%</span>
    </div>
  );
}
