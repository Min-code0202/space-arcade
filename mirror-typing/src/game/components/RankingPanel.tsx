import type { RankingEntry } from "../hooks/useRanking";

type RankingPanelProps = {
  top3: RankingEntry[];
  myRank: number;
  myScore: number;
};

export function RankingPanel({ top3, myRank, myScore }: RankingPanelProps) {
  return (
    <aside className="ranking-panel" aria-label="실시간 랭킹">
      <header className="ranking-panel-head">
        <span className="ranking-panel-icon" aria-hidden>
          ✦
        </span>
        <span className="ranking-panel-title">랭킹</span>
        <span className="ranking-panel-subtitle">TOP 3</span>
      </header>

      <ol className="ranking-panel-list">
        {top3.map((entry, idx) => (
          <li
            key={`${entry.name}-${idx}`}
            className={`ranking-panel-item ${entry.isMe ? "is-me" : ""} is-top${idx + 1}`}
          >
            <span className="ranking-panel-rank">{idx + 1}</span>
            <span className="ranking-panel-name">{entry.name}</span>
            <span className="ranking-panel-score">{entry.score.toLocaleString()}</span>
          </li>
        ))}
      </ol>

      <div className="ranking-panel-divider" />

      <div className="ranking-panel-me">
        <span className="ranking-panel-me-label">내 순위</span>
        <div className="ranking-panel-me-row">
          <span className="ranking-panel-rank">{myRank}</span>
          <span className="ranking-panel-name">나</span>
          <span className="ranking-panel-score">{myScore.toLocaleString()}</span>
        </div>
      </div>
    </aside>
  );
}
