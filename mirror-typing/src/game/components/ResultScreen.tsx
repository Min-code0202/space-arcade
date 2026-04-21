type ResultScreenProps = {
  score: number;
  onRestart: () => void;
};

export function ResultScreen({ score, onRestart }: ResultScreenProps) {
  const resultLine = score >= 8 ? "성문이 열렸다. 탈출 성공." : "탈출 직전 실패. 규칙을 다시 읽어보자.";

  return (
    <section className="mx-auto w-full max-w-3xl rounded-2xl border border-slate-100/20 bg-slate-950/78 p-7 text-center shadow-2xl backdrop-blur-sm">
      <p className="text-sm font-bold tracking-[0.2em] text-cyan-100/80">RESULT</p>
      <h2 className="mt-2 text-4xl font-black text-cyan-100">Mirror Typing 종료</h2>
      <p className="mt-4 text-5xl font-black text-amber-200">{score}점</p>
      <p className="mt-3 text-base font-semibold text-slate-100/90">{resultLine}</p>
      <button
        type="button"
        onClick={onRestart}
        className="mt-6 rounded-xl bg-gradient-to-r from-cyan-300 to-sky-300 px-8 py-3 text-sm font-black text-sky-950 transition hover:brightness-105"
      >
        다시 시작
      </button>
    </section>
  );
}
