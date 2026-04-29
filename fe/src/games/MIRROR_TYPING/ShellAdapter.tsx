import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import { MirrorTypingGame } from "./MirrorTypingGame";
import "./mirror-typing.css";

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 * - GameModuleProps → MirrorTypingGame이 필요한 props로 변환
 * - roomId는 react-router의 useParams로 추출
 * - .mirror-typing-game 클래스로 CSS 스코프 격리
 *
 * 16:9 프레임은 GamePage가 부모로 제공한다.
 * 이 어댑터는 부모 폭에 맞춰 1280×720 디자인 박스를 transform: scale로 가둔다.
 */
export default function MirrorTypingShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    const update = () => {
      // 1280×720 native 크기를 절대 초과하지 않도록 cap. 큰 화면에선 native 크기로 letterbox.
      const scale = Math.min(parent.clientWidth / 1280, parent.clientHeight / 720, 1);
      el.style.setProperty("--game-scale", String(scale));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="mirror-typing-game">
      <MirrorTypingGame
        roomId={roomId ?? ""}
        myNickname={props.myNickname}
        socket={props.socket}
        onEnd={props.onEnd}
      />
    </div>
  );
}
