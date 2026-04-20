import { GAME_ASSETS } from "../config/gameAssets";
import { ENTITY_ANIMATION_MS } from "../config/gameConfig";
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

const CLIP_STATE_CLASSES = {
  spawning:
    "[clip-path:inset(0_0_42px_0)] max-[860px]:[clip-path:inset(0_0_32px_0)]",
  visible:
    "[clip-path:inset(0_0_40px_0)] max-[860px]:[clip-path:inset(0_0_30px_0)]",
  hit: "[clip-path:inset(0_0_40px_0)] max-[860px]:[clip-path:inset(0_0_30px_0)]",
  despawning:
    "[clip-path:inset(0_0_40px_0)] max-[860px]:[clip-path:inset(0_0_30px_0)]",
} as const;

const FOX_HIT_CLIP_CLASS =
  "[clip-path:inset(0_0_44px_0)] max-[860px]:[clip-path:inset(0_0_34px_0)]";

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

export function Phase1HoleSlot({
  entity,
  onHit,
}: {
  entity: Phase1SlotEntity | null;
  onHit: (entityId: string, point: Point, type: CharacterType) => void;
}) {
  return (
    <div className="relative min-h-[128px] max-[860px]:min-h-[100px]">
      {entity ? (
        <button
          type="button"
          className={[
            "absolute bottom-5 left-1/2 z-[2] h-32 w-[142px] -translate-x-1/2 overflow-visible border-0 bg-transparent p-0 transition-[transform,opacity] ease-out disabled:pointer-events-none max-[860px]:h-24 max-[860px]:w-[108px]",
            BUTTON_STATE_CLASSES[entity.state],
          ].join(" ")}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            onHit(
              entity.id,
              {
                x: rect.left + rect.width / 2,
                y: rect.top + 10,
              },
              entity.type,
            );
          }}
          disabled={entity.clicked}
          aria-label={entity.type === "rabbit" ? "Hit rabbit" : "Hit fox"}
          style={getButtonTransitionStyle(entity.state)}
        >
          <span
            className={[
              "pointer-events-none absolute left-1/2 top-[-10px] h-[132px] w-[132px] -translate-x-1/2 overflow-hidden transition-[clip-path] ease-out max-[860px]:top-[-6px] max-[860px]:h-[108px] max-[860px]:w-[108px]",
              CLIP_STATE_CLASSES[entity.state],
              entity.state === "hit" && entity.type === "fox"
                ? FOX_HIT_CLIP_CLASS
                : "",
            ].join(" ")}
            style={getClipTransitionStyle(entity.state)}
          >
            <CharacterSprite type={entity.type} state={entity.state} size={132} />
          </span>
        </button>
      ) : null}
      <img
        className="pointer-events-none absolute bottom-0 left-1/2 z-[1] w-[min(100%,178px)] -translate-x-1/2 select-none"
        src={GAME_ASSETS.hole}
        alt=""
        draggable={false}
      />
      <img
        className="pointer-events-none absolute bottom-0 left-1/2 z-[3] w-[min(100%,178px)] -translate-x-1/2 select-none"
        src={GAME_ASSETS.holeFront}
        alt=""
        draggable={false}
      />
    </div>
  );
}
