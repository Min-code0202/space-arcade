import { useState, useCallback, useEffect, useRef } from "react";
import { useGameState } from "./hooks/useGameState.js";
import { useMinigameRanking } from "./hooks/useMinigameRanking.js";
import { GameCanvas } from "./components/GameCanvas.jsx";
import { HUD } from "./components/HUD.jsx";
import { RankingBoard } from "./components/RankingBoard.jsx";
import { MuteToggle } from "./components/hud/MuteToggle.jsx";
import { useToastStore } from "../../store/toastStore.ts";
import {
  useMinigameSync,
  useScheduledFlowStart,
  useServerClock,
} from "../../lib/minigameSync.ts";
import WaitingForOthers from "../../components/WaitingForOthers";

const ERROR_QUEUE = "/user/queue/errors";

// 필수 필드 누락 시 null 반환 — BE가 표준 스키마 보냄을 전제.
function normalizeHexagonStart(raw) {
  if (!raw || typeof raw !== "object") return null;
  const matchId = typeof raw.matchId === "string" ? raw.matchId : null;
  const serverNow = typeof raw.serverNow === "number" ? raw.serverNow : null;
  const scheduledStartAt =
    typeof raw.scheduledStartAt === "number" ? raw.scheduledStartAt : null;
  const seed = typeof raw.seed === "number" ? raw.seed : null;
  if (
    matchId === null ||
    serverNow === null ||
    scheduledStartAt === null ||
    seed === null
  ) {
    return null;
  }
  return { matchId, serverNow, scheduledStartAt, seed };
}

