type ReflectionLayerProps = {
  text: string;
  wordPosition: number;
  visible: boolean;
  mirrorOffset: number;
  side: "top" | "bottom";
  distorted?: boolean;
  flipped?: boolean;
};

export function ReflectionLayer({ text, wordPosition, visible, mirrorOffset, side, distorted = false, flipped = true }: ReflectionLayerProps) {
  const anchorClass = side === "top" ? "mirror-word-anchor-top" : "mirror-word-anchor-bottom";
  const anchorStyle = side === "top" ? `calc(50% - ${mirrorOffset}px)` : `calc(50% + ${mirrorOffset}px)`;
  const reflectionClass = flipped ? "mirror-word-reflection" : "mirror-word-reflection mirror-word-reflection-normal";

  return (
    <>
      {visible ? (
        <div className={anchorClass} style={{ left: `${wordPosition}%`, top: anchorStyle }}>
          <span className={reflectionClass}>{text}</span>
          {distorted ? <span className="mirror-word-reflection-ghost">{text}</span> : null}
        </div>
      ) : null}
    </>
  );
}
