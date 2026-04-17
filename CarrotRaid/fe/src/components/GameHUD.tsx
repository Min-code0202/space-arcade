import type { GamePhase } from '../types/game';

function formatSeconds(timeRemainingMs: number): string {
  return `${Math.max(0, Math.ceil(timeRemainingMs / 1000))}초`;
}

export function GameHUD({
  phase,
  phaseLabel,
  timeRemainingMs,
  score,
  combo,
}: {
  phase: GamePhase;
  phaseLabel: string;
  timeRemainingMs: number;
  score: number;
  combo: number;
}) {
  return (
    <header className="game-hud">
      <div className="game-hud__item">
        <span className="game-hud__label">남은 시간</span>
        <strong>{formatSeconds(timeRemainingMs)}</strong>
      </div>
      <div className="game-hud__item">
        <span className="game-hud__label">현재 점수</span>
        <strong>{score}</strong>
      </div>
      <div className="game-hud__item">
        <span className="game-hud__label">현재 콤보</span>
        <strong>{combo}</strong>
      </div>
      <div className="game-hud__item">
        <span className="game-hud__label">현재 Phase</span>
        <strong data-phase={phase}>{phaseLabel}</strong>
      </div>
    </header>
  );
}
