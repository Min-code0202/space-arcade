import { memo } from "react";

import { Phase1HoleSlot } from "./Phase1HoleSlot";
import { getPhase1GridGapX, getPhase1GridGapY } from "../utils/phase1Layout";
import type { CharacterType, Point, Phase1SlotEntity } from "../types/game";

function Phase1HoleGridComponent({
  slots,
  onEntityHit,
  entitySize,
}: {
  slots: Array<Phase1SlotEntity | null>;
  onEntityHit: (entityId: string, point: Point, type: CharacterType) => void;
  entitySize: number;
}) {
  return (
    <section
      className="relative z-2 grid h-full w-full grid-cols-4 items-end"
      aria-label="Phase 1 hole grid"
      style={{
        columnGap: getPhase1GridGapX(entitySize),
        rowGap: getPhase1GridGapY(entitySize),
      }}
    >
      {slots.map((entity, index) => (
        <Phase1HoleSlot
          key={entity?.id ?? `slot-${index}`}
          entity={entity}
          onHit={onEntityHit}
          entitySize={entitySize}
        />
      ))}
    </section>
  );
}

export const Phase1HoleGrid = memo(Phase1HoleGridComponent);
