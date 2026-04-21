type WordLayerProps = {
  text: string;
  wordPosition: number;
  visible: boolean;
  mirrorOffset: number;
  side: "top" | "bottom";
};

export function WordLayer({ text, wordPosition, visible, mirrorOffset, side }: WordLayerProps) {
  const anchorClass = side === "top" ? "mirror-word-anchor-top" : "mirror-word-anchor-bottom";
  const realClass = side === "top" ? "mirror-word-real" : "mirror-word-real mirror-word-real-bottom";
  const topStyle = side === "top" ? `calc(50% - ${mirrorOffset}px)` : `calc(50% + ${mirrorOffset}px)`;

  return (
    <>
      {visible ? (
        <div className={anchorClass} style={{ left: `${wordPosition}%`, top: topStyle }}>
          <span className={realClass}>{text}</span>
        </div>
      ) : null}
    </>
  );
}
