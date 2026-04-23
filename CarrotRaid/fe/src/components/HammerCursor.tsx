import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import { GAME_ASSETS } from "../config/gameAssets";
import type { Point } from "../types/game";

const DEFAULT_POSITION: Point = { x: 0, y: 0 };
const HAMMER_HEAD_ORIGIN = "58% 34%";
const HAMMER_BASE_TRANSFORM = "translate(-58%, -34%) rotate(-18deg) scale(1)";
const BASE_SHADOW = "drop-shadow(0 7px 10px rgba(0, 0, 0, 0.18))";
const MISS_ANIMATION = "hammerMissSwing 340ms cubic-bezier(0.22, 0.85, 0.3, 1) 1";
const HIT_ANIMATION = "hammerHitImpact 540ms cubic-bezier(0.16, 1, 0.28, 1) 1";
const PING_ANIMATION = "hammerHitFlash 340ms ease-out 1 forwards";
const MISS_DELAY_MS = 60;

export const HAMMER_HIT_EVENT = "hammer:hit";
export const HAMMER_MISS_EVENT = "hammer:miss";

export interface HammerMissEventDetail {
  x: number;
  y: number;
}

export function HammerCursor({
  containerRef,
}: {
  containerRef: RefObject<HTMLElement | null>;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pingRef = useRef<HTMLSpanElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const latestPositionRef = useRef<Point>(DEFAULT_POSITION);
  const isInsideRef = useRef(false);
  const boundsRef = useRef<DOMRect | null>(null);
  const missTimerRef = useRef<number | null>(null);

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
      currentRoot.style.opacity = isInsideRef.current ? "1" : "0";
      currentRoot.style.visibility = isInsideRef.current ? "visible" : "hidden";
    }

    function scheduleApply() {
      if (frameRef.current !== null) {
        return;
      }

      frameRef.current = window.requestAnimationFrame(applyCursor);
    }

    function playSwing(animation: string) {
      const currentRoot = rootRef.current;
      if (!currentRoot) {
        return;
      }
      currentRoot.style.animation = "none";
      void currentRoot.offsetWidth;
      currentRoot.style.animation = animation;
    }

    function restartPing() {
      const ping = pingRef.current;
      if (!ping) {
        return;
      }

      ping.style.animation = "none";
      void ping.offsetWidth;
      ping.style.animation = PING_ANIMATION;
    }

    function handleMouseMove(event: MouseEvent) {
      latestPositionRef.current = {
        x: event.clientX,
        y: event.clientY,
      };
      isInsideRef.current = isInsideContainer(event.clientX, event.clientY);
      scheduleApply();
    }

    function cancelPendingMiss() {
      if (missTimerRef.current !== null) {
        window.clearTimeout(missTimerRef.current);
        missTimerRef.current = null;
      }
    }

    function handleMouseDown(event: MouseEvent) {
      updateBounds();
      if (!isInsideContainer(event.clientX, event.clientY)) {
        return;
      }

      const clickX = event.clientX;
      const clickY = event.clientY;
      latestPositionRef.current = { x: clickX, y: clickY };
      isInsideRef.current = true;
      scheduleApply();

      cancelPendingMiss();
      missTimerRef.current = window.setTimeout(() => {
        missTimerRef.current = null;
        playSwing(MISS_ANIMATION);
        window.dispatchEvent(
          new CustomEvent<HammerMissEventDetail>(HAMMER_MISS_EVENT, {
            detail: { x: clickX, y: clickY },
          }),
        );
      }, MISS_DELAY_MS);
    }

    function handleHammerHit() {
      cancelPendingMiss();
      playSwing(HIT_ANIMATION);
      restartPing();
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
    window.addEventListener(HAMMER_HIT_EVENT, handleHammerHit);
    window.addEventListener("resize", updateBounds);
    window.addEventListener("scroll", updateBounds, true);
    window.addEventListener("blur", handleBlur);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener(HAMMER_HIT_EVENT, handleHammerHit);
      window.removeEventListener("resize", updateBounds);
      window.removeEventListener("scroll", updateBounds, true);
      window.removeEventListener("blur", handleBlur);

      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }

      if (missTimerRef.current !== null) {
        window.clearTimeout(missTimerRef.current);
        missTimerRef.current = null;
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
        transform: HAMMER_BASE_TRANSFORM,
        transformOrigin: HAMMER_HEAD_ORIGIN,
        filter: BASE_SHADOW,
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
        className="pointer-events-none absolute left-[56px] top-[30px] block h-[54px] w-[54px] rounded-full"
        style={{
          opacity: 0,
          background:
            "radial-gradient(circle, rgba(255,252,231,0.96) 0 18%, rgba(255,195,90,0.82) 19% 38%, rgba(255,167,54,0.24) 39% 66%, rgba(255,167,54,0) 67% 100%)",
        }}
      />
    </div>
  );
}
