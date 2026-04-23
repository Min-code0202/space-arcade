import { useEffect, useRef, useState } from 'react';
import type { InputFeedback } from '../types';

interface InputViewProps {
  correctWords: string[];
  feedback: InputFeedback;
  onSubmit: (word: string) => void;
  disabled: boolean;
}

/**
 * 입력 단계 뷰
 *   - 단일 입력창 (Enter로 제출)
 *   - 제출 직후 입력창 자동 클리어 + 포커스 유지 (타자 게임 UX)
 *   - 피드백은 800ms 후 자동 소멸 (훅에서 관리)
 *
 * [UX 디테일]
 *   - autoFocus + 매 렌더마다 포커스 복원: 사용자가 실수로 블러해도 자동 복귀
 *   - IME(한글 조합중)일 때 Enter 무시: 한글 조합 완료 Enter와 제출 Enter 분리
 */
export function InputView({
  correctWords,
  feedback,
  onSubmit,
  disabled,
}: InputViewProps) {
  const [value, setValue] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // 포커스 자동 복원 (사용자가 다른 곳 클릭해도 다시 입력창으로)
  useEffect(() => {
    if (disabled) return;
    inputRef.current?.focus();
  }, [disabled, feedback]); // 피드백 뜰 때도 포커스 유지

  // 정답 추가 시 리스트 최하단으로 스크롤
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [correctWords]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    // IME 조합 중 Enter는 "조합 확정"용이므로 제출 X
    if (isComposing || e.nativeEvent.isComposing) return;
    if (value.trim().length === 0) return;

    onSubmit(value);
    setValue('');
  };

  return (
    <div className="wm-input-stage">
      {/* 양피지 카드 */}
      <div className="wm-parchment">
        <div className="wm-input-row">
          <input
            ref={inputRef}
            className="wm-input"
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            disabled={disabled}
            placeholder="기억나는 단어를 적으시오..."
            autoFocus
            // 브라우저 자동완성/맞춤법 검사 차단 (치트 방지 + UX)
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {feedback && (
            <div className={`wm-feedback wm-feedback--${feedback.kind}`}>
              {feedback.kind === 'correct' && `✓ ${feedback.word}`}
              {feedback.kind === 'wrong' && `✗ 틀림`}
              {feedback.kind === 'duplicate' && `이미 입력한 단어입니다`}
            </div>
          )}
        </div>

        <div className="wm-correct-list">
          <div className="wm-correct-list__header">
            맞힌 단어 <strong>{correctWords.length}</strong>개
          </div>
          <ul ref={listRef} className="wm-correct-list__items">
            {correctWords.map((w, i) => (
              <li key={i} className="wm-correct-item">
                {w}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}