import { useState, type ReactElement } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ASSETS, PROJECTILE_ANIM } from '../assetRegistry';
import type { RuneKey } from '../core/types';
import { SpriteAnimator } from './SpriteAnimator';

export interface Projectile {
  /** 고유 ID — 동시에 여러 발이 떠 있을 때 React key. */
  id: number;
  rune: RuneKey;
}

interface ProjectileLayerProps {
  projectiles: Projectile[];
  onProjectileEnd: (id: number) => void;
}

interface Impact {
  id: number;
  rune: RuneKey;
}

/**
 * 시퀀스 완성 시 캐스터(좌)에서 적(우)으로 날아가는 마법 투사체.
 *
 * 좌측 ~18% → 우측 ~82% 호 궤적. 위치 모션은 framer-motion,
 * 발사체 자체 frame 애니메이션은 SpriteAnimator (Projectile sheet.png).
 *
 * 룬별 row 매핑은 ASSETS.projectile.rowByRune. 4 rows = 4 elements 가정 —
 * 시각이 어색하면 그쪽 값만 조정.
 */
export function ProjectileLayer({
  projectiles,
  onProjectileEnd,
}: ProjectileLayerProps): ReactElement {
  // 발사체가 적에 도달했을 때 spawn되는 임팩트 burst. 자체 lifetime으로 자동 제거.
  const [impacts, setImpacts] = useState<Impact[]>([]);
  const [nextImpactId, setNextImpactId] = useState(1);

  const spawnImpact = (rune: RuneKey) => {
    setImpacts((prev) => [...prev, { id: nextImpactId, rune }]);
    setNextImpactId((n) => n + 1);
  };

  const removeImpact = (id: number) => {
    setImpacts((prev) => prev.filter((i) => i.id !== id));
  };

  return (
    <>
      <AnimatePresence>
        {projectiles.map((p) => (
          <motion.div
            key={p.id}
            style={styles.projectile}
            initial={{ left: SPAWN_LEFT, top: SPAWN_TOP, opacity: 1, rotate: 180 }}
            animate={{
              left: [SPAWN_LEFT, IMPACT_LEFT],
              top: SPAWN_TOP,
              opacity: [1, 1, 0],
              rotate: 180,
            }}
            transition={{ duration: 0.55, ease: 'easeOut', times: [0, 0.85, 1] }}
            onAnimationComplete={() => {
              spawnImpact(p.rune);
              onProjectileEnd(p.id);
            }}
          >
            <SpriteAnimator
              sheet={ASSETS.projectile.sheet}
              frameW={ASSETS.projectile.frameW}
              frameH={ASSETS.projectile.frameH}
              displayW={144}
              displayH={48}
              spec={{
                row: ASSETS.projectile.rowByRune[p.rune],
                startCol: PROJECTILE_ANIM.fly.startCol,
                frameCount: PROJECTILE_ANIM.fly.frameCount,
                frameDurationMs: PROJECTILE_ANIM.fly.frameDurationMs,
                loop: PROJECTILE_ANIM.fly.loop,
              }}
            />
          </motion.div>
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {impacts.map((i) => (
          <ImpactBurst key={i.id} rune={i.rune} onDone={() => removeImpact(i.id)} />
        ))}
      </AnimatePresence>
    </>
  );
}

/**
 * 적에 마법이 도달했을 때 터지는 임팩트 burst.
 * 룬 색상으로 빠르게 확대 → 페이드. 0.45초 후 자동 제거.
 */
function ImpactBurst({ rune, onDone }: { rune: RuneKey; onDone: () => void }): ReactElement {
  const color = RUNE_BURST_COLOR[rune];
  return (
    <motion.div
      style={{
        ...styles.impact,
        background: `radial-gradient(circle, ${color} 0%, ${color}88 30%, ${color}00 70%)`,
      }}
      initial={{ left: IMPACT_LEFT, top: IMPACT_TOP, scale: 0.4, opacity: 1 }}
      animate={{ scale: [0.4, 1.6, 2.2], opacity: [1, 0.6, 0] }}
      transition={{ duration: 0.45, ease: 'easeOut', times: [0, 0.4, 1] }}
      onAnimationComplete={onDone}
    />
  );
}

/** 룬별 임팩트 색상 (불=주황, 물=파랑, 바람=녹색, 땅=황토). */
const RUNE_BURST_COLOR: Record<RuneKey, string> = {
  D: '#ff8a3a',
  F: '#5ab4ff',
  J: '#7adf8a',
  K: '#e8b76a',
};

// 발사체 spawn / impact 위치 — 캐스터/적 도형의 위치에 맞춰 한 곳에서 조정.
// figuresRow maxWidth 600px 기준 — 800→600 좁힘에 맞춰 spawn은 우측, impact는 좌측으로 이동.
const SPAWN_LEFT = 'calc(25% + 15px)'; // 캐스터 지팡이 끝 부근 (총 15px 오른쪽)
const SPAWN_TOP = 'calc(72% - 8px)'; // 손/지팡이 위치 (3px 더 위)
// 적(허수아비) 가운데 — 누적 90px 좌측 + 65px 위 (좌상단 방향)
const IMPACT_LEFT = 'calc(69% - 90px)';
const IMPACT_TOP = 'calc(72% - 65px)';

const styles = {
  projectile: {
    position: 'absolute' as const,
    width: 144,
    height: 48,
    transform: 'translate(-50%, -50%)',
    pointerEvents: 'none' as const,
    zIndex: 12,
    // 약한 glow만 — 너무 강하면 픽셀 sharp 손상
    filter: 'drop-shadow(0 0 6px rgba(120, 200, 255, 0.5))',
  },
  impact: {
    position: 'absolute' as const,
    width: 140,
    height: 140,
    transform: 'translate(-50%, -50%)',
    pointerEvents: 'none' as const,
    zIndex: 13,
    borderRadius: '50%',
    mixBlendMode: 'screen' as const,
  },
} as const;
