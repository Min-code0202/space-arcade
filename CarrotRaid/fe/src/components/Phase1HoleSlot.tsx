import { GAME_ASSETS } from '../config/gameAssets';
import type { Phase1SlotEntity } from '../types/game';
import { CharacterSprite } from './CharacterSprite';

export function Phase1HoleSlot({
  entity,
  onHit,
}: {
  entity: Phase1SlotEntity | null;
  onHit: (entityId: string) => void;
}) {
  return (
    <div className="phase1-slot">
      {entity ? (
        <button
          type="button"
          className={`phase1-slot__button phase1-slot__button--${entity.state}`}
          onClick={() => onHit(entity.id)}
          disabled={entity.clicked}
          aria-label={`${entity.type} 클릭`}
        >
          <span className="phase-hole-character phase1-slot__character-clip">
            <CharacterSprite type={entity.type} state={entity.state} size={132} />
          </span>
        </button>
      ) : null}
      <img className="phase1-slot__hole" src={GAME_ASSETS.hole} alt="" />
      <img className="phase1-slot__hole-front" src={GAME_ASSETS.holeFront} alt="" />
    </div>
  );
}
