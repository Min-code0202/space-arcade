import { memo } from "react";

function formatSeconds(timeRemainingMs: number): string {
  return `${Math.max(0, Math.ceil(timeRemainingMs / 1000))}초`;
}

function GameHUDComponent({
  timeRemainingMs,
  score,
}: {
  timeRemainingMs: number;
  score: number;
}) {
  const isTimeCritical = timeRemainingMs > 0 && timeRemainingMs <= 5_000;
  const items = [
    { label: "남은 시간", value: formatSeconds(timeRemainingMs), isTime: true },
    { label: "현재 점수", value: score, isTime: false },
  ] as const;

  return (
    <div className="grid min-w-[220px] grid-cols-2 gap-4 max-[1100px]:w-full max-[640px]:grid-cols-1">
      {items.map((item) => {
        const showCriticalTime = item.isTime && isTimeCritical;

        return (
          <div key={item.label} className="px-1 py-1 text-right">
            <div
              className={`text-[1.8rem] uppercase tracking-[0.18em] ${
                showCriticalTime ? "text-[#ffc4c4]" : "text-[#f9dfb5]/88"
              }`}
              style={{
                textShadow: showCriticalTime
                  ? "0 2px 8px rgba(95, 16, 16, 0.52), 0 0 10px rgba(255, 118, 118, 0.26)"
                  : "0 2px 6px rgba(47, 24, 10, 0.45), 0 0 1px rgba(255,255,255,0.18)",
              }}
            >
              {item.label}
            </div>
            <strong
              className={`mt-1 block leading-none md:text-[2rem] ${
                showCriticalTime
                  ? "animate-[pulse_0.8s_ease-in-out_infinite] text-[2.25rem] text-[#ee6161]"
                  : "text-[2rem] text-[#fff7e7]"
              }`}
              style={{
                textShadow: showCriticalTime
                  ? "-2px 0 0 rgba(109, 26, 26, 0.9), 0 2px 0 rgba(109, 26, 26, 0.9), 0 0 16px rgba(255, 74, 74, 0.34)"
                  : "-2px 0 0 rgba(77, 43, 18, 0.82), 0 2px 0 rgba(77, 43, 18, 0.82), 0 8px 18px rgba(33, 17, 6, 0.36)",
              }}
            >
              {item.value}
            </strong>
          </div>
        );
      })}
    </div>
  );
}

export const GameHUD = memo(GameHUDComponent);
