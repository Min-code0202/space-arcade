import type { GamePhase } from "../types/game";

function formatSeconds(timeRemainingMs: number): string {
  return `${Math.max(0, Math.ceil(timeRemainingMs / 1000))}초`;
}

export function GameHUD({
  phase,
  timeRemainingMs,
  score,
  combo,
}: {
  phase: GamePhase;
  timeRemainingMs: number;
  score: number;
  combo: number;
}) {
  const items = [
    {
      label: "남은 시간",
      value: formatSeconds(timeRemainingMs),
      background: "linear-gradient(180deg, #fff4ca 0%, #f0cf8b 100%)",
    },
    {
      label: "점수",
      value: score,
      background: "linear-gradient(180deg, #ffd9c8 0%, #f0b184 100%)",
    },
    {
      label: "콤보",
      value: combo,
      background: "linear-gradient(180deg, #d8efd8 0%, #8fcea4 100%)",
    },
  ] as const;

  return (
    <header className="absolute inset-x-[14px] top-[14px] z-[4] grid grid-cols-2 gap-[10px] lg:grid-cols-4">
      {items.map((item, index) => (
        <div
          key={item.label}
          className="grid gap-[6px] rounded-[22px] border border-white/45 px-[18px] py-3 text-[#4f3828] shadow-[0_10px_20px_rgba(63,41,24,0.12),inset_0_1px_0_rgba(255,255,255,0.65)]"
          data-phase={index === 3 ? phase : undefined}
          style={{ background: item.background }}
        >
          <span className="text-[0.74rem] uppercase tracking-[0.12em] text-[#6d5646]">
            {item.label}
          </span>
          <strong
            className="text-[1.15rem] tracking-[0.02em] text-[#fffaf0] md:text-[1.65rem]"
            style={{
              textShadow:
                "-2px 0 0 rgba(92,62,41,0.72), 0 2px 0 rgba(92,62,41,0.72), 0 6px 12px rgba(72,35,9,0.18)",
            }}
          >
            {item.value}
          </strong>
        </div>
      ))}
    </header>
  );
}
