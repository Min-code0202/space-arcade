function formatSeconds(timeRemainingMs: number): string {
  return `${Math.max(0, Math.ceil(timeRemainingMs / 1000))}s`;
}

export function GameHUD({
  timeRemainingMs,
  score,
  combo,
}: {
  timeRemainingMs: number;
  score: number;
  combo: number;
}) {
  const items = [
    { label: "Time", value: formatSeconds(timeRemainingMs) },
    { label: "Score", value: score },
    { label: "Combo", value: combo },
  ] as const;

  return (
    <div className="grid min-w-[280px] grid-cols-3 gap-4 max-[1100px]:w-full max-[640px]:grid-cols-1">
      {items.map((item) => (
        <div key={item.label} className="px-1 py-1 text-right">
          <div
            className="text-[0.72rem] uppercase tracking-[0.18em] text-[#f9dfb5]/88"
            style={{
              textShadow:
                "0 2px 6px rgba(47, 24, 10, 0.45), 0 0 1px rgba(255,255,255,0.18)",
            }}
          >
            {item.label}
          </div>
          <strong
            className="mt-1 block text-[1.12rem] leading-none text-[#fff7e7] md:text-[1.34rem]"
            style={{
              textShadow:
                "-2px 0 0 rgba(77, 43, 18, 0.82), 0 2px 0 rgba(77, 43, 18, 0.82), 0 8px 18px rgba(33, 17, 6, 0.36)",
            }}
          >
            {item.value}
          </strong>
        </div>
      ))}
    </div>
  );
}
