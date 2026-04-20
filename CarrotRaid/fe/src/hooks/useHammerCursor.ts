import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import type { Point } from "../types/game";

const DEFAULT_POSITION: Point = { x: 0, y: 0 };
const SWING_RESET_MS = 180;
type SwingVariant = "a" | "b" | null;

export function useHammerCursor(containerRef: RefObject<HTMLElement | null>) {
  const [position, setPosition] = useState<Point>(DEFAULT_POSITION);
  const [isVisible, setIsVisible] = useState(false);
  const [swingVariant, setSwingVariant] = useState<SwingVariant>(null);
  const [impactCount, setImpactCount] = useState(0);
  const swingResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    function isInsideContainer(clientX: number, clientY: number) {
      const container = containerRef.current;
      if (!container) {
        return false;
      }

      const rect = container.getBoundingClientRect();
      return (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      );
    }

    function handleMouseMove(event: MouseEvent) {
      const isInside = isInsideContainer(event.clientX, event.clientY);

      setIsVisible(isInside);

      if (isInside) {
        setPosition({
          x: event.clientX,
          y: event.clientY,
        });
      }
    }

    function handleMouseDown(event: MouseEvent) {
      if (!isInsideContainer(event.clientX, event.clientY)) {
        return;
      }

      setPosition({
        x: event.clientX,
        y: event.clientY,
      });
      setSwingVariant((current) => (current === "a" ? "b" : "a"));
      setImpactCount((current) => current + 1);

      if (swingResetTimerRef.current !== null) {
        window.clearTimeout(swingResetTimerRef.current);
      }

      swingResetTimerRef.current = window.setTimeout(() => {
        setSwingVariant(null);
        swingResetTimerRef.current = null;
      }, SWING_RESET_MS);
    }

    function handleBlur() {
      setIsVisible(false);
    }

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("blur", handleBlur);

      if (swingResetTimerRef.current !== null) {
        window.clearTimeout(swingResetTimerRef.current);
      }
    };
  }, [containerRef]);

  return {
    position,
    isVisible,
    swingVariant,
    impactCount,
  };
}
