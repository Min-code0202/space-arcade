import type { OverlayState } from "../types";

type GameOverlayProps = {
  overlay: OverlayState;
  resultSuccess: boolean;
  resultScore: number;
  onMainButtonClick: () => void;
  isTutorialPlaying: boolean;
  tutorialIndex: number;
  tutorialTotal: number;
};

export function GameOverlay({
  overlay,
  resultSuccess,
  resultScore,
  onMainButtonClick,
  isTutorialPlaying,
  tutorialIndex,
  tutorialTotal
}: GameOverlayProps) {
  if (!overlay.visible) return null;

  return (
    <div className={`absolute inset-0 z-10 grid place-items-center p-3 ${overlay.kind === "result" ? "bg-slate-950/55 backdrop-blur-[2px]" : "bg-slate-950/40 backdrop-blur-[1px]"}`}>
      {overlay.kind === "result" ? (
        <div className={`result-card relative w-full max-w-[520px] overflow-hidden rounded-2xl border p-6 text-center ${resultSuccess ? "border-emerald-200/60 bg-[#06273d]/96" : "border-rose-200/50 bg-[#2a1121]/94"}`}>
          {resultSuccess ? (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {Array.from({ length: 10 }).map((_, idx) => (
                <span
                  key={`confetti-${idx}`}
                  className="confetti-dot"
                  style={{ left: `${8 + idx * 8}%`, animationDelay: `${(idx % 5) * 0.11}s` }}
                />
              ))}
            </div>
          ) : null}
          <div className={`relative text-4xl font-black tracking-tight ${resultSuccess ? "text-emerald-200" : "text-rose-200"}`}>{overlay.title}</div>
          <div className="relative mt-4 text-sm font-bold text-cyan-100/85">최종 점수</div>
          <div className={`relative mt-1 text-6xl font-black ${resultSuccess ? "text-amber-300" : "text-rose-200"}`}>{resultScore}</div>
          <p className="relative mt-3 text-sm font-semibold text-sky-100/90">{overlay.text}</p>
          <button type="button" onClick={onMainButtonClick} className="relative mt-6 rounded-lg bg-cyan-300 px-6 py-2 font-bold text-cyan-950 hover:brightness-105">
            {overlay.button}
          </button>
        </div>
      ) : (
        <div className="w-full max-w-[470px] rounded-xl border border-sky-200/25 bg-[#071c2d]/95 p-5 text-center">
          <h1 className="mb-2 text-3xl font-black">{overlay.title}</h1>
          <p className="mb-3 text-sm leading-relaxed text-sky-100/90">{overlay.text}</p>
          {isTutorialPlaying ? (
            <div className="mb-1 text-sm font-semibold text-cyan-200">
              자동 진행 중... ({tutorialIndex + 1}/{tutorialTotal})
            </div>
          ) : null}
          {overlay.button ? (
            <button type="button" onClick={onMainButtonClick} className="rounded-lg bg-cyan-300 px-3 py-2 font-semibold text-cyan-950 hover:brightness-105">
              {overlay.button}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
