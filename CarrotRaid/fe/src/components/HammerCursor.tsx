import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import { GAME_ASSETS } from "../config/gameAssets";
import type { Point } from "../types/game";

const DEFAULT_POSITION: Point = { x: 0, y: 0 };
const SWING_RESET_MS = 120;
const SWING_ATTACK_TRANSITION =
  "transform 58ms cubic-bezier(0.2, 0.9, 0.28, 1), filter 58ms ease-out";
const SWING_RETURN_TRANSITION =
  "transform 124ms cubic-bezier(0.16, 0.84, 0.32, 1), filter 124ms ease-out";
const HAMMER_HEAD_ORIGIN = "58% 34%";
const HAMMER_BASE_TRANSLATE = "translate(-58%, -34%)";

function getSwingTransform(swingVariant: "a" | "b" | null) {
  if (swingVariant === "a") {
    return `${HAMMER_BASE_TRANSLATE} rotate(-48deg) scale(0.94)`;
  }

  if (swingVariant === "b") {
    return `${HAMMER_BASE_TRANSLATE} rotate(-44deg) scale(0.93)`;
  }

  return `${HAMMER_BASE_TRANSLATE} rotate(-18deg) scale(1)`;
}

function getSwingShadow(swingVariant: "a" | "b" | null) {
  if (swingVariant) {
    return "drop-shadow(0 3px 6px rgba(0, 0, 0, 0.12))";
  }

  return "drop-shadow(0 7px 10px rgba(0, 0, 0, 0.18))";
}

export function HammerCursor({
  containerRef,
}: {
  containerRef: RefObject<HTMLElement | null>;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pingRef = useRef<HTMLSpanElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const swingResetTimerRef = useRef<number | null>(null);
  const latestPositionRef = useRef<Point>(DEFAULT_POSITION);
  const swingVariantRef = useRef<"a" | "b" | null>(null);
  const isInsideRef = useRef(false);
  const boundsRef = useRef<DOMRect | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    const container = containerRef.current;

    if (!root || !container) {
      return;
    }

    function updateBounds() {
      const currentContainer = containerRef.current;
      boundsRef.current = currentContainer
        ? currentContainer.getBoundingClientRect()
        : null;
    }

    function isInsideContainer(clientX: number, clientY: number) {
      const bounds = boundsRef.current;
      if (!bounds) {
        return false;
      }

      return (
        clientX >= bounds.left &&
        clientX <= bounds.right &&
        clientY >= bounds.top &&
        clientY <= bounds.bottom
      );
    }

    function applyCursor() {
      frameRef.current = null;

      const currentRoot = rootRef.current;
      if (!currentRoot) {
        return;
      }

      currentRoot.style.left = `${latestPositionRef.current.x}px`;
      currentRoot.style.top = `${latestPositionRef.current.y}px`;
      currentRoot.style.transition =
        swingVariantRef.current !== null
          ? SWING_ATTACK_TRANSITION
          : SWING_RETURN_TRANSITION;
      currentRoot.style.transform = getSwingTransform(swingVariantRef.current);
      currentRoot.style.filter = getSwingShadow(swingVariantRef.current);
      currentRoot.style.opacity = isInsideRef.current ? "1" : "0";
      currentRoot.style.visibility = isInsideRef.current ? "visible" : "hidden";
    }

    function scheduleApply() {
      if (frameRef.current !== null) {
        return;
      }

      frameRef.current = window.requestAnimationFrame(applyCursor);
    }

    function restartPing() {
      const ping = pingRef.current;
      if (!ping) {
        return;
      }

      ping.style.animation = "none";
      void ping.offsetWidth;
      ping.style.animation = "ping 180ms ease-out 1";
    }

    function handleMouseMove(event: MouseEvent) {
      latestPositionRef.current = {
        x: event.clientX,
        y: event.clientY,
      };
      isInsideRef.current = isInsideContainer(event.clientX, event.clientY);
      scheduleApply();
    }

    function handleMouseDown(event: MouseEvent) {
      if (!isInsideContainer(event.clientX, event.clientY)) {
        return;
      }

      latestPositionRef.current = {
        x: event.clientX,
        y: event.clientY,
      };
      isInsideRef.current = true;
      swingVariantRef.current = swingVariantRef.current === "a" ? "b" : "a";
      restartPing();
      scheduleApply();

      if (swingResetTimerRef.current !== null) {
        window.clearTimeout(swingResetTimerRef.current);
      }

      swingResetTimerRef.current = window.setTimeout(() => {
        swingVariantRef.current = null;
        swingResetTimerRef.current = null;
        scheduleApply();
      }, SWING_RESET_MS);
    }

    function handleBlur() {
      isInsideRef.current = false;
      scheduleApply();
    }

    updateBounds();
    applyCursor();

    const resizeObserver = new ResizeObserver(updateBounds);
    resizeObserver.observe(container);

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("resize", updateBounds);
    window.addEventListener("scroll", updateBounds, true);
    window.addEventListener("blur", handleBlur);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("resize", updateBounds);
      window.removeEventListener("scroll", updateBounds, true);
      window.removeEventListener("blur", handleBlur);

      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }

      if (swingResetTimerRef.current !== null) {
        window.clearTimeout(swingResetTimerRef.current);
      }
    };
  }, [containerRef]);

  return (
    <div
      className="pointer-events-none fixed z-[999] w-[122px] will-change-transform"
      aria-hidden="true"
      ref={rootRef}
      style={{
        left: 0,
        top: 0,
        opacity: 0,
        visibility: "hidden",
        transition: SWING_RETURN_TRANSITION,
        transform: getSwingTransform(null),
        transformOrigin: HAMMER_HEAD_ORIGIN,
        filter: getSwingShadow(null),
      }}
    >
      <img
        src={GAME_ASSETS.hammer}
        alt=""
        className="block w-full select-none"
        draggable={false}
      />
      <span
        ref={pingRef}
        className="absolute left-[56px] top-[30px] block h-[54px] w-[54px] rounded-full opacity-0"
        style={{
          background:
            "radial-gradient(circle, rgba(255,252,231,0.96) 0 18%, rgba(255,195,90,0.82) 19% 38%, rgba(255,167,54,0.24) 39% 66%, rgba(255,167,54,0) 67% 100%)",
        }}
      />
    </div>
  );
}
