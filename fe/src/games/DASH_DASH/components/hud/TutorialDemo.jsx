import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { DASH_DASH_ASSETS } from '../../cdn';

const playerRunUrl  = DASH_DASH_ASSETS.playerRun;
const playerJumpUrl = DASH_DASH_ASSETS.playerJump;
const spikeUrl      = DASH_DASH_ASSETS.spike;
const coinUrl       = DASH_DASH_ASSETS.coin;

/**
 * DASH 미니 데모 — 실제 게임 스프라이트로 점프 시나리오 반복 재생.
 *
 * 안정화 포인트:
 *   - run / jump 두 sprite를 동시 mount + opacity로 토글 → src 동적 변경 시 깜빡 0
 *   - sprite preload된 상태로 framer-motion 애니메이션 진행
 *   - Vite ?url import — 빌드 시 hash URL, src/games/DASH_DASH/assets/ 위치
 */
const LOOP_MS = 3000;
const PLAYER_SIZE = 56;
const SPIKE_SIZE  = 36;
const COIN_SIZE   = 28;
const STAGE_W = 320;
const STAGE_H = 120;
const GROUND_Y = 6;
const PLAYER_X = 70;
const JUMP_HEIGHT = 56;

// 정적 import URL 매핑 (run/jump/spike/coin)
const SPRITE = {
  player_run:  playerRunUrl,
  player_jump: playerJumpUrl,
  spike:       spikeUrl,
  coin:        coinUrl,
};

export function DashTutorialDemo() {
  const [loopKey, setLoopKey] = useState(0);
  // 'run' | 'jump' — 점프 구간(1.4~2.0s)에서만 'jump'로 전환 (opacity 토글)
  const [phase, setPhase] = useState('run');

  useEffect(() => {
    let timers = [];

    const tick = () => {
      setLoopKey((k) => k + 1);
      setPhase('run');
      timers.push(setTimeout(() => setPhase('jump'), 1400));
      timers.push(setTimeout(() => setPhase('run'),  2000));
    };

    tick();
    const id = setInterval(() => {
      timers.forEach(clearTimeout);
      timers = [];
      tick();
    }, LOOP_MS);

    return () => {
      clearInterval(id);
      timers.forEach(clearTimeout);
    };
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
      {/* 별/먼지 정적 배경 */}
      <div style={{
        position: 'absolute', inset: 0,
        backgroundImage: `
          radial-gradient(1px 1px at 30px 22px, rgba(255,255,255,0.4), transparent),
          radial-gradient(1px 1px at 110px 38px, rgba(255,200,140,0.5), transparent),
          radial-gradient(1px 1px at 220px 14px, rgba(180,200,255,0.4), transparent),
          radial-gradient(1px 1px at 280px 50px, rgba(255,220,180,0.4), transparent)
        `,
      }} />

      {/* 바닥 라인 */}
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        height: GROUND_Y, background: 'linear-gradient(180deg, #8a6a28, #5a4018)',
      }} />

      {/* spike — 우→좌 이동 */}
      <motion.img
        key={`spike-${loopKey}`}
        src={SPRITE.spike}
        alt=""
        draggable={false}
        initial={{ x: STAGE_W }}
        animate={{ x: -SPIKE_SIZE }}
        transition={{ duration: LOOP_MS / 1000, ease: 'linear' }}
        style={{
          position: 'absolute',
          bottom: GROUND_Y,
          width: SPIKE_SIZE, height: SPIKE_SIZE,
          userSelect: 'none',
        }}
      />

      {/* coin — 점프 직후 등장 */}
      <motion.img
        key={`coin-${loopKey}`}
        src={SPRITE.coin}
        alt=""
        draggable={false}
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
          userSelect: 'none',
        }}
      />

      {/* 플레이어 — run/jump 두 sprite 동시 mount + opacity 토글 */}
      <motion.div
        key={`player-${loopKey}`}
        animate={{ y: [0, 0, -JUMP_HEIGHT, -JUMP_HEIGHT, 0, 0] }}
        transition={{
          duration: LOOP_MS / 1000,
          times: [0, 0.47, 0.55, 0.65, 0.78, 1],
          ease: ['linear', 'easeOut', 'linear', 'easeIn', 'linear'],
        }}
        style={{
          position: 'absolute',
          left: PLAYER_X,
          bottom: GROUND_Y,
          width: PLAYER_SIZE, height: PLAYER_SIZE,
        }}
      >
        <img
          src={SPRITE.player_run}
          alt=""
          draggable={false}
          style={{
            position: 'absolute', inset: 0,
            width: '100%', height: '100%',
            opacity: phase === 'run' ? 1 : 0,
            transition: 'opacity 80ms linear',
            userSelect: 'none',
          }}
        />
        <img
          src={SPRITE.player_jump}
          alt=""
          draggable={false}
          style={{
            position: 'absolute', inset: 0,
            width: '100%', height: '100%',
            opacity: phase === 'jump' ? 1 : 0,
            transition: 'opacity 80ms linear',
            userSelect: 'none',
          }}
        />
      </motion.div>

      {/* Space 키 인디케이터 — 점프 시점 강조 */}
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
    </div>
  );
}
