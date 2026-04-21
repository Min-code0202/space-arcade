import type { Point } from "../types/game";

const HAMMER_HITBOX_EXTRA_WIDTH_RATIO = 0.34;
const HAMMER_HITBOX_EXTRA_HEIGHT_RATIO = 0.32;

export function getForgivingHitArea(
  entitySize: number,
  buttonWidth: number,
  buttonHeight: number,
  buttonBottom: number,
) {
  const extraWidth = Math.round(entitySize * HAMMER_HITBOX_EXTRA_WIDTH_RATIO);
  const extraHeight = Math.round(entitySize * HAMMER_HITBOX_EXTRA_HEIGHT_RATIO);

  return {
    width: buttonWidth + extraWidth,
    height: buttonHeight + extraHeight,
    bottom: Math.max(0, buttonBottom - Math.round(extraHeight / 2)),
  };
}

export function getImpactPointFromContainer(
  container: HTMLElement,
  buttonHeight: number,
  buttonBottom: number,
): Point {
  const rect = container.getBoundingClientRect();

  return {
    x: rect.left + rect.width / 2,
    y: rect.bottom - buttonBottom - buttonHeight + 10,
  };
}
