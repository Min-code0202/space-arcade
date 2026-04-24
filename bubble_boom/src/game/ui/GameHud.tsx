type GameHudProps = {
  roundDisplay: number;
  poppedDisplay: number;
  targetDisplay: number;
  nextNumberDisplay: number;
  clearRatio: number;
  timeUrgent: boolean;
  timeCritical: boolean;
  timeDisplay: number;
  timeRatio: number;
  scoreDisplay: number;
  scorePulse: boolean;
  hint: string;
};

export function GameHud({
  roundDisplay,
  poppedDisplay,
  targetDisplay,
  nextNumberDisplay,
  clearRatio,
  timeUrgent,
  timeCritical,
  timeDisplay,
  timeRatio,
  scoreDisplay,
  scorePulse,
  hint
}: GameHudProps) {
  return (
    <section className="rounded-2xl border border-sky-100/20 bg-slate-950/68 px-4 py-2 backdrop-blur-sm">
      <div className="grid gap-3 md:grid-cols-[1fr_0.8fr_1fr_1fr]">
        <div className="rounded-xl border border-cyan-200/20 bg-[#06263f]/75 px-3 py-1.5">
          <div className="text-xs font-bold tracking-wide text-cyan-100/80">라운드 진행</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{roundDisplay}/2</div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-blue-300 transition-all duration-300" style={{ width: `${clearRatio * 100}%` }} />
          </div>
          <div className="mt-1 text-sm font-semibold text-cyan-100">클리어 {poppedDisplay}/{targetDisplay}</div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border border-amber-200/30 bg-[#082236]/90 px-3 py-1.5 text-center shadow-[0_0_20px_rgba(255,208,128,0.16)]">
          <div className="text-xs font-black tracking-[0.18em] text-amber-100/80">NEXT</div>
          <div className="mt-1 text-4xl font-black text-amber-200 drop-shadow-[0_0_16px_rgba(255,184,76,0.45)]">{nextNumberDisplay}</div>
        </div>

        <div className={`rounded-xl border px-3 py-1.5 ${timeUrgent ? "border-rose-300/60 bg-rose-900/30" : "border-cyan-200/20 bg-[#06263f]/75"}`}>
          <div className="text-xs font-bold tracking-wide text-cyan-100/80">남은 시간</div>
          <div className={`mt-1 text-4xl font-black ${timeCritical ? "text-red-200" : timeUrgent ? "text-rose-200" : "text-cyan-100"} ${timeCritical ? "hud-time-critical" : ""}`}>
            {timeDisplay}s
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all duration-300 ${timeCritical ? "bg-gradient-to-r from-red-500 to-rose-300 hud-time-critical-bar" : timeUrgent ? "bg-gradient-to-r from-rose-300 to-amber-300" : "bg-gradient-to-r from-cyan-300 to-emerald-300"}`}
              style={{ width: `${timeRatio * 100}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-cyan-200/20 bg-[#06263f]/75 px-3 py-1.5">
          <div className="text-xs font-bold tracking-wide text-cyan-100/80">점수</div>
          <div className={`mt-1 text-4xl font-black text-amber-300 drop-shadow-[0_0_14px_rgba(255,212,125,0.45)] ${scorePulse ? "hud-score-pop" : ""}`}>{scoreDisplay}</div>
          <div className="mt-2 text-sm font-semibold text-cyan-100/85">{hint || "NEXT 숫자를 순서대로 눌러 콤보를 유지하세요."}</div>
        </div>
      </div>
    </section>
  );
}
