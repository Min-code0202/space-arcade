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
    { label: "남은 시간", value: formatSeconds(timeRemainingMs) },
    { label: "점수", value: score },
    { label: "콤보", value: combo },
  ] as const;

  return (
    <div className="grid min-w-[280px] grid-cols-3 gap-2 max-[1100px]:w-full max-[640px]:grid-cols-1">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-[18px] border border-white/45 bg-[linear-gradient(180deg,rgba(255,250,242,0.92),rgba(234,223,208,0.84))] px-3 py-[10px] text-right shadow-[0_8px_16px_rgba(63,41,24,0.08),inset_0_1px_0_rgba(255,255,255,0.75)]"
        >
          <div className="text-[0.68rem] uppercase tracking-[0.14em] text-[#7a614d]">
            {item.label}
          </div>
          <strong
            className="mt-1 block text-[1rem] leading-none text-[#fffaf0] md:text-[1.18rem]"
            style={{
              textShadow:
                "-2px 0 0 rgba(92,62,41,0.72), 0 2px 0 rgba(92,62,41,0.72), 0 5px 10px rgba(72,35,9,0.14)",
            }}
          >
            {item.value}
          </strong>
        </div>
      ))}
    </div>
  );
}
