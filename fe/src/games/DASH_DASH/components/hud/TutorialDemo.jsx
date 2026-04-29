import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * DASH 미니 데모 — 텍스트 가이드 대신 실제 스프라이트로 점프 시나리오를 반복 재생.
 * 3초 루프: 플레이어 달리기 → spike 다가옴 → Space 키 강조 → 점프 → 착지 → 코인 등장.
 *
 * - 320×120 작은 박스 (Tutorial 상단에 끼워넣기)
 * - public/assets/dash-dash/* 의 player_run / player_jump / spike / coin webp 사용
 * - useEffect setInterval로 키(loopKey) 증가시켜 framer-motion 애니메이션 재시작
 */
const LOOP_MS = 3000;
const PLAYER_SIZE = 56;
const SPIKE_SIZE  = 36;
const COIN_SIZE   = 28;
const STAGE_W = 320;
const STAGE_H = 120;
const GROUND_Y = 6;            // 바닥 두께
const PLAYER_X = 70;           // 플레이어 고정 위치
const JUMP_HEIGHT = 56;

const A = (n) => `${import.meta.env.BASE_URL}assets/dash-dash/${n}.webp`;

export function DashTutorialDemo() {
  const [loopKey, setLoopKey] = useState(0);
  // 점프 phase에 맞춰 sprite 교체 (run → jump → run)
  const [sprite, setSprite] = useState('run');

  useEffect(() => {
    const tick = () => {
      setLoopKey((k) => k + 1);
      setSprite('run');
      // 점프 시작 (1.4s) → 착지 (2.0s) 사이만 jump 스프라이트
      const jumpStart = setTimeout(() => setSprite('jump'), 1400);
      const land      = setTimeout(() => setSprite('run'),  2000);
      return () => { clearTimeout(jumpStart); clearTimeout(land); };
    };
    let cleanup = tick();
    const id = setInterval(() => {
      cleanup?.();
      cleanup = tick();
    }, LOOP_MS);
    return () => { clearInterval(id); cleanup?.(); };
  }, []);

  return (
    <div style={{
      position: 'relative',
      width: STAGE_W, height: STAGE_H,
      borderRadius: 8,
      overflow: 'hidden',
      background: 'linear-gradient(180deg, #1a0f08 0%, #0a0604 100%)',
      border: '1px solid rgba(200,160,96,0.25)',
    }}>
      {/* 별/입자 배경 — 정적 dot */}
      <div style={{
        position: 'absolute', inset: 0,
        backgroundImage: `
          radial-gradient(1px 1px at 30px 22px, rgba(255,255,255,0.4), transparent),
          radial-gradient(1px 1px at 110px 38px, rgba(255,200,140,0.5), transparent),
          radial-gradient(1px 1px at 220px 14px, rgba(180,200,255,0.4), transparent),
          radial-gradient(1px 1px at 280px 50px, rgba(255,220,180,0.4), transparent)
        `,
      }} />

      {/* ground line */}
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        height: GROUND_Y, background: 'linear-gradient(180deg, #8a6a28, #5a4018)',
      }} />

      {/* spike — 우→좌 이동, loopKey마다 재시작 */}
      <motion.img
        key={`spike-${loopKey}`}
        src={A('spike')}
        alt=""
        initial={{ x: STAGE_W }}
        animate={{ x: -SPIKE_SIZE }}
        transition={{ duration: LOOP_MS / 1000, ease: 'linear' }}
        style={{
          position: 'absolute',
          bottom: GROUND_Y,
          width: SPIKE_SIZE, height: SPIKE_SIZE,
          imageRendering: 'auto',
        }}
      />

      {/* coin — 점프 직후에만 등장 (1.6s ~ 2.4s) */}
      <motion.img
        key={`coin-${loopKey}`}
        src={A('coin')}
        alt=""
        initial={{ opacity: 0, x: STAGE_W * 0.7, y: -JUMP_HEIGHT * 0.6 }}
        animate={{
          opacity: [0, 1, 1, 0],
          x: [STAGE_W * 0.7, STAGE_W * 0.4, STAGE_W * 0.1, -COIN_SIZE],
          y: [-JUMP_HEIGHT * 0.6, -JUMP_HEIGHT * 0.6, -JUMP_HEIGHT * 0.6, -JUMP_HEIGHT * 0.6],
        }}
        transition={{
          duration: LOOP_MS / 1000,
          times: [0.5, 0.55, 0.85, 1],
          ease: 'linear',
        }}
        style={{
          position: 'absolute',
          bottom: GROUND_Y,
          width: COIN_SIZE, height: COIN_SIZE,
          filter: 'drop-shadow(0 0 4px rgba(255,224,128,0.7))',
        }}
      />

      {/* 플레이어 — x 고정, y만 점프 arc */}
      <motion.img
        key={`player-${loopKey}`}
        src={A(`player_${sprite}`)}
        alt=""
        animate={{
          y: [0, 0, -JUMP_HEIGHT, -JUMP_HEIGHT, 0, 0],
        }}
        transition={{
          duration: LOOP_MS / 1000,
          // 시작 0% 부터 47%는 지면에서 달리기, 50% jump up, 60% peak,
          // 70% start fall, 80% land, 100% loop end
          times: [0, 0.47, 0.55, 0.65, 0.78, 1],
          ease: ['linear', 'easeOut', 'linear', 'easeIn', 'linear'],
        }}
        style={{
          position: 'absolute',
          left: PLAYER_X,
          bottom: GROUND_Y,
          width: PLAYER_SIZE, height: PLAYER_SIZE,
          imageRendering: 'auto',
        }}
      />

      {/* Space 키 인디케이터 — 점프 시점에 강조 */}
      <AnimatePresence>
        <motion.div
          key={`key-${loopKey}`}
          initial={{ opacity: 0.35, scale: 1 }}
          animate={{
            opacity: [0.35, 0.35, 1.0, 1.0, 0.35, 0.35],
            scale:   [1,    1,    1.18, 1.18, 1,    1],
          }}
          transition={{
            duration: LOOP_MS / 1000,
            times: [0, 0.42, 0.5, 0.65, 0.78, 1],
          }}
          style={{
            position: 'absolute',
            top: 8, right: 10,
            padding: '4px 12px',
            borderRadius: 4,
            background: 'rgba(40,26,10,0.9)',
            border: '2px solid #c8a060',
            color: '#ffe8b0',
            fontFamily: 'monospace',
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: 1,
            boxShadow: '0 0 10px rgba(255,224,128,0.5)',
          }}
        >
          Space
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