// 통합 플랫폼 모드 전용 컴포넌트 — GameModuleProps 인터페이스 준수.
export default function App({ roomId, myNickname, socket, onEnd }) {
  const nickname = myNickname?.trim() || "Me";
  const { state, onStateChange } = useGameState();
  const [fallbackSeed] = useState(
    () => Math.floor(Math.random() * 1_000_000) + 1,
  );
  const [liveRanking, setLiveRanking] = useState(null);
  const liveRankingRef = useRef(null);
  useEffect(() => {
    liveRankingRef.current = liveRanking;
  }, [liveRanking]);
  const [engine, setEngine] = useState(null);
  const endSentRef = useRef(false);

  // 공용 START/READY 라이프사이클: buffer consume + 구독 + READY publish.
  const matchInfoFromSync = useMinigameSync({
    startEvent: "IN_THE_HEXAGON_START",
    socket,
    roomId,
    normalize: normalizeHexagonStart,
    extraEvents: {
      IN_THE_HEXAGON_RANKING_UPDATE: (payload) => setLiveRanking(payload),
    },
  });

  // DEV: 소켓이 없으면 BE의 IN_THE_HEXAGON_START 응답이 없으므로 mock matchInfo 주입.
  const [devMatchInfo, setDevMatchInfo] = useState(null);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-hexagon",
      serverNow: now,
      scheduledStartAt: now + 2000,
      seed: 12345,
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const matchInfo = matchInfoFromSync ?? devMatchInfo;
  const seed = matchInfo?.seed ?? fallbackSeed;

  // 새로고침 재합류 — 점수 보존 키.
  const persistKey = matchInfo
    ? `hexagon:score:${matchInfo.scheduledStartAt}`
    : null;

  // 게임 자체 최종 결과 표시 — handleFinish 시점에 set, 7초 후 onEnd.
  const [finalResult, setFinalResult] = useState(null);

  // 에러 채널
  useEffect(() => {
    if (!socket || !roomId) return;
    const pushToast = useToastStore.getState().push;
    const onError = (message) => {
      try {
        const env = JSON.parse(message.body);
        const code = env?.payload?.code ?? env?.code ?? "UNKNOWN";
        const msg = env?.payload?.message ?? env?.message ?? "알 수 없는 오류";
        pushToast("error", `[${code}] ${msg}`);
        console.error(`[IN_THE_HEXAGON] server error ${code}: ${msg}`);
      } catch {
        // ignore
      }
    };
    const subError = socket.subscribe(ERROR_QUEUE, onError);
    return () => subError.unsubscribe();
  }, [socket, roomId]);

  // 실시간 점수 브로드캐스트 — 1Hz throttle (PLAGUE/BLOSSOM 패턴 일치).
  // state.elapsedMs deps로 두면 100ms 주기 publish 폭주 → ref + setInterval(1s)로 일원화.
  const pendingScoreRef = useRef(null);
  const lastSentScoreRef = useRef(null);
  useEffect(() => {
    if (state.elapsedMs <= 0 || state.victoryActive) return;
    pendingScoreRef.current = { score: state.coinScore, combo: state.combo };
  }, [state.elapsedMs, state.coinScore, state.combo, state.victoryActive]);

  // 점수 변경 시 localStorage 보존 — 새로고침 재합류 시 engine.init()에서 복원용.
  useEffect(() => {
    if (!persistKey) return;
    if (state.victoryActive || finalResult) {
      try {
        localStorage.removeItem(persistKey);
      } catch {
        // silent
      }
      return;
    }
    if (state.coinScore > 0) {
      try {
        localStorage.setItem(
          persistKey,
          JSON.stringify({
            coinScore: state.coinScore,
            missCount: state.missCount,
            combo: state.combo,
          }),
        );
      } catch {
        // silent
      }
    }
  }, [persistKey, state.coinScore, state.missCount, state.combo, state.victoryActive, finalResult]);

  useEffect(() => {
    if (!socket || !roomId) return;
    // 새 매치 시작 시 이전 dedup 상태 초기화 — 안 그러면 라운드 간 마지막 점수와 같은 값이 skip됨.
    pendingScoreRef.current = null;
    lastSentScoreRef.current = null;
    const interval = window.setInterval(() => {
      const pending = pendingScoreRef.current;
      if (!pending || !socket.connected) return;
      const last = lastSentScoreRef.current;
      if (last && last.score === pending.score && last.combo === pending.combo) return;
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: "IN_THE_HEXAGON_SCORE_UPDATE",
          payload: { ...pending, sentAt: new Date().toISOString() },
        }),
      });
      lastSentScoreRef.current = pending;
    }, 1000);
    return () => window.clearInterval(interval);
  }, [socket, roomId]);

  const handleFinish = useCallback(
    (payload) => {
      if (endSentRef.current) return;
      endSentRef.current = true;

      // raw coinScore 그대로 전송 — BE가 sort + rank 매기고 N-rank+1로 변환해서 적재.
      const rawScore = payload?.coinScore ?? payload?.score ?? 0;

      socket?.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: "IN_THE_HEXAGON_END_MINIGAME",
          payload: { score: rawScore },
        }),
      });

      // 최종 결과 보드 노출 — 7초 후 onEnd가 발화되어 GamePage가 loading phase로 진입.
      // ranking은 가장 최근 BE broadcast(IN_THE_HEXAGON_RANKING_UPDATE) 기준.
      // 솔로/빠른 종료로 ranking이 비었으면 본인 entry로 채워 fallback.
      const fromServer = liveRankingRef.current?.participants;
      const rankings =
        fromServer && fromServer.length > 0
          ? fromServer
          : [{ nickname, rank: 1, score: rawScore }];
      setFinalResult({ rankings, myScore: rawScore });
    },
    [socket, roomId, nickname],
  );

  // FinalResultBoard 7초 표시 후 GamePage에 onEnd 알림 — finalRanking 안 넘기고 score만.
  // GamePage는 minigame-result phase 거치지 않고 바로 loading phase로 → BE의
  // GAME_INTERMEDIATE_RANK / GAME_END 도착 시 다음 화면 전환.
  const handleFinalBoardComplete = useCallback(() => {
    if (!finalResult) return;
    onEnd?.(finalResult.myScore);
  }, [finalResult, onEnd]);

  const { ranking } = useMinigameRanking({
    currentScore: state.coinScore,
    nickname,
    liveRanking,
  });

  // scheduledStartAt까지 대기 — 도달 후 GameCanvas mount.
  const flowStarted = useScheduledFlowStart(matchInfo);

  // BE serverNow 기반 wall-clock 보정.
  const { getServerTime } = useServerClock(matchInfo);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#05080a",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        containerType: "size",
      }}
    >
      <div
        style={{
          position: "relative",
          aspectRatio: "16 / 9",
          width: "min(100cqw, calc(100cqh * 16 / 9))",
          height: "min(100cqh, calc(100cqw * 9 / 16))",
          overflow: "hidden",
          boxShadow: "0 0 40px rgba(0,0,0,0.7)",
        }}
      >
        {!flowStarted ? (
          <WaitingForOthers />
        ) : finalResult ? (
          <FinalResultBoard
            rankings={finalResult.rankings}
            myNickname={nickname}
            onComplete={handleFinalBoardComplete}
          />
        ) : (
          <>
            <GameCanvas
              seed={seed}
              roomId={roomId ?? "room_local"}
              userId={nickname}
              onStateChange={onStateChange}
              onFinish={handleFinish}
              onEngineReady={setEngine}
              scheduledStartAtMs={matchInfo?.scheduledStartAt}
              persistKey={persistKey}
              getServerTime={getServerTime}
            />
            <HUD
              elapsedMs={state.elapsedMs}
              combo={state.combo}
              coinScore={state.coinScore}
              missCount={state.missCount}
              closeCallCount={state.closeCallCount}
              phase={state.phase}
              phaseChanged={state.phaseChanged}
              phaseUpcoming={state.phaseUpcoming}
              paused={state.paused}
              milestoneEvent={state.milestoneEvent}
              finaleActive={state.finaleActive}
              victoryActive={state.victoryActive}
              dashCooldown={state.dashCooldown}
              dashMax={state.dashMax}
              boosting={state.boosting}
              phaseClearEvent={state.phaseClearEvent}
              countdown={state.countdown}
            />
            <RankingBoard ranking={ranking} />
            <MuteToggle
              soundManager={engine?.sound}
              audioManager={engine?.audio}
            />
          </>
        )}
      </div>
    </div>
  );
}

