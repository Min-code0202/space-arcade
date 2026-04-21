import { memo } from "react";

import { GAME_ASSETS } from "../config/gameAssets";
import { ENTITY_ANIMATION_MS } from "../config/gameConfig";
import {
  getPhase2ButtonBottom,
  getPhase2ButtonHeight,
  getPhase2ClipInsetBottom,
  getPhase2HoleSize,
  getPhase2SpriteOffset,
} from "../utils/phase2Layout";
import {
  getForgivingHitArea,
  getImpactPointFromContainer,
} from "../utils/hammerHitArea";
import type { CharacterType, Phase2Entity, Point } from "../types/game";
import { CharacterSprite } from "./CharacterSprite";

const BUTTON_STATE_CLASSES = {
  spawning: "translate-y-4 scale-[0.82] opacity-0",
  visible: "translate-y-0 scale-100 opacity-100",
  hit: "translate-y-0 scale-[1.04] opacity-100",
  despawning: "translate-y-0 scale-[1.01] opacity-100",
} as const;

const BUTTON_STATE_DURATIONS = {
  spawning: "140ms",
  visible: "140ms",
  hit: `${ENTITY_ANIMATION_MS.hit}ms`,
  despawning: "90ms",
} as const;

const WRAPPER_STATE_CLASSES = {
  spawning: "opacity-100",
  visible: "opacity-100",
  hit: "opacity-100",
  despawning: "opacity-0",
} as const;

function getButtonTransitionStyle(state: Phase2Entity["state"]) {
  if (state === "hit") {
    return {
      transition: "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
    };
  }

  return { transitionDuration: BUTTON_STATE_DURATIONS[state] };
}

function getClipTransitionStyle(state: Phase2Entity["state"]) {
  if (state === "hit") {
    const lingerMs = 180;
    const fadeMs = Math.max(160, ENTITY_ANIMATION_MS.hit - lingerMs);

    return {
      transition: `clip-path ${fadeMs}ms ease-out ${lingerMs}ms`,
    };
  }

  return { transitionDuration: BUTTON_STATE_DURATIONS[state] };
}

function Phase2SpawnEntityItem({
  entity,
  onEntityHit,
}: {
  entity: Phase2Entity;
  onEntityHit: (entityId: string, point: Point, type: CharacterType) => void;
}) {
  const holeSize = getPhase2HoleSize(entity.size);
  const buttonHeight = getPhase2ButtonHeight(entity.size);
  const buttonBottom = getPhase2ButtonBottom(entity.size);
  const spriteOffset = getPhase2SpriteOffset(entity.size);
  const forgivingHitArea = getForgivingHitArea(
    entity.size,
    entity.size,
    buttonHeight,
    buttonBottom,
  );

  return (
    <div
      className={[
        "absolute -translate-x-1/2 -translate-y-1/2 transition-opacity ease-out",
        WRAPPER_STATE_CLASSES[entity.state],
      ].join(" ")}
      style={{
        left: entity.position.x,
        top: entity.position.y,
        transitionDuration:
          entity.state === "despawning" ? "180ms" : BUTTON_STATE_DURATIONS[entity.state],
      }}
    >
      <button
        type="button"
        className={[
          "absolute left-1/2 z-[4] -translate-x-1/2 border-0 bg-transparent p-0 transition-[transform,opacity] ease-out disabled:pointer-events-none",
          BUTTON_STATE_CLASSES[entity.state],
        ].join(" ")}
        onClick={(event) => {
          const container = event.currentTarget.parentElement;
          if (!container) {
            return;
          }

          onEntityHit(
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
          "pointer-events-none absolute left-1/2 z-[2] -translate-x-1/2 overflow-visible transition-[transform,opacity] ease-out",
          BUTTON_STATE_CLASSES[entity.state],
        ].join(" ")}
        aria-hidden="true"
        style={{
          ...getButtonTransitionStyle(entity.state),
          bottom: buttonBottom,
          width: entity.size,
          height: buttonHeight,
        }}
      >
        <span
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 overflow-hidden transition-[clip-path] ease-out"
          style={{
            ...getClipTransitionStyle(entity.state),
            top: -spriteOffset,
            width: entity.size,
            height: entity.size,
            clipPath: `inset(0 0 ${getPhase2ClipInsetBottom(
              entity.size,
              entity.state,
            )}px 0)`,
          }}
        >
          <CharacterSprite
            type={entity.type}
            state={entity.state}
            size={entity.size}
          />
        </span>
      </div>
      <img
        className="pointer-events-none relative z-[1] block select-none"
        src={GAME_ASSETS.hole}
        alt=""
        draggable={false}
        style={{ width: holeSize }}
      />
      <img
        className="pointer-events-none absolute bottom-0 left-0 z-[3] select-none"
        src={GAME_ASSETS.holeFront}
        alt=""
        draggable={false}
        style={{ width: holeSize }}
      />
    </div>
  );
}

const MemoizedPhase2SpawnEntityItem = memo(
  Phase2SpawnEntityItem,
  (prevProps, nextProps) =>
    prevProps.entity === nextProps.entity &&
    prevProps.onEntityHit === nextProps.onEntityHit,
);

function Phase2SpawnLayerComponent({
  entities,
  onEntityHit,
}: {
  entities: Phase2Entity[];
  onEntityHit: (entityId: string, point: Point, type: CharacterType) => void;
}) {
  return (
    <div className="relative z-[3] h-full w-full" aria-label="Phase 2 random spawns">
      {entities.map((entity) => (
        <MemoizedPhase2SpawnEntityItem
          key={entity.id}
          entity={entity}
          onEntityHit={onEntityHit}
        />
      ))}
    </div>
  );
}

export const Phase2SpawnLayer = memo(
  Phase2SpawnLayerComponent,
  (prevProps, nextProps) =>
    prevProps.entities === nextProps.entities &&
    prevProps.onEntityHit === nextProps.onEntityHit,
);
