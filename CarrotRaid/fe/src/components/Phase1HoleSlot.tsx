import { memo } from "react";

import { GAME_ASSETS } from "../config/gameAssets";
import { ENTITY_ANIMATION_MS } from "../config/gameConfig";
import {
  getPhase1ButtonBottom,
  getPhase1ButtonHeight,
  getPhase1ButtonWidth,
  getPhase1ClipInsetBottom,
  getPhase1HoleSize,
  getPhase1SlotMinHeight,
  getPhase1SpriteOffset,
} from "../utils/phase1Layout";
import {
  getForgivingHitArea,
  getImpactPointFromContainer,
} from "../utils/hammerHitArea";
import type { CharacterType, Phase1SlotEntity, Point } from "../types/game";
import { CharacterSprite } from "./CharacterSprite";

const BUTTON_STATE_CLASSES = {
  spawning: "translate-y-4 scale-[0.82] opacity-0",
  visible: "translate-y-0 scale-100 opacity-100",
  hit: "translate-y-0 scale-[1.04] opacity-100",
  despawning: "translate-y-0 scale-[1.01] opacity-0",
} as const;

const BUTTON_STATE_DURATIONS = {
  spawning: "140ms",
  visible: "140ms",
  hit: `${ENTITY_ANIMATION_MS.hit}ms`,
  despawning: "90ms",
} as const;

function getButtonTransitionStyle(state: Phase1SlotEntity["state"]) {
  if (state === "hit") {
    return {
      transition: "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
    };
  }

  return { transitionDuration: BUTTON_STATE_DURATIONS[state] };
}

function getClipTransitionStyle(state: Phase1SlotEntity["state"]) {
  if (state === "hit") {
    const lingerMs = 180;
    const fadeMs = Math.max(160, ENTITY_ANIMATION_MS.hit - lingerMs);

    return {
      transition: `clip-path ${fadeMs}ms ease-out ${lingerMs}ms`,
    };
  }

  return { transitionDuration: BUTTON_STATE_DURATIONS[state] };
}

function Phase1HoleSlotComponent({
  entity,
  onHit,
  entitySize,
}: {
  entity: Phase1SlotEntity | null;
  onHit: (entityId: string, point: Point, type: CharacterType) => void;
  entitySize: number;
}) {
  const holeSize = getPhase1HoleSize(entitySize);
  const buttonWidth = getPhase1ButtonWidth(entitySize);
  const buttonHeight = getPhase1ButtonHeight(entitySize);
  const buttonBottom = getPhase1ButtonBottom(entitySize);
  const spriteOffset = getPhase1SpriteOffset(entitySize);
  const slotMinHeight = getPhase1SlotMinHeight(entitySize);
  const forgivingHitArea = getForgivingHitArea(
    entitySize,
    buttonWidth,
    buttonHeight,
    buttonBottom,
  );

  return (
    <div className="relative" style={{ minHeight: slotMinHeight }}>
      {entity ? (
        <>
          <button
            type="button"
            className={[
              "absolute left-1/2 z-4 -translate-x-1/2 border-0 bg-transparent p-0 transition-[transform,opacity] ease-out disabled:pointer-events-none",
              BUTTON_STATE_CLASSES[entity.state],
            ].join(" ")}
            onClick={(event) => {
              const container = event.currentTarget.parentElement;
              if (!container) {
                return;
              }

              onHit(
                entity.id,
                getImpactPointFromContainer(container, buttonHeight, buttonBottom),
                entity.type,
              );
            }}
            disabled={entity.clicked}
            aria-label={entity.type === "rabbit" ? "Hit rabbit" : "Hit fox"}
            style={{
              ...getButtonTransitionStyle(entity.state),
              bottom: forgivingHitArea.bottom,
              width: forgivingHitArea.width,
              height: forgivingHitArea.height,
            }}
          />

          <div
            className={[
              "pointer-events-none absolute left-1/2 z-2 -translate-x-1/2 overflow-visible transition-[transform,opacity] ease-out",
              BUTTON_STATE_CLASSES[entity.state],
            ].join(" ")}
            aria-hidden="true"
            style={{
              ...getButtonTransitionStyle(entity.state),
              bottom: buttonBottom,
              width: buttonWidth,
              height: buttonHeight,
            }}
          >
            <span
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 overflow-hidden transition-[clip-path] ease-out"
              style={{
                ...getClipTransitionStyle(entity.state),
                top: -spriteOffset,
                width: entitySize,
                height: entitySize,
                clipPath: `inset(0 0 ${getPhase1ClipInsetBottom(
                  entitySize,
                  entity.state,
                  entity.type,
                )}px 0)`,
              }}
            >
              <CharacterSprite
                type={entity.type}
                state={entity.state}
                size={entitySize}
              />
            </span>
          </div>
        </>
      ) : null}
      <img
        className="pointer-events-none absolute bottom-0 left-1/2 z-1 -translate-x-1/2 select-none"
        src={GAME_ASSETS.hole}
        alt=""
        draggable={false}
        style={{ width: holeSize }}
      />
      <img
        className="pointer-events-none absolute bottom-0 left-1/2 z-3 -translate-x-1/2 select-none"
        src={GAME_ASSETS.holeFront}
        alt=""
        draggable={false}
        style={{ width: holeSize }}
      />
    </div>
  );
}

export const Phase1HoleSlot = memo(
  Phase1HoleSlotComponent,
  (prevProps, nextProps) =>
    prevProps.entity === nextProps.entity &&
    prevProps.entitySize === nextProps.entitySize &&
    prevProps.onHit === nextProps.onHit,
);
