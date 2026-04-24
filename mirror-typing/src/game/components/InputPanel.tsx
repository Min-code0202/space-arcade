import type { FeedbackState, InputMatchState } from "../types";

type InputPanelProps = {
  userInput: string;
  feedbackState: FeedbackState;
  inputMatchState: InputMatchState;
  onChange: (value: string) => void;
  onSubmit: () => void;
};

export function InputPanel({ userInput, feedbackState, inputMatchState, onChange, onSubmit }: InputPanelProps) {
  const placeholder = "거울의 문장을 되돌려라...";

  const fieldClass = [
    "input-panel-field",
    feedbackState === "correct" ? "input-panel-field-correct" : "",
    feedbackState === "wrong" ? "input-panel-field-wrong" : "",
    inputMatchState === "mismatch" ? "input-panel-field-mismatch" : ""
  ]
    .filter(Boolean)
    .join(" ");

  const submitClass = [
    "input-panel-submit",
    feedbackState === "correct" ? "input-panel-submit-correct" : "",
    feedbackState === "wrong" ? "input-panel-submit-wrong" : ""
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className="input-panel input-panel-docked">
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
        <button type="submit" className={submitClass} aria-label="제출">
          <span aria-hidden>↵</span>
        </button>
      </form>
    </section>
  );
}
