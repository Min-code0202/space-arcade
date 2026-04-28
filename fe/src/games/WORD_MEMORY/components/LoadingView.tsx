/**
 * 게임 시작 신호(START)를 기다리는 동안 보여주는 화면.
 *
 * [존재 이유]
 *   Shell이 LOAD 단계에서 컴포넌트를 미리 마운트해도 단어가 없으면 게임을
 *   시작할 수 없다. 이때 빈 화면이나 깜빡임 대신 "준비 중" 상태를 표시한다.
 */
export function LoadingView() {
  return (
    <div className="wm-loading">
      <div className="wm-loading__spinner" aria-hidden="true" />
      <div className="wm-loading__text">단어를 새기는 중...</div>
    </div>
  );
}
