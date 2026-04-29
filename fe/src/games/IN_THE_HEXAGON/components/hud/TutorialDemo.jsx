import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * HEX 미니 데모 — SVG로 핵심 메커니즘을 반복 재생.
 * 4초 루프: 헥사곤 외곽에서 벽 segment가 안쪽으로 다가옴 → 플레이어 커서가 빈 틈으로 회전 정렬 → 통과.
 *
 * - 320×120 박스
 * - 도형 기반 (게임 자체가 기하학) — 별도 스프라이트 불필요
 * - 좌/우 화살표 키 인디케이터가 회전 시점에 강조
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

  // 중심 좌표
  const cx = 60;
  const cy = STAGE_H / 2;
  const radiusInner = 14;     // 중앙 헥사곤 코어
  const radiusPlayer = 22;    // 플레이어 회전 반경
  const wallStartR = 95;      // 벽 시작 반경
  const wallEndR   = 30;      // 벽 끝 반경 (코어 직전)

  // 6각형 코어 points
  const hexPoints = Array.from({ length: 6 }, (_, i) => {
    const a = (i * 60 - 90) * Math.PI / 180;
    return `${(cx + Math.cos(a) * radiusInner).toFixed(1)},${(cy + Math.sin(a) * radiusInner).toFixed(1)}`;
  }).join(' ');

  return (
    <div style={{
      position: 'relative',
      width: STAGE_W, height: STAGE_H,
      borderRadius: 8,
      overflow: 'hidden',
      background: 'linear-gradient(180deg, #08101a 0%, #02060c 100%)',
      border: '1px solid rgba(140,180,255,0.25)',
    }}>
      <svg width={STAGE_W} height={STAGE_H} viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
           style={{ position: 'absolute', inset: 0 }}>
        {/* 별 점 */}
        <circle cx="180" cy="22" r="0.8" fill="#a0c0ff" opacity="0.5" />
        <circle cx="240" cy="50" r="0.6" fill="#fff" opacity="0.4" />
        <circle cx="280" cy="14" r="0.7" fill="#c0a0ff" opacity="0.5" />
        <circle cx="220" cy="90" r="0.5" fill="#fff" opacity="0.4" />

        {/* 외곽 헥사곤 hint (얇은 가이드) */}
        <polygon
          points={Array.from({ length: 6 }, (_, i) => {
            const a = (i * 60 - 90) * Math.PI / 180;
            return `${(cx + Math.cos(a) * 50).toFixed(1)},${(cy + Math.sin(a) * 50).toFixed(1)}`;
          }).join(' ')}
          fill="none" stroke="rgba(140,180,255,0.18)" strokeWidth="1"
        />

        {/* 코어 헥사곤 */}
        <polygon points={hexPoints}
                 fill="rgba(20,28,48,0.9)"
                 stroke="#80b0ff" strokeWidth="1.5" />

        {/* 다가오는 벽 segment — 외부 → 내부 */}
        <motion.g
          key={`wall-${loopKey}`}
          initial={{ scale: wallStartR / 50, opacity: 0 }}
          animate={{
            scale: [wallStartR / 50, wallStartR / 50, wallEndR / 50, wallEndR / 50],
            opacity: [0, 0.95, 0.95, 0],
          }}
          transition={{
            duration: LOOP_MS / 1000,
            times: [0, 0.15, 0.78, 0.92],
            ease: 'linear',
          }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
        >
          {/* 벽 = 헥사곤 외곽 5변 (1변은 gap, 위쪽 60° 영역) */}
          <polygon
            points={[
              [cx + Math.cos((30 - 90) * Math.PI / 180) * 50,
               cy + Math.sin((30 - 90) * Math.PI / 180) * 50],
              [cx + Math.cos((90 - 90) * Math.PI / 180) * 50,
               cy + Math.sin((90 - 90) * Math.PI / 180) * 50],
              [cx + Math.cos((150 - 90) * Math.PI / 180) * 50,
               cy + Math.sin((150 - 90) * Math.PI / 180) * 50],
              [cx + Math.cos((210 - 90) * Math.PI / 180) * 50,
               cy + Math.sin((210 - 90) * Math.PI / 180) * 50],
              [cx + Math.cos((270 - 90) * Math.PI / 180) * 50,
               cy + Math.sin((270 - 90) * Math.PI / 180) * 50],
            ].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
            fill="none" stroke="#ff80d0" strokeWidth="2.5"
          />
        </motion.g>

        {/* gap 표시 — 위쪽 빈 영역 강조 (정적) */}
        <line x1={cx} y1={cy - 56} x2={cx} y2={cy - 30}
              stroke="#ffe080" strokeWidth="0.8" strokeDasharray="2 2" opacity="0.6" />

        {/* 플레이어 커서 — 코어 둘레를 회전 (loop 동안 우→상 = -90° 회전) */}
        <motion.g
          key={`player-${loopKey}`}
          animate={{ rotate: [60, 60, -90, -90] }}
          transition={{
            duration: LOOP_MS / 1000,
            times: [0, 0.15, 0.55, 1],
            ease: 'easeInOut',
          }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
        >
          {/* 커서 = 작은 삼각형 (radiusPlayer만큼 위에) */}
          <polygon
            points={`${cx},${cy - radiusPlayer - 6} ${cx - 4},${cy - radiusPlayer + 2} ${cx + 4},${cy - radiusPlayer + 2}`}
            fill="#fff" stroke="#80b0ff" strokeWidth="0.8"
          />
        </motion.g>
      </svg>

      {/* 좌/우 화살표 인디케이터 — 회전 시점에 강조 */}
      <ArrowKey side="left"  loopKey={loopKey} />
      <ArrowKey side="right" loopKey={loopKey} />

      {/* 캡션 — gap 안내 */}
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

function ArrowKey({ side, loopKey }) {
  // 좌측 키는 회전 초반(0.15~0.45), 우측 키는 후반(0.4~0.55)에 강조 — 사용자가 양쪽 다 쓴다는 메시지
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
        top: 8,
        [isLeft ? 'left' : 'right']: 110,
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
