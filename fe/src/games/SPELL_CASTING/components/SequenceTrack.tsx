import type { ReactElement } from 'react';
import { motion, type Variants } from 'framer-motion';
import type { CurrentSequenceState, RuneKey, SequenceSpec } from '../core/types';
import { RuneIcon } from '../scene/RuneIcon';

interface SequenceTrackProps {
  current: CurrentSequenceState | null;
  upcoming: SequenceSpec[];
  /** true면 active 룬을 빨갛게 표시(미스 패널티 lockout 중). */
  isLocked?: boolean;
}

/**
 * lg 셀의 적응형 사이즈 — runeCount가 길어도 stage 좌우로 잘리지 않도록.
 *
 * 가용폭 산정:
 *  - 가상 stage 1280px (SpellCasting.tsx STAGE_WIDTH)
 *  - stage 좌우 padding 24px·24px → 컨텐츠 가용 1232px
 *  - currentRow 좌우 padding 24px·24px → 48px 차감
 *  - 추가 안전 마진 16px 차감(상수/여백 변동 대비)
 *  - 셀 간 gap 16px
 *
 * `12·x + 11·16 + 48 + 16 ≤ 1232` → `x ≤ 82.6` → 12-rune에서 80px가 안전 상한.
 * 짧은 시퀀스(5)면 96px 유지 — clamp(MIN_LG, MAX_LG).
 */
const MAX_LG_CELL = 96;
const MIN_LG_CELL = 60;
const STAGE_AVAILABLE_PX = 1280 - 2 * 24;   // 1232
const ROW_PADDING_PER_SIDE = 24;
const ROW_SAFETY_MARGIN = 16;
const CELL_GAP = 16;

function calcLgCellSize(runeCount: number): number {
  if (runeCount <= 0) return MAX_LG_CELL;
  const available =
    STAGE_AVAILABLE_PX
    - 2 * ROW_PADDING_PER_SIDE
    - ROW_SAFETY_MARGIN
    - (runeCount - 1) * CELL_GAP;
  const ideal = Math.floor(available / runeCount);
  return Math.max(MIN_LG_CELL, Math.min(MAX_LG_CELL, ideal));
}

/**
 * 시퀀스 표시 — 현재 풀고 있는 시퀀스(큰 룬) + 다음 시퀀스 미리보기(작은 룬).
 * 사용자 확정 메커니즘: "리듬게임/기억게임이 아니라 단순 시퀀스" — 전체가 항상 보인다.
 *
 * 입력 진행 상태:
 *   - 이미 입력한 룬: 흐릿하게 (consumed 스타일)
 *   - 다음에 입력할 룬: 강조 (active 스타일, glow)
 *   - 그 이후: 기본 스타일
 */
