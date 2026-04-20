import { GAME_ASSETS } from '../config/gameAssets';
import type { Point } from '../types/game';

export function HammerCursor({
  position,
  isVisible,
  swingVariant,
  impactCount,
}: {
  position: Point;
  isVisible: boolean;
  swingVariant: 'a' | 'b' | null;
  impactCount: number;
}) {
  if (!isVisible) {
    return null;
  }

  return (
    <div
      className={[
        'hammer-cursor',
        swingVariant ? `hammer-cursor--swing-${swingVariant}` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
      style={{
        left: position.x,
        top: position.y,
      }}
    >
      <img src={GAME_ASSETS.hammer} alt="" />
      <span key={impactCount} className="hammer-cursor__impact" />
    </div>
  );
}
