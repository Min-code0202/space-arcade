type ReverseIndicatorProps = {
  hasReflection: boolean;
};

export function ReverseIndicator({ hasReflection }: ReverseIndicatorProps) {
  if (hasReflection) {
    return (
      <div className="mirror-mode-indicator mirror-mode-normal" aria-hidden>
        <span className="mirror-mode-symbol">↓</span>
        <span className="mirror-mode-text">NORMAL</span>
      </div>
    );
  }

  return (
    <div className="mirror-mode-indicator mirror-mode-reverse" aria-hidden>
      <span className="mirror-mode-symbol">↻</span>
      <span className="mirror-mode-text">REVERSE</span>
    </div>
  );
}
