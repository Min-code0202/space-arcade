import type { PhaseOverlayContent } from '../types/game';

export function PhaseOverlay({
  overlay,
}: {
  overlay: PhaseOverlayContent | null;
}) {
  if (!overlay) {
    return null;
  }

  return (
    <div className="phase-overlay" aria-live="polite">
      <div className="phase-overlay__panel">
        <p className="phase-overlay__eyebrow">System Notice</p>
        <h2>{overlay.title}</h2>
        <p>{overlay.message}</p>
        {overlay.countdown ? (
          <span className="phase-overlay__countdown">{overlay.countdown}</span>
        ) : null}
      </div>
    </div>
  );
}
