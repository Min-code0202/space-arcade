import { Phase1HoleSlot } from './Phase1HoleSlot';
import type { Phase1SlotEntity } from '../types/game';

export function Phase1HoleGrid({
  slots,
  onEntityHit,
}: {
  slots: Array<Phase1SlotEntity | null>;
  onEntityHit: (entityId: string) => void;
}) {
  return (
    <section className="phase1-grid" aria-label="Phase 1 hole grid">
      {slots.map((entity, index) => (
        <Phase1HoleSlot key={entity?.id ?? `slot-${index}`} entity={entity} onHit={onEntityHit} />
      ))}
    </section>
  );
}
