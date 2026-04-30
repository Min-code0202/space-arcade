type WordLayerProps = {
  text: string;
  wordPosition: number;
  visible: boolean;
  mirrorOffset: number;
  side: "top" | "bottom";
  dimmed?: boolean;
};

export function WordLayer({ text, wordPosition, visible, mirrorOffset, side, dimmed = false }: WordLayerProps) {
  if (!visible) return null;

  const anchorClass = side === "top" ? "mirror-word-anchor-top" : "mirror-word-anchor-bottom";
  const realClass = side === "top" ? "mirror-word-real mirror-word-source mirror-word-source-top" : "mirror-word-real mirror-word-real-bottom mirror-word-source mirror-word-source-bottom";
  const topStyle = side === "top" ? `calc(50% - ${mirrorOffset}px)` : `calc(50% + ${mirrorOffset}px)`;

  return (
    <div
      className={anchorClass}
      style={{
        left: `${wordPosition}%`,
        top: topStyle,
        opacity: dimmed ? 0.32 : undefined,
        transition: "opacity 220ms ease-out"
      }}
    >
      <span key={`${side}-${text}`} className={realClass}>
        {text}
      </span>
    </div>
  );
}
