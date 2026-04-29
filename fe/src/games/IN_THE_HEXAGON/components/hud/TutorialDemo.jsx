import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * HEX 미니 데모 — SVG로 핵심 메커니즘 반복 재생.
 *
 * 안정화 (헥사곤 일그러짐 fix):
 *   - 정사각형 부모(120×120) + 정사각형 viewBox(0 0 100 100) → 정육각형 보장
 *   - <polygon> 대신 <polyline>으로 open shape 구현 (gap 표현)
 *     * polygon은 자동 close라 위쪽 변까지 그려져 gap이 막힘
 *   - <motion.g> wrapper로 transform 적용 (motion.polyline 직접보다 안정)
 */
const LOOP_MS = 4000;
const STAGE_W = 320;
const STAGE_H = 120;

export function HexTutorialDemo() {
  const [loopKey, setLoopKey] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setLoopKey((k) => k + 1), LOOP_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <div style={{
      position: 'relative',
      width: STAGE_W, height: STAGE_H,
      borderRadius: 8,
      overflow: 'hidden',
      background: 'linear-gradient(180deg, #08101a 0%, #02060c 100%)',
      border: '1px solid rgba(140,180,255,0.25)',
    }}>
      {/* 별 점 정적 배경 */}
      <div style={{
        position: 'absolute', inset: 0,
        backgroundImage: `
          radial-gradient(0.8px 0.8px at 200px 22px, rgba(160,200,255,0.5), transparent),
          radial-gradient(0.6px 0.6px at 270px 50px, rgba(255,255,255,0.4), transparent),
          radial-gradient(0.7px 0.7px at 240px 90px, rgba(200,160,255,0.5), transparent)
        `,
      }} />

      {/* 정사각형 데모 영역 — 좌측 120×120 */}
      <div style={{
        position: 'absolute',
        left: 0, top: 0,
        width: STAGE_H, height: STAGE_H,    // 120×120 정사각형
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg
          viewBox="0 0 100 100"
          width="100%" height="100%"
          preserveAspectRatio="xMidYMid meet"   // 비율 유지 (헥사곤 일그러짐 방지)
          style={{ display: 'block' }}
        >
          {/* 외곽 헥사곤 가이드 (얇은 선) */}
          <polygon
            points={hexPoints(50, 50, 42)}
            fill="none" stroke="rgba(140,180,255,0.18)" strokeWidth="0.6"
          />

          {/* 코어 헥사곤 (가운데 작은 6각형) */}
          <polygon
            points={hexPoints(50, 50, 12)}
            fill="rgba(20,28,48,0.9)"
            stroke="#80b0ff" strokeWidth="1.2"
          />

          {/* 다가오는 벽 — 5변 polyline (위쪽 1변 = gap)
              <g> wrapper에 framer-motion transform 적용 → SVG transform 호환성 OK */}
          <motion.g
            key={`wall-${loopKey}`}
            initial={{ scale: 1.85, opacity: 0 }}
            animate={{
              scale:   [1.85, 1.85, 0.6,  0.6],
              opacity: [0,    0.95, 0.95, 0],
            }}
            transition={{
              duration: LOOP_MS / 1000,
              times: [0, 0.15, 0.78, 0.92],
              ease: 'linear',
            }}
            style={{
              transformOrigin: '50px 50px',
              transformBox: 'view-box',
            }}
          >
            <polyline
              points={openHexPoints(50, 50, 42)}
              fill="none" stroke="#ff80d0" strokeWidth="1.5"
              strokeLinecap="round" strokeLinejoin="round"
            />
          </motion.g>

          {/* gap 안내 — 위쪽 정점 위 dashed line */}
          <line x1="50" y1="2" x2="50" y2="14"
                stroke="#ffe080" strokeWidth="0.5"
                strokeDasharray="1.5 1.5" opacity="0.7" />
          <text x="50" y="9" fill="#ffe080" fontSize="5"
                fontWeight="800" textAnchor="middle">gap</text>

          {/* 플레이어 커서 — 코어 둘레를 회전 */}
          <motion.g
            key={`player-${loopKey}`}
            initial={{ rotate: 60 }}
            animate={{ rotate: [60, 60, -90, -90] }}
            transition={{
              duration: LOOP_MS / 1000,
              times: [0, 0.15, 0.55, 1],
              ease: 'easeInOut',
            }}
            style={{
              transformOrigin: '50px 50px',
              transformBox: 'view-box',
            }}
          >
            {/* 위쪽(50, ~28)에 작은 정삼각형 */}
            <polygon
              points="50,26 47,33 53,33"
              fill="#fff" stroke="#80b0ff" strokeWidth="0.6"
            />
          </motion.g>
        </svg>
      </div>

      {/* 좌/우 화살표 키 인디케이터 — 데모 영역 옆 */}
      <ArrowKey side="left"  loopKey={loopKey} />
      <ArrowKey side="right" loopKey={loopKey} />

      {/* 캡션 */}
      <div style={{
        position: 'absolute',
        right: 12, bottom: 8,
        fontFamily: 'monospace', fontSize: 9,
        color: 'rgba(255,224,128,0.7)',
        letterSpacing: 1,
      }}>
        ← 빈 틈으로 정렬
      </div>
    </div>
  );
}

// ── helpers ────────────────────────────────────────────────────
/** 정육각형 6 정점. 위쪽 정점부터 시계방향. */
function hexPoints(cx, cy, r) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (i * 60 - 90) * Math.PI / 180;
    return `${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`;
  }).join(' ');
}

/**
 * 위쪽 1변(=gap)을 비운 5변 polyline.
 * 정점 순서: 1(우상) → 2(우하) → 3(아래) → 4(좌하) → 5(좌상)
 * (vertex 0=위쪽 정점 양쪽으로 폴리라인 끝점 → 위쪽 변이 자연스럽게 비어있음)
 */
function openHexPoints(cx, cy, r) {
  const pts = [];
  for (let i = 1; i <= 5; i++) {
    const a = (i * 60 - 90) * Math.PI / 180;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

function ArrowKey({ side, loopKey }) {
  const isLeft = side === 'left';
  const peakStart = isLeft ? 0.15 : 0.40;
  const peakEnd   = isLeft ? 0.40 : 0.55;
  return (
    <motion.div
      key={`${side}-${loopKey}`}
      initial={{ opacity: 0.3, scale: 1 }}
      animate={{
        opacity: [0.3, 0.3, 1.0, 1.0, 0.3, 0.3],
        scale:   [1,   1,   1.2, 1.2, 1,   1],
      }}
      transition={{
        duration: LOOP_MS / 1000,
        times: [0, peakStart - 0.05, peakStart, peakEnd, peakEnd + 0.05, 1],
      }}
      style={{
        position: 'absolute',
        top: 14,
        [isLeft ? 'left' : 'right']: 14,
        padding: '4px 10px',
        borderRadius: 4,
        background: 'rgba(20,32,52,0.9)',
        border: '2px solid #8ab0c8',
        color: '#e8f0f8',
        fontFamily: 'monospace',
        fontSize: 13,
        fontWeight: 700,
        boxShadow: '0 0 8px rgba(140,180,255,0.4)',
      }}
    >
      {isLeft ? '←' : '→'}
    </motion.div>
  );
}
