import { TutorialExampleBoard } from "./TutorialExampleBoard";

type IntroTutorialOverlayProps = {
  countdown: number;
};

const TOTAL_SECONDS = 5;

export function IntroTutorialOverlay({ countdown }: IntroTutorialOverlayProps) {
  const filled = Math.max(0, Math.min(TOTAL_SECONDS, countdown));
  const pips = Array.from({ length: TOTAL_SECONDS });

  return (
    <section className="intro-overlay" role="dialog" aria-labelledby="intro-title">
      <div className="intro-overlay-bg" />
      <div className="intro-overlay-content">
        <p className="intro-overlay-eyebrow">MIRROR TYPING</p>
        <h1 id="intro-title" className="intro-overlay-title">
          거울 속 문장을 되돌려라
        </h1>

        <div className="intro-overlay-rule">
          <p className="intro-overlay-rule-line">
            거울에 <span className="intro-kw intro-kw-on">비치면</span>
            <span className="intro-arrow">→</span>
            <b>그대로 정순</b> 입력
          </p>
          <p className="intro-overlay-rule-line">
            거울이 <span className="intro-kw intro-kw-off">비어 있으면</span>
            <span className="intro-arrow">↻</span>
            <b className="intro-overlay-reverse">역순</b>으로 입력
          </p>
        </div>

        <div className="intro-overlay-examples">
          <TutorialExampleBoard mode="on" word="사과" answer="사과" />
          <TutorialExampleBoard mode="off" word="사과" answer="과사" />
        </div>

        <div className="intro-overlay-footer">
          <div className="intro-overlay-countdown">
            <span key={`n-${countdown}`} className="intro-overlay-count-number">
              {countdown}
            </span>
            <span className="intro-overlay-count-unit">초 뒤 자동 시작</span>
          </div>
          <div className="intro-overlay-pips" aria-hidden>
            {pips.map((_, i) => {
              const active = i < filled;
              const nextToEmpty = i === filled - 1;
              return (
                <span
                  key={i}
                  className={`intro-pip ${active ? "intro-pip-on" : "intro-pip-off"} ${nextToEmpty ? "intro-pip-pulse" : ""}`}
                />
              );
            })}
          </div>
          <p className="intro-overlay-tail">{countdown > 0 ? "곧 시작됩니다..." : "시작!"}</p>
        </div>
      </div>
    </section>
  );
}
