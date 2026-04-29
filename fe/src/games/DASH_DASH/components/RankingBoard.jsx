import { memo } from 'react';
import { cx, cy, fsize, FONT_DISPLAY, FONT_NUMERIC, PANEL_BG } from './hud/tokens.js';

// ── RankingBoard ──────────────────────────────────
// 통합 플랫폼 실시간 랭킹 패널 — 우측 상단 오버레이 (16:9 스테이지 내부).
function RankingBoardComponent({ ranking }) {
  const me = ranking.myEntry;
  const myRankTop3 = (me?.rank ?? Infinity) <= 3;
  const myRankTop5 = (me?.rank ?? Infinity) <= 5;

  return (
    <div style={{
      position:  'absolute',
      top:       cy(72),
      right:     cx(10),
      width:     cx(210),
      padding:   `${cy(10)} ${cx(12)}`,
      background: PANEL_BG,
      border:    '1px solid rgba(255,196,120,0.18)',
      borderRadius: 10,
      color:     '#ffe9c2',
      fontFamily: FONT_DISPLAY,
      backdropFilter: 'blur(6px)',
      zIndex:    20,
      pointerEvents: 'none',
      display:   'flex',
      flexDirection: 'column',
      gap:       cy(6),
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: cx(6),
      }}>
        <span style={{
          fontSize: fsize(11),
          letterSpacing: 2,
          color: '#d6b07a',
          textTransform: 'uppercase',
        }}>RANKING</span>
        <span style={{
          fontSize: fsize(9),
          padding: `${cy(2)} ${cx(6)}`,
          borderRadius: 999,
          background: ranking.isLive ? 'rgba(255,186,92,0.22)' : 'rgba(255,255,255,0.08)',
          color: ranking.isLive ? '#ffd88a' : '#c9b48a',
          letterSpacing: 1.5,
        }}>
          {ranking.isLive ? 'LIVE' : '예시'}
        </span>
      </div>

      <div style={{
        display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
        gap: cx(6),
        padding: `${cy(6)} ${cx(8)}`,
        borderRadius: 6,
        background: 'rgba(48,24,10,0.6)',
        border: '1px solid rgba(255,196,120,0.12)',
      }}>
        <span style={{ fontSize: fsize(11), color: '#c69868' }}>MY RANK</span>
        <strong style={{
          fontSize: fsize(18),
          fontFamily: FONT_NUMERIC,
          color: myRankTop3 ? '#ffd26b' : myRankTop5 ? '#ffb07a' : '#ffe9c2',
        }}>#{me?.rank ?? '-'}</strong>
      </div>

      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: cy(3) }}>
        {ranking.displayedEntries.map((entry) => {
          const mine  = entry.isCurrentUser;
          const color = mine ? (myRankTop3 ? '#ffe3a6' : myRankTop5 ? '#ffcc9a' : '#fff1c2') : '#ffe9c2';
          const bg    = mine
            ? (myRankTop3 ? 'rgba(255,196,90,0.22)' : myRankTop5 ? 'rgba(240,140,80,0.18)' : 'rgba(180,120,60,0.16)')
            : 'rgba(255,255,255,0.05)';
          return (
            <li key={entry.id} style={{
              display: 'grid',
              // 순위 32px(두자리 #99까지 여유) / 닉네임 / 점수 — gap 넉넉하게
              gridTemplateColumns: `${cx(28)} minmax(0,1fr) auto`,
              alignItems: 'center',
              columnGap: cx(10),
              padding: `${cy(5)} ${cx(8)}`,
              borderRadius: 4,
              background: bg,
            }}>
              <span style={{
                fontSize: fsize(10),
                fontFamily: FONT_NUMERIC,
                textAlign: 'right',
                paddingRight: cx(2),
                color,
                opacity: mine ? 1 : 0.75,
                letterSpacing: 0.3,
              }}>#{entry.rank}</span>
              <span style={{
                fontSize: fsize(11),
                color,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                paddingLeft: cx(2),
              }}>{entry.name}</span>
              <strong style={{
                fontSize: fsize(11),
                fontFamily: FONT_NUMERIC,
                color,
                paddingLeft: cx(4),
              }}>{entry.score}</strong>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export const RankingBoard = memo(
  RankingBoardComponent,
  (prev, next) => prev.ranking === next.ranking,
);
