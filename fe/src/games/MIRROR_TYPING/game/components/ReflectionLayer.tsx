type ReflectionLayerProps = {
  text: string;
  wordPosition: number;
  visible: boolean;
  mirrorOffset: number;
  side: "top" | "bottom";
  distorted?: boolean;
  flipped?: boolean;
  enterDelayMs?: number;
  dimmed?: boolean;
};

export function ReflectionLayer({
  text,
  wordPosition,
  visible,
  mirrorOffset,
  side,
  distorted = false,
  flipped = true,
  enterDelayMs = 0,
  dimmed = false
}: ReflectionLayerProps) {
  if (!visible) return null;

  const anchorClass = side === "top" ? "mirror-word-anchor-top" : "mirror-word-anchor-bottom";
  const anchorStyle = side === "top" ? `calc(50% - ${mirrorOffset}px)` : `calc(50% + ${mirrorOffset}px)`;
  const reflectionClass = flipped
    ? `mirror-word-reflection mirror-word-echo mirror-word-echo-${side}`
    : `mirror-word-reflection mirror-word-reflection-normal mirror-word-echo mirror-word-echo-${side}`;
  const reflectionStyle = enterDelayMs > 0 ? { animationDelay: `${enterDelayMs}ms` } : undefined;
  const ghostStyle = enterDelayMs > 0 ? { animationDelay: `${enterDelayMs}ms` } : undefined;

  return (
    <div
      className={anchorClass}
      style={{
        left: `${wordPosition}%`,
        top: anchorStyle,
        opacity: dimmed ? 0.32 : undefined,
        transition: "opacity 220ms ease-out"
      }}
    >
      <span key={`reflect-${side}-${text}`} className={reflectionClass} style={reflectionStyle}>
        {text}
      </span>
      {distorted ? (
        <span className="mirror-word-reflection-ghost" style={ghostStyle}>
          {text}
        </span>
      ) : null}
    </div>
  );
}
