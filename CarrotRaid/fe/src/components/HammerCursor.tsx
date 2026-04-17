import { GAME_ASSETS } from '../config/gameAssets';
import type { Point } from '../types/game';

export function HammerCursor({
  position,
  isVisible,
}: {
  position: Point;
  isVisible: boolean;
}) {
  if (!isVisible) {
    return null;
  }

  return (
    <img
      className="hammer-cursor"
      src={GAME_ASSETS.hammer}
      alt=""
      style={{
        left: position.x,
        top: position.y,
      }}
    />
  );
}
