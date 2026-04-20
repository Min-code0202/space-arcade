import type { PhaseOverlayContent } from "../types/game";

const overlayBackground =
  "radial-gradient(circle at 20% 18%, rgba(255, 241, 131, 0.5), transparent 24%), radial-gradient(circle at 82% 22%, rgba(255, 136, 92, 0.45), transparent 26%), radial-gradient(circle at 50% 82%, rgba(94, 216, 162, 0.3), transparent 30%), linear-gradient(180deg, rgba(123, 72, 18, 0.12), rgba(68, 39, 13, 0.26))";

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
      className="absolute inset-0 z-[5] grid place-items-center p-4"
      aria-live="polite"
      style={{ backgroundImage: overlayBackground }}
    >
      <div
        className="w-full max-w-[520px] overflow-visible rounded-[34px] border border-white/50 px-8 py-[34px] text-center text-[#6b340d]"
        style={{
          background:
            "radial-gradient(circle at top, rgba(255,255,255,0.5), transparent 40%), linear-gradient(180deg, rgba(252,243,229,0.96), rgba(236,219,194,0.96))",
          boxShadow:
            "0 18px 40px rgba(115,57,19,0.18), inset 0 2px 0 rgba(255,255,255,0.56)",
        }}
      >
        <h2
          className="m-0 overflow-visible pt-[0.12em] text-[clamp(2rem,4vw,3rem)] leading-[1.15] tracking-[0.05em] text-[#fff9dc]"
          style={{
            textShadow:
              "-3px 0 0 rgba(123,57,13,0.95), 0 3px 0 rgba(123,57,13,0.95), 3px 0 0 rgba(123,57,13,0.95), 0 6px 12px rgba(102,47,10,0.22)",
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
                "-2px 0 0 rgba(135,47,36,0.95), 0 2px 0 rgba(135,47,36,0.95), 2px 0 0 rgba(135,47,36,0.95)",
            }}
          >
            {overlay.countdown}
          </span>
        ) : null}
      </div>
    </div>
  );
}
