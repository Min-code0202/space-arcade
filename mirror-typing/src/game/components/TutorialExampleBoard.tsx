type TutorialExampleBoardProps = {
  topWord: string;
  showReflection: boolean;
  answer: string;
};

export function TutorialExampleBoard({ topWord, showReflection, answer }: TutorialExampleBoardProps) {
  return (
    <article className="tutorial-board">
      <div className="tutorial-board-top">{topWord}</div>
      <div className="tutorial-board-mirror">MIRROR</div>
      <div className="tutorial-board-bottom">
        {showReflection ? <span className="tutorial-board-reflection">{topWord}</span> : <span className="tutorial-board-empty">비어 있음</span>}
      </div>
      <div className="tutorial-board-answer">입력: {answer}</div>
    </article>
  );
}
