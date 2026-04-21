type InputPanelProps = {
  userInput: string;
  remainQuestions: number;
  onChange: (value: string) => void;
  onSubmit: () => void;
};

export function InputPanel({ userInput, remainQuestions, onChange, onSubmit }: InputPanelProps) {
  return (
    <section className="input-panel">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
        className="input-panel-form"
      >
        <input
          value={userInput}
          onChange={(event) => onChange(event.target.value)}
          placeholder="단어를 입력하고 Enter"
          className="input-panel-field"
          autoFocus
        />
        <button type="submit" className="input-panel-submit">
          제출
        </button>
      </form>
      <p className="input-panel-meta">남은 문제 {remainQuestions}</p>
    </section>
  );
}