/**
 * 게임 자체 최종 결과 보드 — HEXAGON 톤(딥 스페이스 + 시안 네온, Cinzel 폰트).
 * 로컬 게임 종료 시점에 7초간 노출, 이후 onComplete → fe Shell의 onEnd 호출.
 */
function FinalResultBoard({ rankings, myNickname, onComplete }) {
  const HOLD_MS = 7000;
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(HOLD_MS / 1000));
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const completedAt = Date.now() + HOLD_MS;
    const tick = setInterval(() => {
      const remain = Math.max(0, completedAt - Date.now());
      setSecondsLeft(Math.ceil(remain / 1000));
    }, 250);
    const timer = setTimeout(() => onCompleteRef.current?.(), HOLD_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(timer);
    };
  }, []);

  const myRow = rankings.find((r) => r.nickname === myNickname);
  const myRank = myRow?.rank ?? null;
  const myScore = myRow?.score ?? 0;
  // TOP 5 + 본인 (본인이 6등 이상이면 별도 row 추가) — LiveRanking과 통일.
  const meInTop5 = myRank !== null && myRank <= 5;
  const displayed = meInTop5 || myRow == null
    ? rankings.slice(0, 5)
    : [...rankings.slice(0, 5), myRow];

  return (
    <div style={STAGE_STYLE}>
      <div style={BG_STYLE} />
      <div style={PANEL_STYLE}>
        <div style={EYEBROW_STYLE}>◆ 헥사곤 차원 클리어 ◆</div>
        <h1 style={TITLE_STYLE}>최종 랭킹</h1>
        <div style={DIVIDER_STYLE} />
        {myRank !== null ? (
          <div style={SELF_BOX_STYLE}>
            <span style={SELF_RANK_STYLE}>{myRank}위</span>
            <span style={SELF_SCORE_STYLE}>{myScore.toLocaleString()}점</span>
          </div>
        ) : null}
        <ol style={LIST_STYLE}>
          {displayed.map((r, i) => {
            const isMe = r.nickname === myNickname;
            return (
              <li
                key={`${r.nickname}-${i}`}
                style={isMe ? ROW_ME_STYLE : ROW_STYLE}
              >
                <span style={ROW_RANK_STYLE}>{r.rank}</span>
                <span style={ROW_NAME_STYLE}>{r.nickname}</span>
                <span style={ROW_SCORE_STYLE}>
                  {(r.score ?? 0).toLocaleString()}
                </span>
              </li>
            );
          })}
        </ol>
        <div style={FOOTER_STYLE}>
          <span style={COUNT_NUM_STYLE}>{secondsLeft}</span>
          <span style={COUNT_UNIT_STYLE}>누적 점수 산출 중...</span>
        </div>
      </div>
    </div>
  );
}

