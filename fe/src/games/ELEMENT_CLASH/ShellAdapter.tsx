import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import ElementClashApp from "./ElementClashApp";
import "./element-clash.css";

const DESIGN_WIDTH = 1280;
const DESIGN_HEIGHT = 720;

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * 16:9 비율 보장 패턴 (BUBBLE_BOOM과 동일):
 *   - 1280×720 design 박스를 만들어 모든 자식 px 사이즈를 그 기준으로 작성
 *   - 부모(GamePage가 만든 16:9 박스) 사이즈에 맞춰 transform: scale로 fit
 *   - 어느 화면에서도 보드/HUD/사이드바 비율이 동일하게 유지됨
 *
 * 레이아웃:
 *   wrapper (부모 100%, overflow hidden)
 *     └── .element-clash-root (1280×720 design, 자체 배경 + 비네팅 ::after)
 *         └── ElementClashApp
 */
export default function ElementClashShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      // 부모는 GamePage가 16:9로 잡아주지만 작은 화면에선 design size보다 작을 수 있음.
      // min(W비율, H비율)로 fit, max 1로 cap (확대 안 함 — 디자인 의도 보존).
      setScale(Math.min(w / DESIGN_WIDTH, h / DESIGN_HEIGHT, 1));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={wrapperRef}
      onDragStart={(e) => e.preventDefault()}
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        className="element-clash-root"
        style={{
          width: `${DESIGN_WIDTH}px`,
          height: `${DESIGN_HEIGHT}px`,
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: `translate(-50%, -50%) scale(${scale})`,
          transformOrigin: "center center",
          overflow: "hidden",
        }}
      >
        <ElementClashApp
          roomId={roomId ?? ""}
          myNickname={props.myNickname}
          socket={props.socket}
          onEnd={props.onEnd}
        />
      </div>
    </div>
  );
}
