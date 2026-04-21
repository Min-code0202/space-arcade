import { CountdownTimer } from "./CountdownTimer";
import { TutorialExampleBoard } from "./TutorialExampleBoard";

type IntroTutorialOverlayProps = {
  countdown: number;
  onStartNow: () => void;
};

export function IntroTutorialOverlay({ countdown, onStartNow }: IntroTutorialOverlayProps) {
  return (
    <section className="intro-layer" onClick={onStartNow}>
      <div className="intro-dim" />
      <article className="intro-panel" onClick={(event) => event.stopPropagation()}>
        <div className="intro-header">
          <img src="/img/bat.gif" alt="집사 베르나르" className="intro-npc-image" />
          <div>
            <h1 className="intro-title">집사 베르나르의 안내</h1>
            <p className="intro-line">손님, 거울에 비치면 그대로. 비치지 않으면 거꾸로입니다.</p>
          </div>
        </div>

        <div className="intro-example-grid">
          <TutorialExampleBoard topWord="사과" showReflection answer="사과" />
          <TutorialExampleBoard topWord="사과" showReflection={false} answer="과사" />
        </div>

        <div className="intro-footer">
          <p>
            <CountdownTimer seconds={countdown} />초 뒤 자동 시작
          </p>
          <p className="intro-enter-hint">Enter를 누르면 바로 시작</p>
        </div>
      </article>
    </section>
  );
}
