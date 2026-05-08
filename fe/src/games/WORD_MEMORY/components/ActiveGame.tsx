import { useWordMemoryGame } from '../hooks/useWordMemoryGame';
import { useWordMemorySounds } from '../sounds/useWordMemorySounds';
import { MemorizeView } from './MemorizeView';
import { InputView } from './InputView';
import { RuinCollapseOverlay } from './RuinCollapseOverlay';
import { HudTimer } from './HudTimer';

interface ActiveGameProps {
  words: string[];
  serverStartAt: number;
  onProgress: (score: number) => void;
  onComplete: (result: { score: number; detail: string; correctWords: string[] }) => void;
  /** BE serverNow 기반 wall-clock 보정 함수. 미지정 시 Date.now() 사용. */
  getServerTime?: () => number;
}

/**
 * 실제 게임 진행 화면.
 *
 * [WordMemoryGame과의 분리 이유]
 *   useWordMemoryGame 훅은 words/serverStartAt이 둘 다 확정돼야 의미가 있다.
 *   wrapper(WordMemoryGame)에서 LOAD/START 분기를 처리하고,
 *   여기서는 props가 보장된 상태에서만 훅을 호출한다.
 *   - LOAD → START 전환 시 이 컴포넌트가 mount되며 게임 상태가 자연스럽게 초기화됨
 *   - 같은 컴포넌트 내부에서 조건부 훅 호출(React 위반)을 피함
 */
export function ActiveGame({
  words,
  serverStartAt,
  onProgress,
  onComplete,
  getServerTime,
}: ActiveGameProps) {
  const { phase, remainingMs, correctWords, feedback, submitWord } =
    useWordMemoryGame({ words, serverStartAt, onProgress, onComplete, getServerTime });

  // phase/feedback 변화를 자동 감지해서 BGM·SFX 트리거. 컴포넌트 unmount 시 stopAll.
  useWordMemorySounds({ phase, feedback });

  return (
    <>
      <HudTimer phase={phase} remainingMs={remainingMs} />

      <div className="wm-content">
        {phase === 'MEMORIZE' && <MemorizeView words={words} />}

        {phase === 'INPUT' && (
          <InputView
            correctWords={correctWords}
            feedback={feedback}
            onSubmit={submitWord}
            disabled={false}
          />
        )}

        {phase === 'DONE' && (
          <div className="wm-result">
            <div className="wm-result__label">기록 완료</div>
            <div className="wm-result__score">
              <span className="wm-result__count">{correctWords.length}</span>
              <span className="wm-result__total"> / {words.length}</span>
            </div>
            <div className="wm-result__sub">개 단어를 기억해냈습니다</div>
          </div>
        )}
      </div>

      {/*
        비석 무너지는 연출: 30초 경과 시점에 한 번만 재생되는 overlay.
        pointer-events: none 이라 입력창 조작을 절대 막지 않음.
      */}
      {phase === 'INPUT' && <RuinCollapseOverlay />}
    </>
  );
}
