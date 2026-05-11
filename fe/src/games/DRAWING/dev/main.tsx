import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Client, IMessage, StompSubscription } from "@stomp/stompjs";
import DrawingShellAdapter from "../ShellAdapter";
import type { GameModuleProps } from "../../../types/game";
import { PROMPT_POOL, KO } from "../game/data/classes";

/**
 * DRAWING 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   fe/에서 `npm run dev` 켠 후
 *   http://localhost:5173/src/games/DRAWING/dev/
 *
 * [범위]
 *   mock socket이 BE의 라운드 진행 시뮬레이션:
 *     - mount 후 1초: DRAWING_START round 1 dispatch
 *     - 20초 후: DRAWING_ROUND_CLOSE
 *     - DRAWING_SUBMIT 받으면 1초 후 DRAWING_ROUND_RANK (봇 4명 + 내 점수)
 *     - 5초 후: 다음 라운드 START (총 5라운드)
 *     - 마지막 RANK 후: DRAWING_END dispatch
 *
 * [GO 시간]
 *   ?fast=1 쿼리로 GO_SEQUENCE 스킵 (즉시 그리기 시작). 기본은 BE와 동일하게 4초 인트로.
 */

const params = new URLSearchParams(location.search);
const FAST = params.has("fast");

const TOTAL_ROUNDS = 5;
const ROUND_SECONDS = 20;
const GO_SECONDS = FAST ? 0 : 4;
const ROUND_RESULT_HOLD_MS = 5000;
const SUBMIT_GRACE_MS = 1000;

// 봇 4명 — 라운드별 랜덤 점수 (0~100). 누적은 자체 계산.
const BOTS = [
  { nickname: "고양이좋아", totalScore: 0 },
  { nickname: "AI보다잘그림", totalScore: 0 },
  { nickname: "초보화가", totalScore: 0 },
  { nickname: "발그림", totalScore: 0 },
];

const ROOM_TOPIC = "/topic/room/dev-room";

type Handler = (m: IMessage) => void;
const handlersByDest: Map<string, Set<Handler>> = new Map();
let subId = 0;

const dispatch = (dest: string, eventType: string, payload: unknown) => {
  const env = { eventType, payload };
  const body = JSON.stringify(env);
  const handlers = handlersByDest.get(dest);
  if (!handlers) return;
  handlers.forEach((h) => h({ body } as IMessage));
};

let mySubmittedRound = -1;

const startRound = (roundNumber: number, allTargets: string[]) => {
  const now = Date.now();
  const playStartsAt = now + GO_SECONDS * 1000;
  const playEndsAt = playStartsAt + ROUND_SECONDS * 1000;
  dispatch(ROOM_TOPIC, "DRAWING_START", {
    matchId: "dev-match",
    serverNow: now,
    scheduledStartAt: now,
    playStartsAtEpochMs: playStartsAt,
    playEndsAtEpochMs: playEndsAt,
    durationSeconds: ROUND_SECONDS,
    roundNumber,
    totalRounds: TOTAL_ROUNDS,
    target: allTargets[roundNumber - 1],
  });

  // 라운드 종료 신호 — playEndsAt 도달 시
  window.setTimeout(() => {
    dispatch(ROOM_TOPIC, "DRAWING_ROUND_CLOSE", {
      roundNumber,
      playEndsAtEpochMs: playEndsAt,
    });
  }, playEndsAt - now);
};

// 5개 키워드 미리 뽑기 (BE도 게임 시작 시 한 번에 추첨하는 패턴 미러).
const allTargets: string[] = (() => {
  const shuffled = [...PROMPT_POOL].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, TOTAL_ROUNDS);
})();
console.log(
  "[DRAWING DEV] 라운드별 키워드 (mock):",
  allTargets.map((t, i) => `R${i + 1} ${KO[t] ?? t}`).join(" / "),
);

let currentRound = 0;
let lastRoundLeaderboard: Array<{
  nickname: string;
  rank: number;
  roundScore: number;
  totalScore: number;
}> = [];

