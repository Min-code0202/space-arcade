import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import type { Client } from "@stomp/stompjs";
import MirrorTypingShellAdapter from "../ShellAdapter";
import type { GameModuleProps } from "../../../types/game";
import "../../../index.css";

/**
 * MIRROR_TYPING 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   fe/에서 `npm run dev` 켠 후
 *   http://localhost:5173/src/games/MIRROR_TYPING/dev/
 *
 * [범위]
 *   로그인/방생성/소켓 우회. mock socket(connected=false)을 넘기면
 *   MirrorTypingGame의 DEV fallback이 mock matchInfo를 주입 → 2초 후 인트로 → 게임.
 *   publish/subscribe는 no-op이고, 송신은 socket.connected=false 가드에 막힘.
 *
 * [범위 밖]
 *   이 dev/ 폴더는 production 번들에 포함되지 않는다 (vite는 fe/index.html만 entry로 사용).
 *   게임 코드(MirrorTypingGame.tsx, game/, 컴포넌트 등) 수정은 dev/prod 양쪽에 그대로 반영된다.
 */

const mockSocket = {
  connected: false,
  publish: () => {},
  subscribe: () => ({ unsubscribe: () => {}, id: "" }),
  activate: () => {},
  deactivate: () => Promise.resolve(),
} as unknown as Client;

const mockProps: GameModuleProps = {
  config: {},
  timer: { durationSeconds: 0, serverNow: "", serverStartedAt: "" },
  players: [{ nickname: "dev" }],
  myNickname: "dev",
  liveRanking: [],
  socket: mockSocket,
  onEnd: (score, finalRanking) => {
    console.log("[DEV] onEnd", { score, finalRanking });
  },
};

// GamePage가 production에서 제공하는 16:9 박스를 dev에서도 동일하게 재현.
// (mirror-typing.css의 1280×720 디자인 박스가 이 박스 안에서 scale fit)
const stageStyle: React.CSSProperties = {
  position: "relative",
  width: "min(calc(100vw - 48px), 1280px, calc((100vh - 48px) * 16 / 9))",
  aspectRatio: "16 / 9",
  overflow: "hidden",
  margin: "auto",
};

const pageStyle: React.CSSProperties = {
  width: "100vw",
  height: "100vh",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "#000",
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MemoryRouter initialEntries={["/"]}>
      <div style={pageStyle}>
        <div style={stageStyle}>
          <MirrorTypingShellAdapter {...mockProps} />
        </div>
      </div>
    </MemoryRouter>
  </StrictMode>,
);
