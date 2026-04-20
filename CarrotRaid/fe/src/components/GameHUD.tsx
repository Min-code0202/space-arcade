import type { GamePhase } from "../types/game";

function formatSeconds(timeRemainingMs: number): string {
  return `${Math.max(0, Math.ceil(timeRemainingMs / 1000))}s`;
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
  const items = [
    {
      label: "Time Left",
      value: formatSeconds(timeRemainingMs),
      background: "linear-gradient(180deg, #fff1a8 0%, #ffbf59 100%)",
    },
    {
      label: "Score",
      value: score,
      background: "linear-gradient(180deg, #ffd8aa 0%, #ff8d62 100%)",
    },
    {
      label: "Combo",
      value: combo,
      background: "linear-gradient(180deg, #c6ffd3 0%, #57d390 100%)",
    },
    {
      label: "Phase",
      value: phaseLabel,
      background: "linear-gradient(180deg, #d9d2ff 0%, #8c7cff 100%)",
    },
  ] as const;

  return (
    <header className="absolute inset-x-[14px] top-[14px] z-[4] grid grid-cols-2 gap-[10px] lg:grid-cols-4">
      {items.map((item, index) => (
        <div
          key={item.label}
          className="grid gap-[6px] rounded-[24px] border-2 border-[#6d3910]/25 px-[18px] py-4 text-[#5a2f0f] backdrop-blur-[10px]"
          data-phase={index === 3 ? phase : undefined}
          style={{
            background: item.background,
            boxShadow:
              "0 12px 0 rgba(133, 69, 24, 0.18), 0 20px 30px rgba(95, 48, 14, 0.18), inset 0 2px 0 rgba(255,255,255,0.45)",
          }}
        >
          <span
            className="text-[0.78rem] uppercase tracking-[0.06em] text-[#622e0e]/85"
            style={{ textShadow: "0 1px 0 rgba(255,255,255,0.3)" }}
          >
            {item.label}
          </span>
          <strong
            className="text-[1.15rem] tracking-[0.04em] text-[#fff7d6] md:text-[1.8rem]"
            style={{
              textShadow:
                "-2px 0 0 rgba(102,49,15,0.9), 0 2px 0 rgba(102,49,15,0.9), 2px 0 0 rgba(102,49,15,0.9), 0 4px 8px rgba(72,35,9,0.24)",
            }}
          >
            {item.value}
          </strong>
        </div>
      ))}
    </header>
  );
}
