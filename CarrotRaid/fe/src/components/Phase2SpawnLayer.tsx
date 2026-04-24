import { memo, useMemo } from "react";

import { GAME_ASSETS } from "../config/gameAssets";
import { ENTITY_ANIMATION_MS, PHASE2_CONFIG, PHASE2_HOLE_SLOTS } from "../config/gameConfig";
import {
  getPhase2ButtonBottom,
  getPhase2ButtonHeight,
  getPhase2ClipInsetBottom,
  getPhase2GridGapX,
  getPhase2GridGapY,
  getPhase2HoleSize,
  getPhase2SlotMinHeight,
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
  despawning: "translate-y-0 scale-[1.01] opacity-0",
} as const;

const BUTTON_STATE_DURATIONS = {
  spawning: "140ms",
  visible: "140ms",
  hit: `${ENTITY_ANIMATION_MS.hit}ms`,
  despawning: "90ms",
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
  void state;
  return {
    transition: "none",
  };
}

function Phase2HoleSlotComponent({
  entity,
  onHit,
  entitySize,
}: {
  entity: Phase2Entity | null;
  onHit: (entityId: string, point: Point, type: CharacterType) => void;
  entitySize: number;
}) {
  const holeSize = getPhase2HoleSize(entitySize);
  const buttonHeight = getPhase2ButtonHeight(entitySize);
  const buttonBottom = getPhase2ButtonBottom(entitySize);
  const spriteOffset = getPhase2SpriteOffset(entitySize);
  const slotMinHeight = getPhase2SlotMinHeight(entitySize);
  const forgivingHitArea = getForgivingHitArea(
    entitySize,
    entitySize,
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
              width: entitySize,
              height: buttonHeight,
            }}
          >
            <span
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 overflow-hidden"
              style={{
                ...getClipTransitionStyle(entity.state),
                top: -spriteOffset,
                width: entitySize,
                height: entitySize,
                clipPath: `inset(0 0 ${getPhase2ClipInsetBottom(
                  entitySize,
                  entity.state,
                )}px 0)`,
              }}
            >
              <CharacterSprite
                type={entity.type}
                state={entity.state}
                size={entitySize}
                isGolden={entity.isGolden}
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

const Phase2HoleSlot = memo(
  Phase2HoleSlotComponent,
  (prevProps, nextProps) =>
    prevProps.entity === nextProps.entity &&
    prevProps.entitySize === nextProps.entitySize &&
    prevProps.onHit === nextProps.onHit,
);

function Phase2SpawnLayerComponent({
  entities,
  onEntityHit,
  entitySize,
}: {
  entities: Phase2Entity[];
  onEntityHit: (entityId: string, point: Point, type: CharacterType) => void;
  entitySize: number;
}) {
  const entityBySlotIndex = useMemo(() => {
    const map = new Map<number, Phase2Entity>();
    for (const entity of entities) {
      map.set(entity.slotIndex, entity);
    }
    return map;
  }, [entities]);

  return (
    <section
      className="relative z-2 grid h-full w-full items-end"
      aria-label="Phase 2 hole grid"
      style={{
        gridTemplateColumns: `repeat(${PHASE2_CONFIG.columns}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${PHASE2_CONFIG.rows}, minmax(0, 1fr))`,
        columnGap: getPhase2GridGapX(entitySize),
        rowGap: getPhase2GridGapY(entitySize),
      }}
    >
      {PHASE2_HOLE_SLOTS.map((slot) => {
        const entity = entityBySlotIndex.get(slot.index) ?? null;
        return (
          <Phase2HoleSlot
            key={entity?.id ?? `slot-${slot.index}`}
            entity={entity}
            onHit={onEntityHit}
            entitySize={entitySize}
          />
        );
      })}
    </section>
  );
}

export const Phase2SpawnLayer = memo(
  Phase2SpawnLayerComponent,
  (prevProps, nextProps) =>
    prevProps.entities === nextProps.entities &&
    prevProps.entitySize === nextProps.entitySize &&
    prevProps.onEntityHit === nextProps.onEntityHit,
);
