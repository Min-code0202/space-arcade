import type { ReactElement } from 'react';

interface CountdownOverlayProps {
  /** 표시할 카운트다운 숫자. 1~COUNTDOWN_START 사이일 때만 표시되도록 호출자가 제어. */
  number: number;
}

export function CountdownOverlay({ number }: CountdownOverlayProps): ReactElement {
  return (
    <div style={styles.root}>
      <div style={styles.number}>{number > 0 ? number : 'START'}</div>
    </div>
  );
}

const styles = {
  root: {
    position: 'absolute' as const,
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'radial-gradient(ellipse at center, rgba(15,10,35,0.4), rgba(0,0,0,0.7))',
    pointerEvents: 'none' as const,
    zIndex: 20,
  },
  number: {
    fontFamily: 'Pretendard, sans-serif',
    fontSize: 120,
    fontWeight: 800,
    color: '#ffffff',
    textShadow: '0 0 40px rgba(170,140,240,0.7)',
    letterSpacing: '0.04em',
  },
} as const;
