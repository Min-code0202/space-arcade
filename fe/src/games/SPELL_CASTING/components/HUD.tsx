import type { ReactElement } from 'react';

interface HUDProps {
  remainingSec: number;
  score: number;
  combo: number;
  multiplier: number;
  maxCombo: number;
  totalCompletedSequences: number;
}

/**
 * 상단 HUD — 시간/점수/콤보/배율.
 * 절대 위치(absolute)로 캔버스 위에 오버레이. 마우스 이벤트 영향 X.
 */
export function HUD({
  remainingSec,
  score,
  combo,
  multiplier,
  maxCombo,
  totalCompletedSequences,
}: HUDProps): ReactElement {
  return (
    <div style={styles.root}>
      <div style={styles.cell}>
        <span style={styles.label}>시간</span>
        <span style={styles.valueLg}>{remainingSec.toFixed(1)}s</span>
      </div>
      <div style={styles.cell}>
        <span style={styles.label}>점수</span>
        <span style={styles.valueLg}>{score.toLocaleString()}</span>
      </div>
      <div style={styles.cell}>
        <span style={styles.label}>콤보</span>
        <span style={styles.valueLg}>
          {combo} <span style={styles.multiplier}>×{multiplier}</span>
        </span>
      </div>
      <div style={styles.cell}>
        <span style={styles.label}>완성</span>
        <span style={styles.value}>{totalCompletedSequences}회</span>
      </div>
      <div style={styles.cell}>
        <span style={styles.label}>최대 콤보</span>
        <span style={styles.value}>{maxCombo}</span>
      </div>
    </div>
  );
}

const styles = {
  root: {
    position: 'absolute' as const,
    top: 16,
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    gap: 32,
    padding: '12px 28px',
    background: 'rgba(15, 10, 35, 0.75)',
    border: '1px solid rgba(170, 140, 240, 0.3)',
    borderRadius: 8,
    color: '#ffffff',
    fontFamily: 'Pretendard, sans-serif',
    fontVariantNumeric: 'tabular-nums' as const,
    pointerEvents: 'none' as const,
    zIndex: 10,
  },
  cell: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 2,
  },
  label: {
    fontSize: 11,
    opacity: 0.7,
    letterSpacing: '0.04em',
  },
  value: {
    fontSize: 16,
    fontWeight: 600,
  },
  valueLg: {
    fontSize: 22,
    fontWeight: 700,
  },
  multiplier: {
    fontSize: 14,
    color: '#ffd166',
    fontWeight: 700,
  },
} as const;
