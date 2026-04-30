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
              display: 'flex',
              alignItems: 'center',
              gap: cx(10),                       // 컬럼 간 일정 간격 보장 (cx 압축돼도 최소 6px)
              padding: `${cy(5)} ${cx(10)}`,
              borderRadius: 4,
              background: bg,
              minHeight: cy(20),
            }}>
              {/* 순위 — 고정 너비 + 우측 정렬 (두자리 #99 수용) */}
              <span style={{
                flex: '0 0 auto',
                minWidth: cx(34),
                textAlign: 'right',
                fontSize: fsize(11),
                fontFamily: FONT_NUMERIC,
                color,
                opacity: mine ? 1 : 0.7,
                letterSpacing: 0.3,
                whiteSpace: 'nowrap',
              }}>#{entry.rank}</span>
              {/* 닉네임 — 가변, ellipsis */}
              <span style={{
                flex: '1 1 auto',
                minWidth: 0,                     // flex 자식이 ellipsis하려면 minWidth 0
                fontSize: fsize(12),
                color,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}>{entry.name}</span>
              {/* 점수 — 우측 고정 */}
              <strong style={{
                flex: '0 0 auto',
                fontSize: fsize(11),
                fontFamily: FONT_NUMERIC,
                color,
                whiteSpace: 'nowrap',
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
