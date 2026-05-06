import { useScreenCaptureGuard } from '../hooks/useScreenCaptureGuard';

interface MemorizeViewProps {
  words: string[];
}

/**
 * 암기 단계 뷰
 *   - 30개 단어를 5열 x 6행 격자로 배치 (CSS grid)
 *   - 각 단어는 "비석에 새겨진 글씨" 느낌으로 스타일링
 *   - 입력 불가: 포인터 이벤트/선택 모두 차단
 *   - 캡처 시도 감지 시 마스크 오버레이로 단어 가림 (cheating 방지)
 */
export function MemorizeView({ words }: MemorizeViewProps) {
  const captureBlocked = useScreenCaptureGuard(true);

  return (
    <div className="wm-memorize">
      <div className="wm-stele-grid" aria-label="암기할 단어 목록">
        {words.map((word, i) => (
          <div key={`${word}-${i}`} className="wm-stele-cell">
            <span className="wm-stele-text">{word}</span>
          </div>
        ))}
      </div>
      {captureBlocked && (
        <div className="wm-capture-mask" role="alert">
          <div className="wm-capture-mask__title">⚠ 캡처 시도 감지</div>
          <div className="wm-capture-mask__sub">단어가 잠시 가려졌습니다</div>
        </div>
      )}
    </div>
  );
}