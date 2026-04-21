import type { PhaseOverlayContent } from "../types/game";

const overlayBackground =
  "radial-gradient(circle at 50% 18%, rgba(255, 244, 220, 0.18), transparent 28%), linear-gradient(180deg, rgba(54, 31, 12, 0.18), rgba(31, 17, 7, 0.34))";
const overlayTitleOutline = "rgba(123,57,13,0.95)";
const overlayCountdownOutline = "rgba(135,47,36,0.95)";

export function PhaseOverlay({
  overlay,
}: {
  overlay: PhaseOverlayContent | null;
}) {
  if (!overlay) {
    return null;
  }

  return (
    <div
      className="absolute inset-0 z-[5] grid overflow-hidden rounded-[inherit] place-items-center p-4"
      aria-live="polite"
      style={{ backgroundImage: overlayBackground }}
    >
      <div
        className="w-full max-w-[520px] overflow-visible rounded-[34px] border border-white/35 px-8 py-[34px] text-center text-[#6b340d]"
        style={{
          background:
            "linear-gradient(180deg, rgba(255,249,240,0.92), rgba(236,224,204,0.9))",
          boxShadow:
            "0 18px 40px rgba(41, 23, 8, 0.18), inset 0 1px 0 rgba(255,255,255,0.4)",
        }}
      >
        <h2
          className="m-0 inline-block text-[clamp(2rem,4vw,3rem)] leading-[1.22] tracking-[0.05em] text-[#fff9dc]"
          style={{
            textShadow:
              `-2px -2px 0 ${overlayTitleOutline}, 0 -2px 0 ${overlayTitleOutline}, 2px -2px 0 ${overlayTitleOutline}, -2px 0 0 ${overlayTitleOutline}, 2px 0 0 ${overlayTitleOutline}, -2px 2px 0 ${overlayTitleOutline}, 0 2px 0 ${overlayTitleOutline}, 2px 2px 0 ${overlayTitleOutline}, 0 7px 12px rgba(102,47,10,0.22)`,
          }}
        >
          {overlay.title}
        </h2>
        <p
          className="mt-[14px] mb-0 text-[#6b340d]/85"
          style={{ textShadow: "0 1px 0 rgba(255,255,255,0.3)" }}
        >
          {overlay.message}
        </p>
        {overlay.countdown ? (
          <span
            className="mt-5 inline-grid h-[76px] min-w-[76px] place-items-center rounded-full border-[3px] border-white/50 px-4 text-[1.8rem] font-extrabold text-[#fff8e6]"
            style={{
              background: "linear-gradient(180deg, #ff8b6b 0%, #ff5f5f 100%)",
              boxShadow:
                "0 10px 0 rgba(157,63,44,0.22), 0 16px 24px rgba(142,64,25,0.2)",
              textShadow:
                `-1px -1px 0 ${overlayCountdownOutline}, 0 -1px 0 ${overlayCountdownOutline}, 1px -1px 0 ${overlayCountdownOutline}, -1px 0 0 ${overlayCountdownOutline}, 1px 0 0 ${overlayCountdownOutline}, -1px 1px 0 ${overlayCountdownOutline}, 0 1px 0 ${overlayCountdownOutline}, 1px 1px 0 ${overlayCountdownOutline}, 0 6px 10px rgba(113,34,28,0.24)`,
            }}
          >
            {overlay.countdown}
          </span>
        ) : null}
      </div>
    </div>
  );
}
