import type { FeedbackState, InputMatchState } from "../types";

type InputPanelProps = {
  userInput: string;
  remainQuestions: number;
  feedbackState: FeedbackState;
  inputMatchState: InputMatchState;
  onChange: (value: string) => void;
  onSubmit: () => void;
};

export function InputPanel({ userInput, remainQuestions, feedbackState, inputMatchState, onChange, onSubmit }: InputPanelProps) {
  const placeholder = "거울의 문장을 되돌려라...";

  const fieldClass = [
    "input-panel-field",
    feedbackState === "wrong" ? "input-panel-field-wrong" : "",
    inputMatchState === "mismatch" ? "input-panel-field-mismatch" : ""
  ]
    .filter(Boolean)
    .join(" ");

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
          placeholder={placeholder}
          className={fieldClass}
          autoFocus
        />
        <button type="submit" className="input-panel-submit">
          Enter
        </button>
      </form>
      <p className="input-panel-meta">Remaining words: {remainQuestions}</p>
    </section>
  );
}
