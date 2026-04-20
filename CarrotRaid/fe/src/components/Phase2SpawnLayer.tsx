import { GAME_ASSETS } from '../config/gameAssets';
import type { Phase2Entity } from '../types/game';
import { CharacterSprite } from './CharacterSprite';

export function Phase2SpawnLayer({
  entities,
  onEntityHit,
}: {
  entities: Phase2Entity[];
  onEntityHit: (entityId: string) => void;
}) {
  return (
    <div className="phase2-layer" aria-label="Phase 2 random spawns">
      {entities.map((entity) => (
        <div
          key={entity.id}
          className="phase2-entity"
          style={{
            left: entity.position.x,
            top: entity.position.y,
          }}
        >
          <button
            type="button"
            className={`phase2-entity__button phase2-entity__button--${entity.state}`}
            onClick={() => onEntityHit(entity.id)}
            disabled={entity.clicked}
            aria-label={`${entity.type} 클릭`}
          >
            <span className="phase-hole-character phase2-entity__character-clip">
              <CharacterSprite type={entity.type} state={entity.state} size={132} />
            </span>
          </button>
          <img className="phase2-entity__hole" src={GAME_ASSETS.hole} alt="" />
          <img className="phase2-entity__hole-front" src={GAME_ASSETS.holeFront} alt="" />
        </div>
      ))}
    </div>
  );
}
