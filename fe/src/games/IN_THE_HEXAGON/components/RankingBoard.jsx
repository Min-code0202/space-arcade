import { memo } from 'react';
import { cx, cy, fsize, FONT_DISPLAY, FONT_NUMERIC, PANEL_BG } from './hud/tokens.js';

// ── RankingBoard ──────────────────────────────────
// 통합 플랫폼 실시간 랭킹 패널 — 우측 상단 오버레이 (16:9 스테이지 내부).
// 소켓 데이터 없을 때는 '예시' 뱃지로 더미 표시, 붙으면 라이브 전환.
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
      border:    '1px solid rgba(140,180,255,0.18)',
      borderRadius: 10,
      color:     '#cfe0ff',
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
          color: '#b8cde6',
          textTransform: 'uppercase',
        }}>RANKING</span>
        <span style={{
          fontSize: fsize(9),
          padding: `${cy(2)} ${cx(6)}`,
          borderRadius: 999,
          background: ranking.isLive ? 'rgba(138,198,255,0.22)' : 'rgba(255,255,255,0.08)',
          color: ranking.isLive ? '#a9e0ff' : '#9fb4d2',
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
        background: 'rgba(20,28,48,0.6)',
        border: '1px solid rgba(140,180,255,0.12)',
      }}>
        <span style={{ fontSize: fsize(11), color: '#8ea9c8' }}>MY RANK</span>
        <strong style={{
          fontSize: fsize(18),
          fontFamily: FONT_NUMERIC,
          color: myRankTop3 ? '#ffd97a' : myRankTop5 ? '#a9f0c8' : '#e6ecff',
        }}>#{me?.rank ?? '-'}</strong>
      </div>

      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: cy(3) }}>
        {ranking.displayedEntries.map((entry) => {
          const mine  = entry.isCurrentUser;
          const color = mine ? (myRankTop3 ? '#ffe9ad' : myRankTop5 ? '#d4ffe8' : '#fff1c2') : '#cfe0ff';
          const bg    = mine
            ? (myRankTop3 ? 'rgba(255,193,80,0.18)' : myRankTop5 ? 'rgba(120,220,170,0.14)' : 'rgba(180,160,90,0.14)')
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
