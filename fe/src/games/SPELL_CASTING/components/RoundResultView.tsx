import type { ReactElement } from 'react';
import type { GameResult } from '../core/types';

interface RoundResultViewProps {
  result: GameResult;
}

export function RoundResultView({ result }: RoundResultViewProps): ReactElement {
  return (
    <div style={styles.root}>
      <div style={styles.title}>영창 종료</div>
      <div style={styles.score}>{result.score.toLocaleString()}점</div>
      <div style={styles.detail}>
        {result.totalCompletedSequences}개 시퀀스 완성 / 최대 {result.maxCombo}콤보
      </div>
    </div>
  );
}

const styles = {
  root: {
    position: 'absolute' as const,
    inset: 0,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    background: 'rgba(8, 6, 20, 0.85)',
    color: '#ffffff',
    fontFamily: 'Pretendard, sans-serif',
    pointerEvents: 'auto' as const,
    zIndex: 30,
  },
  title: {
    fontSize: 28,
    fontWeight: 700,
    letterSpacing: '0.06em',
    opacity: 0.85,
  },
  score: {
    fontSize: 64,
    fontWeight: 800,
    color: '#ffd166',
    textShadow: '0 0 30px rgba(255,209,102,0.5)',
    fontVariantNumeric: 'tabular-nums' as const,
  },
  detail: {
    fontSize: 18,
    opacity: 0.7,
  },
} as const;
