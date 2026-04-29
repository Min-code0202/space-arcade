import { memo } from "react";

import { GAME_ASSETS } from "../config/gameAssets";
import type { PhaseOverlayContent } from "../types/game";

const overlayTitleOutline = "rgba(123,57,13,0.95)";
const overlayPanelBackground =
  "linear-gradient(180deg, rgba(255,248,235,0.86), rgba(244,232,208,0.8)), radial-gradient(circle at top, rgba(255,255,255,0.36), transparent 56%)";

const OVERLAY_COUNTDOWN_TONES = [
  {
    textClass: "text-[#ffe7a8]",
    outline: "rgba(167, 98, 20, 0.95)",
    shadow: "rgba(94, 53, 10, 0.24)",
  },
  {
    textClass: "text-[#ffd4e7]",
    outline: "rgba(153, 56, 100, 0.95)",
    shadow: "rgba(88, 24, 51, 0.22)",
  },
  {
    textClass: "text-[#d4fff0]",
    outline: "rgba(27, 108, 78, 0.95)",
    shadow: "rgba(15, 62, 43, 0.22)",
  },
] as const;

const OVERLAY_DEMO_CARROTS = [
  {
    id: "carrot-1",
    left: "50px",
    top: "56px",
    dx: -44,
    dy: -34,
    rotate: -32,
    delay: "0ms",
    size: 58,
    variant: "burst",
  },
  {
    id: "carrot-2",
    left: "79px",
    top: "42px",
    dx: -10,
    dy: -56,
    rotate: 12,
    delay: "30ms",
    size: 56,
    variant: "burst",
  },
  {
    id: "carrot-3",
    left: "104px",
    top: "49px",
    dx: 34,
    dy: -42,
    rotate: 26,
    delay: "10ms",
    size: 58,
    variant: "burst",
  },
] as const;

const OVERLAY_DEMO_PILE_CARROTS = [
  {
    id: "pile-1",
    left: "34px",
    top: "98px",
    rotate: -28,
    size: 48,
  },
  {
    id: "pile-2",
    left: "122px",
    top: "101px",
    rotate: 26,
    size: 44,
  },
  {
    id: "pile-3",
    left: "74px",
    top: "108px",
    rotate: 8,
    size: 40,
  },
] as const;

function buildOverlayTitleTextShadow(outline: string, shadow: string) {
  return `-2px -2px 0 ${outline}, 0 -2px 0 ${outline}, 2px -2px 0 ${outline}, -2px 0 0 ${outline}, 2px 0 0 ${outline}, -2px 2px 0 ${outline}, 0 2px 0 ${outline}, 2px 2px 0 ${outline}, 0 7px 12px ${shadow}`;
}

function resolveCountdownTone(value: string) {
  const numericValue = Number.parseInt(value, 10);

  if (Number.isNaN(numericValue)) {
    return null;
  }

  return OVERLAY_COUNTDOWN_TONES[
    (numericValue * 7 + 1) % OVERLAY_COUNTDOWN_TONES.length
  ];
}