export function SequenceTrack({
  current,
  upcoming,
  isLocked = false,
}: SequenceTrackProps): ReactElement | null {
  if (!current) return null;

  const lgCellSize = calcLgCellSize(current.spec.runes.length);

  return (
    <div style={styles.root}>
      <div style={styles.currentRow}>
        {current.spec.runes.map((rune, idx) => {
          const state =
            idx < current.cursor ? 'consumed' : idx === current.cursor ? 'active' : 'pending';
          return (
            <RuneCell
              key={idx}
              rune={rune}
              size="lg"
              cellSize={lgCellSize}
              state={state}
              locked={isLocked && state === 'active'}
            />
          );
        })}
      </div>

      {upcoming.length > 0 && (
        <div style={styles.upcomingWrap}>
          <span style={styles.upcomingLabel}>다음 영창</span>
          <div style={styles.upcomingList}>
            {upcoming.map((spec) => (
              <div key={spec.index} style={styles.upcomingRow}>
                {spec.runes.map((rune, idx) => (
                  <RuneCell key={idx} rune={rune} size="sm" state="pending" />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface RuneCellProps {
  rune: RuneKey;
  size: 'sm' | 'lg';
  /** lg 모드일 때 적용할 동적 셀 크기(px). 미지정 시 MAX_LG_CELL. sm은 무시. */
  cellSize?: number;
  state: 'consumed' | 'active' | 'pending';
  locked?: boolean;
}

function RuneCell({
  rune,
  size,
  cellSize,
  state,
  locked = false,
}: RuneCellProps): ReactElement {
  const base = size === 'lg' ? styles.cellLg : styles.cellSm;
  const variant =
    state === 'consumed'
      ? styles.cellConsumed
      : state === 'active'
        ? styles.cellActive
        : styles.cellPending;
  const accent = RUNE_ACCENTS[rune];

  // lockout 중 active 셀: 빨간 강조 + 빨간 glow
  const borderColor = locked ? '#ff4a4a' : state === 'active' ? accent : variant.borderColor;
  const boxShadow = locked
    ? '0 0 16px rgba(255, 74, 74, 0.85)'
    : state === 'active'
      ? `0 0 12px ${accent}`
      : variant.boxShadow;
  const background = locked ? 'rgba(120, 30, 30, 0.55)' : variant.background;

  // lg는 cellSize 비례, sm은 고정. 96px 기준으로 잡힌 비율을 유지(아이콘 ≈ 50%, 라벨 ≈ 21%, 폰트 ≈ 44%).
  const lgSize = cellSize ?? MAX_LG_CELL;
  const iconSize = size === 'lg' ? Math.round(lgSize * 0.5) : 14;
  const labelSize = size === 'lg' ? Math.round(lgSize * 0.21) : 10;
  const lgOverride =
    size === 'lg'
      ? {
          width: lgSize,
          height: lgSize,
          fontSize: Math.round(lgSize * 0.44),
        }
      : null;

  return (
    <motion.div
      initial={false}
      animate={state}
      variants={cellMotionVariants}
      style={{
        ...base,
        ...variant,
        ...lgOverride,
        background,
        borderColor,
        boxShadow,
      }}
    >
      <RuneIcon rune={rune} size={iconSize} />
      <span style={{ fontSize: labelSize, fontWeight: 700, marginTop: 1 }}>{rune}</span>
    </motion.div>
  );
}

/**
 * 셀 상태별 모션.
 *  - active: 살짝 떠 있는 듯한 정적 강조 (외곽 강조는 box-shadow가 처리)
 *  - consumed: active → consumed 전환 순간 scale 펄스 + 옆으로 살짝 튕김
 *  - pending: 정적
 *
 * `initial={false}` 와 함께 쓰면 마운트 시점에는 발화하지 않고 상태 전환에만 발화.
 */
const cellMotionVariants: Variants = {
  pending: { scale: 1, y: 0 },
  active: {
    scale: 1,
    y: [-1, 1, -1],
    transition: { y: { duration: 1.2, repeat: Infinity, ease: 'easeInOut' } },
  },
  consumed: {
    scale: [1.25, 1],
    y: 0,
    transition: { duration: 0.22, ease: 'easeOut' },
  },
};

/** 4원소 룬 색상 — 마법 컨셉 (불=주황, 물=파랑, 바람=녹색, 땅=황토). 이후 에셋 도입 시 아이콘으로 교체. */
const RUNE_ACCENTS: Record<RuneKey, string> = {
  D: '#ff7a4a', // 불
  F: '#4aaaff', // 물
  J: '#7adf8a', // 바람
  K: '#d4a44a', // 땅
};

const styles = {
  root: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 24,
    pointerEvents: 'none' as const,
  },
  currentRow: {
    display: 'flex',
    gap: 16,
    padding: '16px 24px',
    background: 'rgba(15, 10, 35, 0.5)',
    borderRadius: 14,
  },
  upcomingWrap: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 6,
  },
  upcomingLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.55)',
    letterSpacing: '0.06em',
  },
  upcomingList: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 6,
  },
  upcomingRow: {
    display: 'flex',
    gap: 4,
  },
  cellLg: {
    width: 96,
    height: 96,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
    fontFamily: 'Pretendard, sans-serif',
    fontSize: 42,
    fontWeight: 700,
    borderRadius: 14,
    border: '2px solid rgba(255, 255, 255, 0.2)',
    boxShadow: 'none',
    transition: 'transform 80ms ease',
    color: '#ffffff',
    background: 'rgba(255, 255, 255, 0.06)',
  },
  cellSm: {
    width: 28,
    height: 28,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
    fontFamily: 'Pretendard, sans-serif',
    fontSize: 13,
    fontWeight: 600,
    borderRadius: 6,
    border: '1px solid rgba(255, 255, 255, 0.18)',
    boxShadow: 'none',
    color: 'rgba(255, 255, 255, 0.85)',
    background: 'rgba(255, 255, 255, 0.04)',
  },
  cellConsumed: {
    background: 'rgba(255, 255, 255, 0.04)',
    color: 'rgba(255, 255, 255, 0.25)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    boxShadow: 'none',
  },
  cellActive: {
    background: 'rgba(255, 255, 255, 0.18)',
    color: '#ffffff',
    borderColor: '#ffffff',
    boxShadow: '0 0 12px rgba(255,255,255,0.6)',
  },
  cellPending: {
    background: 'rgba(255, 255, 255, 0.06)',
    color: '#ffffff',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    boxShadow: 'none',
  },
} as const;
