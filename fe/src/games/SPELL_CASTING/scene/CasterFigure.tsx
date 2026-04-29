import type { ReactElement } from 'react';
import { motion, type Variants } from 'framer-motion';
import { ASSETS, type SpriteAnimSpec } from '../assetRegistry';
import { SpriteAnimator } from './SpriteAnimator';

interface CasterFigureProps {
  /** 현재 재생할 spec. idle/cast/castFinal 등 외부에서 결정. */
  spec: SpriteAnimSpec;
  /** spec 변경을 강제로 다시 발화시키려면 증가시키는 카운터.
   *  같은 spec 객체를 다시 보낼 때 (같은 룬 두 번 입력) frame=0 reset 위함. */
  retriggerKey?: number;
  /** 미스 lockout 시 비틀거리는 셰이크 모션 (스프라이트와 별개로 wrapper 흔들림). */
  isLocked?: boolean;
  /** 시퀀스 완성 시 큰 흔들림 (rune-correct는 짧게, sequence-completed는 강하게). */
  intensity?: 'normal' | 'strong';
}

/**
 * 마법사 캐스터 — GandalfHardcore Wizard Pack(Purple) 스프라이트시트.
 *
 * 64x64 원본 → 160x160 으로 2.5배 확대 표시 (픽셀 sharp 유지).
 * 캐스터는 좌측에서 우측의 적을 바라보는 구도이므로 좌우 반전 X.
 */
export function CasterFigure({
  spec,
  retriggerKey = 0,
  isLocked = false,
  intensity = 'normal',
}: CasterFigureProps): ReactElement {
  // retriggerKey가 바뀌면 SpriteAnimator를 재마운트하여 frame=0부터 다시.
  // (같은 spec object를 다시 사용해도 발화하도록)
  return (
    <motion.div
      style={styles.root}
      variants={shakeVariants}
      animate={isLocked ? 'shake' : intensity === 'strong' ? 'castStrong' : 'idle'}
    >
      <SpriteAnimator
        key={retriggerKey}
        sheet={ASSETS.wizard.sheet}
        frameW={ASSETS.wizard.frameW}
        frameH={ASSETS.wizard.frameH}
        displayW={160}
        displayH={160}
        spec={spec}
      />
    </motion.div>
  );
}

const shakeVariants: Variants = {
  idle: {
    x: 0,
    y: [0, -2, 0],
    transition: { duration: 2, repeat: Infinity, ease: 'easeInOut' },
  },
  castStrong: {
    x: [-3, 3, -2, 2, 0],
    transition: { duration: 0.35 },
  },
  shake: {
    x: [-4, 4, -3, 3, -1, 1, 0],
    transition: { duration: 0.4 },
  },
};

const styles = {
  root: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
} as const;
