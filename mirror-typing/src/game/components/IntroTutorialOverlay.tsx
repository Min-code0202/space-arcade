import { CountdownTimer } from "./CountdownTimer";
import { TutorialExampleBoard } from "./TutorialExampleBoard";

type IntroTutorialOverlayProps = {
  countdown: number;
};

export function IntroTutorialOverlay({ countdown }: IntroTutorialOverlayProps) {
  return (
    <section className="intro-layer">
      <div className="intro-dim" />
      <article className="intro-panel">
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
          <p className="intro-enter-hint">규칙 확인 중...</p>
        </div>
      </article>
    </section>
  );
}
