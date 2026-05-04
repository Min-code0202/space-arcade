import type { ReactElement } from 'react';
import { ASSETS } from '../assetRegistry';
import type { RuneKey } from '../core/types';

interface TutorialOverlayProps {
  /** 남은 튜토리얼 시간(초). 0이 되면 자동 종료. */
  remainingSec: number;
}

interface RuneRow {
  key: RuneKey;
  element: string;
  color: string;
}

const RUNE_ROWS: RuneRow[] = [
  { key: 'D', element: '불', color: '#ff6b3d' },
  { key: 'F', element: '물', color: '#3da2ff' },
  { key: 'J', element: '바람', color: '#9be38d' },
  { key: 'K', element: '땅', color: '#c8a35a' },
];

/**
 * 마법 영창 시작 전 강제 시청 튜토리얼.
 * scheduledStartAt 기준 0~TUTORIAL_DURATION_SEC 동안 노출.
 */
export function TutorialOverlay({ remainingSec }: TutorialOverlayProps): ReactElement {
  const display = Math.max(1, Math.ceil(remainingSec));
  return (
    <div style={styles.root}>
      <div style={styles.eyebrow}>마법 영창 — 조작 안내</div>
      <div style={styles.title}>화면에 뜨는 룬을 순서대로 입력</div>

      <div style={styles.runeGrid}>
        {RUNE_ROWS.map((row) => (
          <div key={row.key} style={styles.runeCard}>
            <img src={ASSETS.rune[row.key]} alt={row.element} style={styles.runeIcon} />
            <span style={{ ...styles.runeKey, borderColor: row.color, color: row.color }}>
              {row.key}
            </span>
            <span style={styles.runeLabel}>{row.element}</span>
          </div>
        ))}
      </div>

      <div style={styles.hintList}>
        <p style={styles.hint}>· 시퀀스를 끝까지 맞추면 마법이 발사되고 보너스 점수</p>
        <p style={styles.hint}>· 콤보가 쌓이면 점수 배율이 최대 ×5까지 증가</p>
        <p style={styles.hint}>· 틀리면 잠깐 입력 잠금 — 정답이 올 때까지 대기</p>
      </div>

      <div style={styles.countdown}>곧 시작합니다 · {display}</div>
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
    gap: 28,
    padding: '60px 80px',
    background:
      'radial-gradient(ellipse at 50% 30%, rgba(70, 50, 130, 0.85), rgba(8, 6, 20, 0.96) 75%)',
    color: '#ffffff',
    fontFamily: 'Pretendard, sans-serif',
    zIndex: 25,
  },
  eyebrow: {
    fontSize: 13,
    letterSpacing: '0.4em',
    color: 'rgba(200, 180, 255, 0.7)',
    textTransform: 'uppercase' as const,
  },
  title: {
    fontSize: 38,
    fontWeight: 800,
    letterSpacing: '0.02em',
    textShadow: '0 0 30px rgba(170, 140, 240, 0.5)',
  },
  runeGrid: {
    display: 'flex',
    gap: 24,
  },
  runeCard: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 8,
    padding: '18px 24px',
    background: 'rgba(15, 10, 35, 0.6)',
    border: '1px solid rgba(170, 140, 240, 0.25)',
    borderRadius: 14,
    minWidth: 110,
  },
  runeIcon: {
    width: 56,
    height: 56,
    imageRendering: 'pixelated' as const,
  },
  runeKey: {
    fontSize: 26,
    fontWeight: 800,
    width: 44,
    height: 44,
    borderRadius: 10,
    border: '2px solid',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontVariantNumeric: 'tabular-nums' as const,
  },
  runeLabel: {
    fontSize: 14,
    opacity: 0.85,
    letterSpacing: '0.08em',
  },
  hintList: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 6,
    alignItems: 'flex-start',
  },
  hint: {
    margin: 0,
    fontSize: 15,
    color: 'rgba(220, 210, 255, 0.85)',
  },
  countdown: {
    marginTop: 8,
    fontSize: 15,
    letterSpacing: '0.3em',
    color: 'rgba(200, 180, 255, 0.75)',
    fontVariantNumeric: 'tabular-nums' as const,
  },
} as const;
