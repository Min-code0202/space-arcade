import { GAME_ASSETS } from "../config/gameAssets";
import type { Point } from "../types/game";

function getSwingTransform(swingVariant: "a" | "b" | null) {
  if (swingVariant === "a") {
    return "translate(-79%, 2%) rotate(-42deg) scale(0.9)";
  }

  if (swingVariant === "b") {
    return "translate(-81%, 3%) rotate(-38deg) scale(0.89)";
  }

  return "translate(-58%, -34%) rotate(-18deg) scale(1)";
}

function getSwingShadow(swingVariant: "a" | "b" | null) {
  if (swingVariant) {
    return "drop-shadow(0 6px 12px rgba(0, 0, 0, 0.18))";
  }

  return "drop-shadow(0 14px 20px rgba(0, 0, 0, 0.28))";
}

export function HammerCursor({
  position,
  isVisible,
  swingVariant,
  impactCount,
}: {
  position: Point;
  isVisible: boolean;
  swingVariant: "a" | "b" | null;
  impactCount: number;
}) {
  if (!isVisible) {
    return null;
  }

  return (
    <div
      className="pointer-events-none fixed z-[999] w-[122px] transition-[transform,filter] duration-[50ms] ease-out will-change-transform"
      aria-hidden="true"
      style={{
        left: position.x,
        top: position.y,
        transform: getSwingTransform(swingVariant),
        filter: getSwingShadow(swingVariant),
      }}
    >
      <img
        src={GAME_ASSETS.hammer}
        alt=""
        className="block w-full select-none"
        draggable={false}
      />
      <span
        key={impactCount}
        className="absolute left-[56px] top-[30px] block h-[54px] w-[54px] rounded-full opacity-0 animate-[ping_180ms_ease-out_1]"
        style={{
          background:
            "radial-gradient(circle, rgba(255,252,231,0.96) 0 18%, rgba(255,195,90,0.82) 19% 38%, rgba(255,167,54,0.24) 39% 66%, rgba(255,167,54,0) 67% 100%)",
        }}
      />
    </div>
  );
}
