import { useEffect, useRef } from 'react';

/**
 * requestAnimationFrame 기반 게임 루프를 React 라이프사이클에 맞춰 관리.
 *
 * [책임]
 * - 마운트 시 rAF 시작, 언마운트 시 정지.
 * - deltaTime(초)을 계산해서 callback에 넘겨줌.
 * - running=false면 루프 일시정지 (재시작 시 dt가 튀지 않도록 lastTime 리셋).
 *
 * [왜 훅으로 분리했나]
 * - 게임 로직(BulletDodgeGame)과 React 생명주기를 연결하는 유일한 접점.
 * - 언마운트 시 cancelAnimationFrame 누락은 흔한 메모리 누수의 원인이라
 *   이 훅 안에 가두고 외부에선 실수할 여지를 없앤다.
 *
 * [왜 콜백을 ref로 보관]
 * 콜백이 매 렌더마다 새 함수가 되더라도 rAF 루프는 재시작되지 않아야 한다.
 * effect deps에 callback을 넣으면 매 렌더마다 루프가 끊기고 다시 생성되어
 * 성능과 정확성 모두 손상. ref로 최신 콜백만 참조하는 패턴이 정석.
 */
export function useGameLoop(
  callback: (deltaTimeSec: number) => void,
  running: boolean,
): void {
  const callbackRef = useRef(callback);
  const rafIdRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  // 매 렌더마다 최신 콜백으로 갱신. rAF 루프는 이 ref를 참조.
  callbackRef.current = callback;

  useEffect(() => {
    if (!running) return;

    // 재개 시 dt가 "정지 기간 전체"만큼 튀지 않도록 첫 프레임에서 리셋
    lastTimeRef.current = null;

    const loop = (now: number) => {
      const last = lastTimeRef.current;
      // 첫 프레임: dt=0으로 넘기고 기준 시각만 기록.
      // BulletDodgeGame.tick(0)은 상태를 움직이지 않으므로 안전.
      const dtSec = last === null ? 0 : (now - last) / 1000;
      lastTimeRef.current = now;

      callbackRef.current(dtSec);
      rafIdRef.current = requestAnimationFrame(loop);
    };

    rafIdRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      lastTimeRef.current = null;
    };
  }, [running]);
}