import { Phase1HoleSlot } from "./Phase1HoleSlot";
import type { CharacterType, Point, Phase1SlotEntity } from "../types/game";

export function Phase1HoleGrid({
  slots,
  onEntityHit,
}: {
  slots: Array<Phase1SlotEntity | null>;
  onEntityHit: (entityId: string, point: Point, type: CharacterType) => void;
}) {
  return (
    <section
      className="relative z-[2] grid h-full w-full grid-cols-4 items-end gap-x-[10px] gap-y-3 max-[860px]:gap-2"
      aria-label="Phase 1 hole grid"
    >
      {slots.map((entity, index) => (
        <Phase1HoleSlot
          key={entity?.id ?? `slot-${index}`}
          entity={entity}
          onHit={onEntityHit}
        />
      ))}
    </section>
  );
}