const STAGE_STYLE = {
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontFamily: "'Cinzel', 'Malgun Gothic', '맑은 고딕', sans-serif",
  color: "#cfe0ff",
  overflow: "hidden",
};
const BG_STYLE = {
  position: "absolute",
  inset: 0,
  background:
    "radial-gradient(ellipse at 30% 20%, rgba(80, 140, 220, 0.18) 0%, transparent 50%), " +
    "radial-gradient(ellipse at 70% 80%, rgba(140, 80, 220, 0.16) 0%, transparent 50%), " +
    "linear-gradient(180deg, #060a18 0%, #02040c 100%)",
};
const PANEL_STYLE = {
  position: "relative",
  zIndex: 1,
  maxWidth: "60cqw",
  minWidth: "44cqw",
  padding: "2.6cqw 4cqw 2cqw",
  background: "rgba(5,8,14,0.85)",
  border: "2px solid rgba(140,200,255,0.55)",
  borderRadius: "6px",
  boxShadow:
    "0 0 0 1px rgba(140,200,255,0.18), " +
    "0 0 32px rgba(140,200,255,0.22), " +
    "0 14px 42px rgba(0,0,0,0.7), " +
    "inset 0 0 60px rgba(140,200,255,0.04)",
  textAlign: "center",
  animation: "wm-intro-rise 0.5s ease-out",
};
const EYEBROW_STYLE = {
  fontSize: "1.1cqw",
  letterSpacing: "0.5cqw",
  color: "#a9e0ff",
  textTransform: "uppercase",
  marginBottom: "1cqw",
  fontWeight: 700,
};
const TITLE_STYLE = {
  fontSize: "3.8cqw",
  fontWeight: 800,
  color: "#cfe0ff",
  margin: "0 0 1.2cqw",
  letterSpacing: "0.4cqw",
  textShadow:
    "0 0 12px rgba(140,200,255,0.55), " + "0 0 24px rgba(140,200,255,0.3)",
};
const DIVIDER_STYLE = {
  width: "70%",
  height: "1px",
  margin: "0 auto 1.6cqw",
  background:
    "linear-gradient(to right, transparent 0%, rgba(140,200,255,0.55) 50%, transparent 100%)",
};
const SELF_BOX_STYLE = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: "0.4cqw",
  marginBottom: "1.4cqw",
};
const SELF_RANK_STYLE = {
  fontSize: "3cqw",
  fontWeight: 800,
  color: "#a9e0ff",
  letterSpacing: "0.2cqw",
  textShadow: "0 0 14px rgba(140,200,255,0.6)",
};
const SELF_SCORE_STYLE = {
  fontSize: "1.4cqw",
  color: "#9fb4d2",
  letterSpacing: "0.15cqw",
};
const LIST_STYLE = {
  listStyle: "none",
  padding: 0,
  margin: "0 0 1.6cqw",
  display: "flex",
  flexDirection: "column",
  gap: "0.5cqw",
};
const ROW_STYLE = {
  display: "grid",
  gridTemplateColumns: "3cqw 1fr auto",
  alignItems: "center",
  gap: "1.2cqw",
  padding: "0.6cqw 1cqw",
  border: "1px solid rgba(140,200,255,0.18)",
  borderRadius: "4px",
  background: "rgba(20,28,48,0.6)",
  fontSize: "1.4cqw",
  color: "#cfe0ff",
  fontVariantNumeric: "tabular-nums",
};
const ROW_ME_STYLE = {
  ...ROW_STYLE,
  borderColor: "rgba(140,200,255,0.7)",
  background: "rgba(140,200,255,0.12)",
  boxShadow: "inset 0 0 16px rgba(140,200,255,0.18)",
};
const ROW_RANK_STYLE = {
  textAlign: "right",
  fontWeight: 800,
  color: "#a9e0ff",
};
const ROW_NAME_STYLE = {
  textAlign: "left",
  fontWeight: 600,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};
const ROW_SCORE_STYLE = {
  color: "#9fb4d2",
  fontFamily: "'DotGothic16', monospace",
};
const FOOTER_STYLE = {
  borderTop: "1px dashed rgba(140,200,255,0.4)",
  paddingTop: "1.2cqw",
  display: "flex",
  alignItems: "baseline",
  justifyContent: "center",
  gap: "0.6cqw",
};
const COUNT_NUM_STYLE = {
  fontSize: "2.8cqw",
  fontWeight: 800,
  color: "#a9e0ff",
  fontFamily: "'DotGothic16', monospace",
  fontVariantNumeric: "tabular-nums",
  textShadow: "0 0 12px rgba(140,200,255,0.6)",
};
const COUNT_UNIT_STYLE = {
  fontSize: "1.3cqw",
  color: "#8ea9c8",
  letterSpacing: "0.25cqw",
};
