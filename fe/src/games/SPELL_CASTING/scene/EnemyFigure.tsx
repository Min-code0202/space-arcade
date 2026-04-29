import type { ReactElement } from 'react';
import { motion, type Variants } from 'framer-motion';
import { ASSETS, DUMMY_ANIM } from '../assetRegistry';
import { SpriteAnimator } from './SpriteAnimator';

interface EnemyFigureProps {
  /** 시퀀스 완성 시 마법 피격 셰이크 트리거 (값이 바뀔 때마다 흔들림 한 번). */
  hitSignal: number;
}

/**
 * 훈련용 허수아비 — Elthen Training Dummy 스프라이트시트.
 *
 * 32x32 원본 → 128x128 표시 (4배 확대).
 *
 * 피격 표현:
 *   sprite는 항상 idle 재생 — hit row 매핑이 시트마다 달라 어색하거나
 *   빈 영역에 멈추는 사고가 잦았다. 안전하게 wrapper의 framer-motion
 *   흔들림+회전만으로 임팩트를 표현. 향후 정확한 hit row가 확인되면
 *   sprite hit 모션을 다시 도입.
 *
 * 시트 default가 우향이라 가정 — 캐스터(좌)에서 보는 구도라 flipX=true.
 */
export function EnemyFigure({ hitSignal }: EnemyFigureProps): ReactElement {
  return (
    <motion.div
      style={styles.root}
      variants={hitVariants}
      animate={hitSignal > 0 ? `hit-${hitSignal % 2}` : 'idle'}
    >
      <SpriteAnimator
        sheet={ASSETS.dummy.sheet}
        frameW={ASSETS.dummy.frameW}
        frameH={ASSETS.dummy.frameH}
        displayW={128}
        displayH={128}
        spec={DUMMY_ANIM.idle}
        flipX
      />
    </motion.div>
  );
}

const hitVariants: Variants = {
  idle: {
    x: 0,
    rotate: 0,
    transition: { duration: 0.2 },
  },
  // 두 가지 변종 키를 번갈아 사용 — 같은 시그널 값으로는 framer-motion이 재실행 X.
  // hitSignal % 2 로 토글하여 매 시퀀스 완성마다 모션 재발화.
  'hit-0': {
    x: [0, 8, -4, 6, -2, 0],
    rotate: [0, 6, -4, 3, -1, 0],
    transition: { duration: 0.5 },
  },
  'hit-1': {
    x: [0, 10, -5, 7, -3, 0],
    rotate: [0, 8, -5, 4, -1, 0],
    transition: { duration: 0.5 },
  },
};

const styles = {
  root: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
} as const;
