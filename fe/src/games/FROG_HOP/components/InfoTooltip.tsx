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
        animation: blink
          ? "frog-info-blink 1s ease-in-out infinite"
          : undefined,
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
            게임 안내
          </div>
          <Row
            img={FROG_HOP_ASSETS.lotus}
            label="진한 연잎"
            desc="사라지지 않는 발판"
            imgFilter="brightness(0.65) saturate(1.35)"
          />
          <Row
            img={FROG_HOP_ASSETS.lotus}
            label="연한 연잎"
            desc="점점 사라져요"
          />
          <Row
            img={FROG_HOP_ASSETS.crocodile}
            label="악어"
            desc="닿으면 안돼요"
          />
          <FlyRow label="황금파리" desc="무적! 달리세요!" />
          <div
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTop: "1px solid rgba(255,255,255,0.1)",
              fontSize: 12,
              color: "rgba(255,255,255,0.75)",
            }}
          >
            <div>전진 시 +10</div>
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

// 황금파리 — 자산 이미지 없어 SVG로 인게임 비주얼 모방.
function FlyRow({ label, desc }: { label: string; desc: string }) {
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
        <svg
          width="32"
          height="32"
          viewBox="0 0 32 32"
          aria-label={label}
          role="img"
        >
          {/* halo */}
          <defs>
            <radialGradient id="flyGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(255,230,80,0.7)" />
              <stop offset="100%" stopColor="rgba(255,230,80,0)" />
            </radialGradient>
          </defs>
          <circle cx="16" cy="16" r="15" fill="url(#flyGlow)" />
          {/* 날개 */}
          <ellipse
            cx="11"
            cy="13"
            rx="5"
            ry="3.5"
            fill="rgba(255,255,255,0.7)"
            transform="rotate(-23 11 13)"
          />
          <ellipse
            cx="21"
            cy="13"
            rx="5"
            ry="3.5"
            fill="rgba(255,255,255,0.7)"
            transform="rotate(23 21 13)"
          />
          {/* body */}
          <circle
            cx="16"
            cy="17"
            r="5"
            fill="#ffd84a"
            stroke="#7a4f00"
            strokeWidth="1.4"
          />
        </svg>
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

function Row({
  img,
  imgScale = 1,
  imgFilter,
  label,
  desc,
}: {
  img: string;
  imgScale?: number;
  imgFilter?: string;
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
            filter: imgFilter,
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
