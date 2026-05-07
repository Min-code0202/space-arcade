// 게임 타이틀 옆 i 버튼 — 마우스 호버 시 점수/룰 안내 카드 표시.
// 발판/적 이미지를 함께 보여주며 점수 안내. 콤보 룰은 하단 별도 문구.
// ready phase 동안 깜빡임으로 시선 유도 (CSS 애니메이션).

import { useState } from "react";
import { FROG_HOP_ASSETS } from "../render/assetRegistry";

interface Props {
  blink?: boolean; // ready phase 깜빡임
}

export function InfoTooltip({ blink = false }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 28,
        height: 28,
        borderRadius: "50%",
        background: "rgba(255,255,255,0.12)",
        border: "1px solid rgba(255,255,255,0.35)",
        color: "white",
        fontWeight: 700,
        fontSize: 14,
        cursor: "help",
        userSelect: "none",
        animation: blink ? "frog-info-blink 1s ease-in-out infinite" : undefined,
      }}
    >
      i
      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 10px)",
            left: 0,
            zIndex: 50,
            background: "rgba(8, 16, 28, 0.95)",
            border: "1px solid rgba(255,255,255,0.18)",
            borderRadius: 12,
            padding: "16px 18px",
            color: "white",
            fontSize: 13,
            lineHeight: 1.5,
            minWidth: 280,
            boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
            pointerEvents: "none",
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>
            점수 안내
          </div>
          <Row img={FROG_HOP_ASSETS.lotus} label="연꽃잎(큰)" desc="안전, 흐름과 함께 이동" />
          <Row
            img={FROG_HOP_ASSETS.lotus}
            imgScale={0.62}
            label="연꽃잎(작은)"
            desc="도착하면 +5 보너스"
          />
          <Row img={FROG_HOP_ASSETS.rock} label="돌멩이" desc="안전, 고정 발판" />
          <Row img={FROG_HOP_ASSETS.crocodile} label="악어 / 물" desc="닿으면 즉사" />
          <div
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTop: "1px solid rgba(255,255,255,0.1)",
              fontSize: 12,
              color: "rgba(255,255,255,0.75)",
            }}
          >
            <div>한 칸 전진 +10 / 작은 잎 도착 +5</div>
            <div>콤보 5+ +5, 10+ +10, 15+ +15</div>
          </div>
        </div>
      )}
      <style>{`
        @keyframes frog-info-blink {
          0%, 100% { box-shadow: 0 0 0 0 rgba(255,221,102,0.0); }
          50% { box-shadow: 0 0 0 6px rgba(255,221,102,0.45); }
        }
      `}</style>
    </div>
  );
}

function Row({
  img,
  imgScale = 1,
  label,
  desc,
}: {
  img: string;
  imgScale?: number;
  label: string;
  desc: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        margin: "6px 0",
      }}
    >
      <div
        style={{
          width: 36,
          height: 36,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <img
          src={img}
          alt={label}
          style={{
            width: 30 * imgScale,
            height: 30 * imgScale,
            objectFit: "contain",
            imageRendering: "pixelated",
          }}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ fontWeight: 600 }}>{label}</span>
        <span style={{ fontSize: 11, color: "rgba(255,255,255,0.65)" }}>
          {desc}
        </span>
      </div>
    </div>
  );
}
