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
  if (!visible) return null;

  const anchorClass = side === "top" ? "mirror-word-anchor-top" : "mirror-word-anchor-bottom";
  const anchorStyle = side === "top" ? `calc(50% - ${mirrorOffset}px)` : `calc(50% + ${mirrorOffset}px)`;
  const reflectionClass = flipped
    ? `mirror-word-reflection mirror-word-echo mirror-word-echo-${side}`
    : `mirror-word-reflection mirror-word-reflection-normal mirror-word-echo mirror-word-echo-${side}`;

  return (
    <div className={anchorClass} style={{ left: `${wordPosition}%`, top: anchorStyle }}>
      <span key={`reflect-${side}-${text}`} className={reflectionClass}>
        {text}
      </span>
      {distorted ? <span className="mirror-word-reflection-ghost">{text}</span> : null}
    </div>
  );
}
