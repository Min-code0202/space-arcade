import { useEffect, useRef, useState } from 'react';

/**
 * 단어판 캡처 시도를 감지하면 일정 시간 단어를 가리는 훅.
 *
 * [한계]
 *   브라우저는 OS 수준 캡처를 100% 막을 수 없다. 다음만 잡힘:
 *     1) PrintScreen 키 (브라우저 keydown 이벤트로 감지)
 *     2) 윈도우 blur (Win+Shift+S Snipping Tool 활성화 시 포커스 이탈로 트리거됨)
 *     3) 탭 전환 / 백그라운드 (visibilitychange)
 *   외부 캡처 프로그램(ShareX, Snagit 등)이나 다른 디바이스 카메라는 못 막음.
 *
 * [동작]
 *   - PrintScreen 감지: 1.5초간 블라인드 + 클립보드 비우기 시도
 *     (PrintScreen이 클립보드에 이미지 넣는 OS 동작을 무력화 시도)
 *   - blur / hidden: 포커스 돌아올 때까지 블라인드 유지
 */
export function useScreenCaptureGuard(active: boolean): boolean {
  const [blocked, setBlocked] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) return;

    const clearTransient = () => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };

    const blockTransient = (durationMs = 1500, clearClipboard = false) => {
      setBlocked(true);
      // PrintScreen이 OS에서 클립보드에 이미지를 넣었을 가능성 → 즉시 비워서 무력화 시도.
      // 브라우저/권한 이슈로 실패할 수 있어 silent.
      if (clearClipboard && navigator.clipboard) {
        navigator.clipboard.writeText('').catch(() => { /* ignore */ });
      }
      clearTransient();
      timeoutRef.current = window.setTimeout(() => setBlocked(false), durationMs);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        e.preventDefault();
        blockTransient(1500, true);
      }
    };

    // 윈도우 blur — Win+Shift+S, Alt+Tab으로 캡처 도구 호출 시 트리거됨.
    const onBlur = () => {
      clearTransient();
      setBlocked(true);
    };
    const onFocus = () => {
      clearTransient();
      setBlocked(false);
    };

    // 탭 백그라운드 → 화면이 살아있으니 캡처 가능. 가림.
    const onVisibilityChange = () => {
      clearTransient();
      setBlocked(document.hidden);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTransient();
    };
  }, [active]);

  return blocked;
}
