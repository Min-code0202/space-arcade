type PhaseState = "idle" | "tutorial" | "playing" | "between" | "ended";

type GameHudProps = {
  roundDisplay: number;
  poppedDisplay: number;
  targetDisplay: number;
  clearRatio: number;
  timeUrgent: boolean;
  timeCritical: boolean;
  timeDisplay: number;
  timeRatio: number;
  scoreDisplay: number;
  scorePulse: boolean;
  phase: PhaseState;
  hint: string;
  onTopStartClick: () => void;
};

export function GameHud({
  roundDisplay,
  poppedDisplay,
  targetDisplay,
  clearRatio,
  timeUrgent,
  timeCritical,
  timeDisplay,
  timeRatio,
  scoreDisplay,
  scorePulse,
  phase,
  hint,
  onTopStartClick
}: GameHudProps) {
  return (
    <section className="rounded-2xl border border-sky-100/20 bg-slate-950/68 p-4 backdrop-blur-sm">
      <div className="grid gap-3 md:grid-cols-[1.15fr_1.1fr_1fr]">
        <div className="rounded-xl border border-cyan-200/20 bg-[#06263f]/75 p-3">
          <div className="text-xs font-bold tracking-wide text-cyan-100/80">라운드 진행</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{roundDisplay}/2 라운드</div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-blue-300 transition-all duration-300" style={{ width: `${clearRatio * 100}%` }} />
          </div>
          <div className="mt-1 text-sm font-semibold text-cyan-100">성공 {poppedDisplay}/{targetDisplay}</div>
        </div>

        <div className={`rounded-xl border p-3 ${timeUrgent ? "border-rose-300/60 bg-rose-900/30" : "border-cyan-200/20 bg-[#06263f]/75"}`}>
          <div className="text-xs font-bold tracking-wide text-cyan-100/80">남은 시간</div>
          <div className={`mt-1 text-4xl font-black ${timeUrgent ? "text-rose-200" : "text-cyan-100"} ${timeCritical ? "hud-time-critical" : ""}`}>{timeDisplay}s</div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all duration-300 ${timeUrgent ? "bg-gradient-to-r from-rose-300 to-amber-300" : "bg-gradient-to-r from-cyan-300 to-emerald-300"}`}
              style={{ width: `${timeRatio * 100}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-cyan-200/20 bg-[#06263f]/75 p-3">
          <div className="text-xs font-bold tracking-wide text-cyan-100/80">점수</div>
          <div className={`mt-1 text-4xl font-black text-amber-300 drop-shadow-[0_0_14px_rgba(255,212,125,0.45)] ${scorePulse ? "hud-score-pop" : ""}`}>{scoreDisplay}</div>
          {phase === "idle" || phase === "tutorial" ? (
            <button
              type="button"
              onClick={onTopStartClick}
              className="mt-2 w-full rounded-lg bg-cyan-300 px-3 py-2 text-sm font-semibold text-cyan-950 hover:brightness-105"
            >
              튜토리얼 시작
            </button>
          ) : (
            <div className="mt-2 text-sm font-semibold text-cyan-100/85">{hint || "숫자 순서를 유지해 콤보를 이어가!"}</div>
          )}
        </div>
      </div>
    </section>
  );
}
