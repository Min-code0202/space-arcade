import { useEffect, useState } from "react";
import type { RoundNumber } from "../types";

type ChapterIntroProps = {
  round: RoundNumber;
  title: string;
  narration: string;
  countdown: number;
  onSkip: () => void;
};

const ROUND_TONE: Record<RoundNumber, string> = {
  1: "chapter-tone-1",
  2: "chapter-tone-2",
  3: "chapter-tone-3"
};

const ROUND_ACCENT: Record<RoundNumber, string> = {
  1: "거울의 문턱에 오신 것을 환영합니다.",
  2: "세계가 뒤집힙니다. 아래를 기준으로 보십시오.",
  3: "거울이 균열을 일으킵니다. 규칙이 흔들립니다."
};

export function ChapterIntro({ round, title, narration, countdown, onSkip }: ChapterIntroProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <section className={`chapter-intro ${ROUND_TONE[round]} ${mounted ? "chapter-intro-mounted" : ""}`} onClick={onSkip}>
      <div className="chapter-intro-dim" />
      {round === 3 ? <div className="chapter-intro-cracks" aria-hidden /> : null}
      {round === 2 ? <div className="chapter-intro-flip" aria-hidden /> : null}
      <div className="chapter-intro-body" onClick={(event) => event.stopPropagation()}>
        <p className="chapter-intro-label">Chapter {round}</p>
        <h1 className="chapter-intro-title">{title}</h1>
        <p className="chapter-intro-accent">{ROUND_ACCENT[round]}</p>
        <div className="chapter-intro-butler">
          <img src="/img/bat.gif" alt="집사 베르나르" className="chapter-intro-avatar" />
          <p className="chapter-intro-narration">{narration}</p>
        </div>
        <div className="chapter-intro-footer">
          <span className="chapter-intro-countdown">{countdown}초 후 자동 시작</span>
          <button type="button" className="chapter-intro-skip" onClick={onSkip}>
            지금 시작 (Enter)
          </button>
        </div>
      </div>
    </section>
  );
}
