type WordLayerProps = {
  text: string;
  wordPosition: number;
  visible: boolean;
  mirrorOffset: number;
  side: "top" | "bottom";
};

export function WordLayer({ text, wordPosition, visible, mirrorOffset, side }: WordLayerProps) {
  if (!visible) return null;

  const anchorClass = side === "top" ? "mirror-word-anchor-top" : "mirror-word-anchor-bottom";
  const realClass = side === "top" ? "mirror-word-real mirror-word-source mirror-word-source-top" : "mirror-word-real mirror-word-real-bottom mirror-word-source mirror-word-source-bottom";
  const topStyle = side === "top" ? `calc(50% - ${mirrorOffset}px)` : `calc(50% + ${mirrorOffset}px)`;

  return (
    <div className={anchorClass} style={{ left: `${wordPosition}%`, top: topStyle }}>
      <span key={`${side}-${text}`} className={realClass}>
        {text}
      </span>
    </div>
  );
}
