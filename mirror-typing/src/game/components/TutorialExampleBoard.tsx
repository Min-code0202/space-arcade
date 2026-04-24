type TutorialExampleBoardProps = {
  mode: "on" | "off";
  word: string;
  answer: string;
};

export function TutorialExampleBoard({ mode, word, answer }: TutorialExampleBoardProps) {
  const isOn = mode === "on";
  return (
    <article className={`tutorial-demo tutorial-demo-${mode}`} aria-hidden>
      <div className={`tutorial-demo-badge tutorial-demo-badge-${mode}`}>
        <span className="tutorial-demo-badge-dot" />
        <span>{isOn ? "MIRROR ON" : "MIRROR OFF"}</span>
      </div>

      <div className="tutorial-demo-frame">
        <div className="tutorial-demo-world tutorial-demo-real">
          <span className="tutorial-demo-world-label">REAL</span>
          <span className="tutorial-demo-word tutorial-demo-word-real">{word}</span>
        </div>

        <div className={`tutorial-demo-gate ${isOn ? "tutorial-demo-gate-on" : "tutorial-demo-gate-off"}`}>
          <div className="tutorial-demo-gate-line" />
          {isOn ? (
            <div className="tutorial-demo-gate-ripple" />
          ) : (
            <div className="tutorial-demo-gate-shards">
              <span className="tutorial-demo-shard tutorial-demo-shard-a" />
              <span className="tutorial-demo-shard tutorial-demo-shard-b" />
              <span className="tutorial-demo-shard tutorial-demo-shard-c" />
            </div>
          )}
        </div>

        <div className="tutorial-demo-world tutorial-demo-mirror">
          <span className="tutorial-demo-world-label">MIRROR</span>
          {isOn ? (
            <span className="tutorial-demo-word tutorial-demo-word-reflected">{word}</span>
          ) : (
            <span className="tutorial-demo-empty">비어 있음</span>
          )}
        </div>
      </div>

      <div className="tutorial-demo-answer-row">
        <span className="tutorial-demo-arrow">{isOn ? "→" : "↻"}</span>
        <span className={`tutorial-demo-answer tutorial-demo-answer-${mode}`}>&ldquo;{answer}&rdquo;</span>
      </div>
    </article>
  );
}
