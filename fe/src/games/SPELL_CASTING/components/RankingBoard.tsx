import { memo, type ReactElement } from 'react';
import type { SpellCastingLeaderboardPayload } from '../socket/types';

interface RankingBoardProps {
  data: SpellCastingLeaderboardPayload;
}

/**
 * SPELL_CASTING 라이브 랭킹 보드.
 *
 * BE LeaderboardBroadcaster가 500ms 간격으로 푸시하는
 * `SPELL_CASTING_LEADERBOARD` envelope의 payload를 그대로 받아 우상단에 표시.
 *
 * - leader 한 줄 (1등 고정)
 * - leader가 neighbors 안에 있으면 leader 줄 생략 (중복 제거)
 * - neighbors 묶음 (1등 + 내 위 2 + 나 + 아래 2 형태)
 * - 내 이름은 강조 (오렌지 톤)
 * - myRank / totalPlayers 헤더
 *
 * 절대 위치라 부모는 position: relative 여야 함.
 */
function RankingBoardComponent({ data }: RankingBoardProps): ReactElement {
  const leader = data.leader;
  const neighbors = data.neighbors;
  // leader가 neighbors[0]과 동일하면 leader 줄을 별도 표시할 필요 없음.
  const showLeaderRow =
    leader !== null && (neighbors.length === 0 || neighbors[0]?.userId !== leader.userId);

  return (
    <div style={styles.root}>
      <div style={styles.header}>
        <span style={styles.title}>RANKING</span>
        <span style={styles.live}>LIVE</span>
      </div>

      <div style={styles.myRankRow}>
        <span style={styles.myRankLabel}>내 순위</span>
        <strong style={styles.myRankValue}>
          #{data.myRank || '-'}{' '}
          <span style={styles.totalPlayers}>/ {data.totalPlayers}</span>
        </strong>
      </div>

      <ol style={styles.list}>
        {showLeaderRow && leader && <RankRow entry={leader} />}
        {showLeaderRow && (
          <li style={styles.divider} aria-hidden>
            ⋮
          </li>
        )}
        {neighbors.slice(0, 10).map((n) => (
          <RankRow key={n.userId} entry={n} />
        ))}
      </ol>
    </div>
  );
}

interface Entry {
  userId: string;
  nickname: string;
  score: number;
  rank: number;
  isMe: boolean;
}

function RankRow({ entry }: { entry: Entry }): ReactElement {
  const top3 = entry.rank <= 3;
  return (
    <li
      style={{
        ...styles.row,
        background: entry.isMe
          ? 'rgba(255, 170, 90, 0.22)'
          : 'rgba(255, 255, 255, 0.04)',
        color: entry.isMe ? '#ffd88a' : top3 ? '#ffe9c2' : '#dfd3a8',
      }}
    >
      <span style={styles.rank}>{entry.rank}</span>
      <span style={styles.name}>{entry.nickname}</span>
      <strong style={styles.score}>{entry.score.toLocaleString()}</strong>
    </li>
  );
}

export const RankingBoard = memo(
  RankingBoardComponent,
  (prev, next) => prev.data === next.data,
);

const styles = {
  root: {
    position: 'absolute' as const,
    bottom: 16,
    left: 16,
    width: 220,
    padding: '12px 14px',
    background: 'rgba(15, 10, 35, 0.78)',
    border: '1px solid rgba(170, 140, 240, 0.3)',
    borderRadius: 10,
    color: '#ffe9c2',
    fontFamily: 'Pretendard, sans-serif',
    backdropFilter: 'blur(6px)',
    zIndex: 25,
    pointerEvents: 'none' as const,
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 8,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 11,
    letterSpacing: '0.16em',
    color: '#c8aaff',
    textTransform: 'uppercase' as const,
  },
  live: {
    fontSize: 9,
    padding: '2px 6px',
    borderRadius: 999,
    background: 'rgba(255, 80, 80, 0.25)',
    color: '#ff9a8a',
    letterSpacing: '0.12em',
  },
  myRankRow: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    padding: '6px 8px',
    borderRadius: 6,
    background: 'rgba(48, 30, 80, 0.6)',
    border: '1px solid rgba(170, 140, 240, 0.12)',
  },
  myRankLabel: {
    fontSize: 11,
    color: '#a48aff',
  },
  myRankValue: {
    fontSize: 16,
    fontVariantNumeric: 'tabular-nums' as const,
    color: '#ffd88a',
  },
  totalPlayers: {
    fontSize: 11,
    color: '#a48aff',
    fontWeight: 400,
  },
  list: {
    margin: 0,
    padding: 0,
    listStyle: 'none' as const,
    display: 'grid' as const,
    gap: 3,
  },
  row: {
    display: 'grid' as const,
    gridTemplateColumns: '20px minmax(0, 1fr) auto',
    alignItems: 'center',
    gap: 6,
    padding: '4px 6px',
    borderRadius: 4,
    fontSize: 12,
    fontVariantNumeric: 'tabular-nums' as const,
  },
  rank: {
    textAlign: 'center' as const,
    fontWeight: 600,
  },
  name: {
    whiteSpace: 'nowrap' as const,
    overflow: 'hidden' as const,
    textOverflow: 'ellipsis' as const,
  },
  score: {
    fontVariantNumeric: 'tabular-nums' as const,
  },
  divider: {
    textAlign: 'center' as const,
    color: 'rgba(255,255,255,0.3)',
    fontSize: 10,
    margin: '2px 0',
    listStyle: 'none' as const,
  },
} as const;
