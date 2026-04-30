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
              display: 'flex',
              alignItems: 'center',
              gap: cx(10),                       // 컬럼 간 일정 간격 보장
              padding: `${cy(5)} ${cx(10)}`,
              borderRadius: 4,
              background: bg,
              minHeight: cy(20),
            }}>
              {/* 순위 — 고정 너비 + 우측 정렬 */}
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
                minWidth: 0,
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
