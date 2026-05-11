import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import type { Client } from "@stomp/stompjs";
import DrawingShellAdapter from "../ShellAdapter";
import type { GameModuleProps } from "../../../types/game";

/**
 * DRAWING 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   fe/에서 `npm run dev` 켠 후
 *   http://localhost:5173/src/games/DRAWING/dev/
 *
 * [범위]
 *   - fe Shell(login/방생성) 우회. STOMP 없음.
 *   - DRAWING은 BE 연동이 READY/START/END만이라 mock socket(connected:false) + mock 랭킹으로 충분.
 *   - 모델 로딩 → 라운드 진행 → 결과 화면 → 누적 랭킹 노출까지 전부 dev에서 검증 가능.
 */

const mockSocket = {
  connected: false,
  publish: () => {},
  subscribe: () => ({ unsubscribe: () => {}, id: "" }),
  activate: () => {},
  deactivate: () => Promise.resolve(),
} as unknown as Client;

// 결과 화면 랭킹창에 노출될 가짜 다른 플레이어들.
// 누적 점수(0~300)는 적당히 분포시켜 내가 어디 위치하는지 시각화.
const mockProps: GameModuleProps = {
  config: {},
  timer: { durationSeconds: 0, serverNow: "", serverStartedAt: "" },
  players: [{ nickname: "dev" }],
  myNickname: "dev",
  liveRanking: [
    { nickname: "고양이좋아", score: 245, rank: 1 },
    { nickname: "AI보다잘그림", score: 220, rank: 2 },
    { nickname: "dev", score: 0, rank: 3 }, // 내 누적은 라운드 진행하며 채워짐 — dev에선 정적
    { nickname: "초보화가", score: 120, rank: 4 },
    { nickname: "발그림", score: 60, rank: 5 },
  ],
  socket: mockSocket,
  onEnd: (score, finalRanking) => {
    console.log("[DRAWING DEV] onEnd", { score, finalRanking });
    alert(`게임 종료! 점수: ${score}`);
  },
};

// GamePage가 production에서 제공하는 16:9 박스를 dev에서도 동일하게 재현.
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
          <DrawingShellAdapter {...mockProps} />
        </div>
      </div>
    </MemoryRouter>
  </StrictMode>,
);