const onSubmitReceived = (publishedRound: number, publishedScore: number) => {
  // 중복 SUBMIT 무시
  if (mySubmittedRound === publishedRound) return;
  mySubmittedRound = publishedRound;

  // 봇 점수 무작위 0~100. 키워드 난이도에 따라 다르게 + 약간의 분산
  const botRoundScores = BOTS.map(() => Math.floor(20 + Math.random() * 75));
  // 누적 갱신
  botRoundScores.forEach((sc, i) => {
    BOTS[i].totalScore += sc;
  });

  // 1초 후 ROUND_RANK broadcast (BE의 grace 흉내)
  window.setTimeout(() => {
    // 내 누적 점수 트래킹 — 직전 라운드까지 합산 + 이번 점수
    const myEntry = {
      nickname: "dev",
      roundScore: publishedScore,
      // 누적: 직전 라운드 lastLeaderboard에서 내 totalScore 가져와 +
      totalScore:
        (lastRoundLeaderboard.find((e) => e.nickname === "dev")?.totalScore ?? 0) +
        publishedScore,
    };
    const botEntries = BOTS.map((b, i) => ({
      nickname: b.nickname,
      roundScore: botRoundScores[i],
      totalScore: b.totalScore,
    }));
    // 1224 ranking
    const all = [myEntry, ...botEntries]
      .sort((a, b) => b.totalScore - a.totalScore)
      .map((e, i, arr) => {
        // 동점 보정: 같은 점수면 같은 rank
        let rank = i + 1;
        if (i > 0 && arr[i - 1].totalScore === e.totalScore) {
          // 이전과 같은 점수 → 이전 rank 동일 (이전 row를 다시 찾아야 함)
          rank = (e as any)._rank ?? rank;
        }
        (e as any)._rank = rank;
        return { ...e, rank };
      });

    lastRoundLeaderboard = all.map(({ nickname, rank, roundScore, totalScore }) => ({
      nickname,
      rank,
      roundScore,
      totalScore,
    }));

    dispatch(ROOM_TOPIC, "DRAWING_ROUND_RANK", {
      roundNumber: publishedRound,
      leaderboard: lastRoundLeaderboard,
    });

    // 다음 라운드 또는 END
    if (publishedRound < TOTAL_ROUNDS) {
      window.setTimeout(() => {
        currentRound = publishedRound + 1;
        startRound(currentRound, allTargets);
      }, ROUND_RESULT_HOLD_MS);
    } else {
      // 마지막 라운드 → DRAWING_END
      dispatch(ROOM_TOPIC, "DRAWING_END", {
        leaderboard: lastRoundLeaderboard,
      });
    }
  }, SUBMIT_GRACE_MS);
};

const mockSocket = {
  connected: true,
  publish: ({ destination, body }: { destination: string; body: string }) => {
    console.log("[DRAWING DEV publish]", destination, body);
    try {
      const env = JSON.parse(body) as {
        eventType?: string;
        payload?: { roundNumber?: number; score?: number };
      };
      if (env.eventType === "DRAWING_SUBMIT") {
        const rn = env.payload?.roundNumber ?? 0;
        const sc = env.payload?.score ?? 0;
        onSubmitReceived(rn, sc);
      }
    } catch {
      /* ignore */
    }
  },
  subscribe: (destination: string, callback: (msg: IMessage) => void): StompSubscription => {
    let set = handlersByDest.get(destination);
    if (!set) {
      set = new Set();
      handlersByDest.set(destination, set);
    }
    set.add(callback);
    const id = `dev-sub-${++subId}`;
    return {
      id,
      unsubscribe: () => {
        set!.delete(callback);
      },
    } as StompSubscription;
  },
  activate: () => {},
  deactivate: () => Promise.resolve(),
} as unknown as Client;

// 1초 후 라운드 1 시작 — 컴포넌트가 useMinigameSync subscribe 마치도록.
window.setTimeout(() => {
  currentRound = 1;
  startRound(currentRound, allTargets);
}, 1000);

const mockProps: GameModuleProps = {
  config: {},
  timer: { durationSeconds: 0, serverNow: "", serverStartedAt: "" },
  players: [{ nickname: "dev" }],
  myNickname: "dev",
  liveRanking: [],
  socket: mockSocket,
  onEnd: (score, finalRanking) => {
    console.log("[DRAWING DEV] onEnd", { score, finalRanking });
    alert(`게임 종료! 최종 점수: ${score}`);
  },
};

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
  background: "#fff5f7",
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MemoryRouter initialEntries={["/rooms/dev-room/game"]}>
      <div style={pageStyle}>
        <div style={stageStyle}>
          {/* Routes/Route 안에 둬야 ShellAdapter의 useParams가 동작 (roomId="dev-room"). */}
          <Routes>
            <Route
              path="/rooms/:roomId/game"
              element={<DrawingShellAdapter {...mockProps} />}
            />
          </Routes>
        </div>
      </div>
    </MemoryRouter>
  </StrictMode>,
);