function PhaseOverlayComponent({
  overlay,
  anchorX,
}: {
  overlay: PhaseOverlayContent | null;
  anchorX?: number | null;
}) {
  if (!overlay) {
    return null;
  }

  const hasLabel = (overlay.label?.trim().length ?? 0) > 0;
  const hasTitle = overlay.title.trim().length > 0;
  const hasMessage = overlay.message.trim().length > 0;
  const showMessageBeforeTitle = overlay.demoClick || hasLabel;
  const countdownTone = resolveCountdownTone(overlay.title);
  const baseTitleTextShadow = buildOverlayTitleTextShadow(
    overlayTitleOutline,
    "rgba(102,47,10,0.22)",
  );
  const countdownTitleTextShadow = countdownTone
    ? buildOverlayTitleTextShadow(countdownTone.outline, countdownTone.shadow)
    : baseTitleTextShadow;

  return (
    <div className="pointer-events-none absolute inset-0 z-60" aria-live="polite">
      <div
        className="absolute left-1/2 top-1/2 w-[min(calc(100cqw-2rem),540px)] -translate-x-1/2 -translate-y-1/2 px-4"
        style={{
          left: anchorX ? `${anchorX}px` : undefined,
        }}
      >
        <div
          className={[
            "w-full overflow-hidden rounded-4xl border border-[#fff2d4]/45 px-8 text-center shadow-[0_24px_54px_rgba(52,29,9,0.24)]",
            // 시작 오버레이(demoClick + 데모 영역)만 위아래 padding 축소. 그 외 일반 오버레이는 원래 값 유지.
            overlay.demoClick ? "py-6" : "py-8.5",
          ].join(" ")}
          style={{ background: overlayPanelBackground }}
        >
          {hasLabel ? (
            <h3
              className="m-0 block text-[clamp(2rem,4cqw,3rem)] leading-[1.08] tracking-wider text-[#fff9dc]"
              style={{
                textShadow: baseTitleTextShadow,
              }}
            >
              {overlay.label}
            </h3>
          ) : null}
          {overlay.demoClick ? (
            <div
              className={[
                "mx-auto flex w-full max-w-67 items-end justify-center",
                hasLabel ? "mt-2" : "mt-0",
              ].join(" ")}
            >
              <div className="relative h-34 w-46.5">
                {OVERLAY_DEMO_PILE_CARROTS.map((carrot) => (
                  <img
                    key={carrot.id}
                    src={GAME_ASSETS.carrot}
                    alt=""
                    className="pointer-events-none absolute z-1 block select-none opacity-95"
                    draggable={false}
                    style={{
                      left: carrot.left,
                      top: carrot.top,
                      width: carrot.size,
                      transform: `rotate(${carrot.rotate}deg)`,
                    }}
                  />
                ))}

                <div className="absolute left-1/2 bottom-0 h-31 w-30 -translate-x-1/2">
                  <img
                    src={GAME_ASSETS.hole}
                    alt=""
                    className="absolute inset-x-0 bottom-0 z-1 block w-full select-none"
                    draggable={false}
                  />

                  <div
                    className="pointer-events-none absolute left-1/2 bottom-2.75 z-2 h-23.5 w-23 -translate-x-1/2 overflow-hidden"
                    style={{ clipPath: "inset(0 0 26px 0)" }}
                  >
                    <img
                      src={GAME_ASSETS.characters.rabbit.normal}
                      alt=""
                      className="block w-full select-none animate-[overlayDemoTarget_1.1s_ease-in-out_infinite]"
                      draggable={false}
                    />
                  </div>

                  <img
                    src={GAME_ASSETS.holeFront}
                    alt=""
                    className="absolute inset-x-0 bottom-0 z-3 block w-full select-none"
                    draggable={false}
                  />
                </div>

                <img
                  src={GAME_ASSETS.hammer}
                  alt=""
                  className="pointer-events-none absolute left-30.5 top-4.5 z-3 block w-24.5 origin-[18%_86%] select-none animate-[overlayDemoHammer_1.1s_ease-in-out_infinite]"
                  draggable={false}
                />

                {OVERLAY_DEMO_CARROTS.map((carrot) => (
                  <img
                    key={carrot.id}
                    src={GAME_ASSETS.carrot}
                    alt=""
                    className="pointer-events-none absolute z-2 block select-none animate-[overlayDemoCarrot_1.1s_ease-out_infinite]"
                    draggable={false}
                    style={{
                      left: carrot.left,
                      top: carrot.top,
                      width: carrot.size,
                      transformOrigin: "50% 70%",
                      animationDelay: carrot.delay,
                      ["--overlay-demo-carrot-dx" as string]: `${carrot.dx}px`,
                      ["--overlay-demo-carrot-dy" as string]: `${carrot.dy}px`,
                      ["--overlay-demo-carrot-rotate" as string]: `${carrot.rotate}deg`,
                    }}
                  />
                ))}

                <span
                  className="pointer-events-none absolute left-1/2 top-12.5 z-1 block h-12.5 w-12.5 -translate-x-1/2 rounded-full animate-[overlayDemoPing_1.1s_ease-out_infinite]"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(255,252,231,0.96) 0 20%, rgba(255,195,90,0.78) 21% 42%, rgba(255,134,68,0.22) 43% 70%, rgba(255,134,68,0) 71% 100%)",
                  }}
                />
              </div>
            </div>
          ) : null}
          {hasTitle && !showMessageBeforeTitle ? (
            <h2
              className={[
                "m-0 block text-[clamp(2rem,4cqw,3rem)] leading-[1.22] tracking-wider",
                countdownTone?.textClass ?? "text-[#fff9dc]",
                hasLabel ? "mt-2.5" : "",
              ].join(" ")}
              style={{
                textShadow: countdownTitleTextShadow,
              }}
            >
              {overlay.title}
            </h2>
          ) : null}
          {hasMessage ? (
            <p
              className={[
                "mb-0 text-[#6b340d]/85",
                overlay.demoClick || hasLabel || hasTitle ? "mt-3.5" : "mt-0",
              ].join(" ")}
              style={{
                textShadow: "0 1px 0 rgba(255,255,255,0.28)",
              }}
            >
              {overlay.message}
            </p>
          ) : null}
          {hasTitle && showMessageBeforeTitle ? (
            <h2
              className={[
                "m-0 block text-[clamp(2rem,4cqw,3rem)] leading-[1.22] tracking-wider",
                countdownTone?.textClass ?? "text-[#fff9dc]",
                showMessageBeforeTitle ? "mt-4.5" : hasLabel ? "mt-2.5" : "",
              ].join(" ")}
              style={{
                textShadow: countdownTitleTextShadow,
              }}
            >
              {overlay.title}
            </h2>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export const PhaseOverlay = memo(PhaseOverlayComponent);
