import { useEffect, useRef } from 'react';
import { useWordMemoryGame } from './hooks/useWordMemoryGame';
import { MemorizeView } from './components/MemorizeView';
import { InputView } from './components/InputView';
import { RuinCollapseOverlay } from './components/RuinCollapseOverlay';
import { HudTimer } from './components/HudTimer';
import './WordMemoryGame.css';

// 배경 이미지를 모듈 내부 에셋으로 import.
// Vite가 해시 붙여 번들링 → Shell의 public/ 더럽히지 않음 + 캐시 효율.
import ruinBackground from './assets/ruin-background.png';

/**
 * IGameModule 인터페이스 구현
 *
 * [Shell과의 계약]
 *   - onReady(): 마운트 직후 호출. 에셋 로드는 배경 이미지 1장뿐이라 즉시 ready.
 *   - onProgress(score): 정답 맞을 때마다 throttle(200ms)되어 호출됨
 *   - onComplete({ score, detail }): 90초 경과 시 1회 호출
 */
interface WordMemoryGameProps {
  config: {
    payload: { words: string[] };
    serverStartAt: number;
  };
  onReady: () => void;
  onProgress: (progress: { score: number }) => void;
  onComplete: (result: { score: number; detail: string }) => void;
}

export function WordMemoryGame({
  config,
  onReady,
  onProgress,
  onComplete,
}: WordMemoryGameProps) {
  const { phase, remainingMs, correctWords, feedback, submitWord } =
    useWordMemoryGame({
      words: config.payload.words,
      serverStartAt: config.serverStartAt,
      onProgress: (score) => onProgress({ score }),
      onComplete,
    });

  // --- onReady: 마운트 직후 1회 ---
  //   배경 이미지 외에 별도 에셋 없으므로 바로 ready 신호
  const readyFiredRef = useRef(false);
  useEffect(() => {
    if (readyFiredRef.current) return;
    readyFiredRef.current = true;
    onReady();
  }, [onReady]);

  return (
    <div className="wm-stage">
      {/* 배경: 모듈 내부 에셋 (Vite가 해시 처리하여 번들링) */}
      <div
        className="wm-background"
        style={{ backgroundImage: `url(${ruinBackground})` }}
      />

      {/* HUD: 타이머 + 단계 표시 (항상 보임) */}
      <HudTimer phase={phase} remainingMs={remainingMs} />

      {/* 메인 콘텐츠: 단계에 따라 전환 */}
      <div className="wm-content">
        {phase === 'MEMORIZE' && (
          <MemorizeView words={config.payload.words} />
        )}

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
              <span className="wm-result__total"> / {config.payload.words.length}</span>
            </div>
            <div className="wm-result__sub">개 단어를 기억해냈습니다</div>
          </div>
        )}
      </div>

      {/*
        비석 무너지는 연출: 30초 경과 시점에 한 번만 재생되는 overlay.
        pointer-events: none 이라 입력창 조작을 절대 막지 않음.
        즉 "애니메이션이 늦게 끝나서 손해" 같은 불공정 이슈 없음.
      */}
      {phase === 'INPUT' && <RuinCollapseOverlay />}
    </div>
  );
}