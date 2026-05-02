import type { LeaderboardEntry, LeaderboardSnapshot } from '../App';

interface Props {
  snapshot: LeaderboardSnapshot;
}

/** 사이드바에 노출할 최대 행 수 (1등 행 + 본인 주변 = 합계 5). */
const MAX_ROWS = 5;

/**
 * INPUT 페이즈 동안 다른 플레이어들의 실시간 정답 수를 옆에 노출하는 사이드바.
 *
 * [데이터 흐름]
 *   BE LeaderboardBroadcaster (500ms 틱) → WORD_MEMORY_LEADERBOARD PRIVATE 푸시
 *     → App.tsx setLeaderboard → 이 컴포넌트.
 *
 * [표시 규칙]
 *   - 항상 최대 5행: 1등 행 + neighbors 4행.
 *   - neighbors가 5개 넘으면 4개로 자르되, 본인(isMe)이 뒤쪽이라 잘릴 위치면 마지막
 *     슬롯을 본인 행으로 교체 — 본인 점수는 항상 보이도록 보장.
 *   - 1등이 neighbors에도 포함되어 있으면 leader 행과 중복되므로 neighbors에서 제거.
 *   - 본인 행은 isMe 강조.
 */
export function LeaderboardSidebar({ snapshot }: Props) {
  const leaderUserId = snapshot.leader?.userId;
  // 1등이 neighbors에도 들어있으면 중복 제거 (BE 명세에 따른 클라 처리).
  const others = snapshot.neighbors.filter((n) => n.userId !== leaderUserId);

  const slotsForOthers = MAX_ROWS - (snapshot.leader ? 1 : 0);
  const displayedOthers = pickDisplayedOthers(others, slotsForOthers);

  return (
    <aside className="wm-leaderboard">
      <header className="wm-leaderboard__header">
        <span className="wm-leaderboard__title">실시간 순위</span>
        <span className="wm-leaderboard__total">
          {snapshot.myRank} / {snapshot.totalPlayers}
        </span>
      </header>

      {/* 1등 */}
      {snapshot.leader && (
        <Row entry={snapshot.leader} isLeader />
      )}

      {displayedOthers.length > 0 && (
        <>
          <div className="wm-leaderboard__divider" aria-hidden />
          <ul className="wm-leaderboard__list">
            {displayedOthers.map((entry) => (
              <li key={entry.userId}>
                <Row entry={entry} />
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}

/**
 * neighbors를 5명 제한에 맞게 자른다.
 * - 슬롯이 충분하면 그대로.
 * - 자르면서 본인이 빠질 상황이면 마지막 슬롯에 본인 행을 강제 포함 → "내 점수는 늘 보임".
 */
function pickDisplayedOthers(
  others: LeaderboardEntry[],
  slots: number,
): LeaderboardEntry[] {
  if (slots <= 0) return [];
  if (others.length <= slots) return others;
  const meIdx = others.findIndex((n) => n.isMe);
  if (meIdx === -1 || meIdx < slots) return others.slice(0, slots);
  // 본인이 잘리는 위치라면 앞에서 (slots-1)개 + 본인 행 합치기.
  return [...others.slice(0, slots - 1), others[meIdx]];
}

function Row({
  entry,
  isLeader = false,
}: {
  entry: LeaderboardSnapshot['leader'];
  isLeader?: boolean;
}) {
  const cls = [
    'wm-leaderboard__row',
    isLeader && 'is-leader',
    entry.isMe && 'is-me',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cls}>
      <span className="wm-leaderboard__rank">{entry.rank}</span>
      <span className="wm-leaderboard__name" title={entry.nickname}>
        {entry.nickname}
      </span>
      <span className="wm-leaderboard__score">{entry.score}</span>
    </div>
  );
}
