import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Client } from "@stomp/stompjs";
import { DrawingCanvas, type DrawingCanvasHandle, type DrawingTool } from "./game/components/DrawingCanvas";
import { Toolbar } from "./game/components/Toolbar";
import { RoundHud } from "./game/components/RoundHud";
import { AIThinkingPanel } from "./game/components/AIThinkingPanel";
import { RoundResultView } from "./game/components/RoundResultView";
import { FinalView } from "./game/components/FinalView";
import { TutorialView } from "./game/components/TutorialView";
import { MuteToggle } from "./game/components/MuteToggle";
import { useDrawingModel } from "./game/hooks/useDrawingModel";
import { useDrawingGame } from "./game/hooks/useDrawingGame";
import { useBgm } from "./game/hooks/useBgm";
import type {
  DrawingEndPayload,
  DrawingRoundClosePayload,
  DrawingRoundRankPayload,
  DrawingStartPayload,
  LiveParticipant,
} from "./game/types";
import { KO } from "./game/data/classes";
import { fireSmallBurst } from "./game/utils/confetti";
import { DRAWING_MODEL_BASE, DRAWING_SOUNDS } from "./assets";
import "./drawing.css";

interface Props {
  socket: Client;
  roomId: string;
  myNickname: string;
  /** BE의 DRAWING_START (각 라운드) — ShellAdapter가 useMinigameSync로 수신 */
  matchInfo: DrawingStartPayload | null;
  roundClose: DrawingRoundClosePayload | null;
  roundRank: DrawingRoundRankPayload | null;
  endData: DrawingEndPayload | null;
  // onEnd는 받지 않음 — PLAGUE_APOTHECARY/MZ_TYPING 패턴. 화면 전환은 BE 주도.
}

// 컨셉 A 레이아웃: 1280×720 안 — 캔버스 좌측 720×460, 우측 AI 패널 320×460.
const CANVAS_W = 720;
const CANVAS_H = 460;
const AI_PANEL_W = 320;
/** stroke 종료 후 이만큼 안 그리면 실시간 predict 실행 */
const PREDICT_DEBOUNCE_MS = 400;

export function DrawingGame({
  socket,
  roomId,
  myNickname,
  matchInfo,
  roundClose,
  roundRank,
  endData,
}: Props) {
  const canvasHandleRef = useRef<DrawingCanvasHandle>(null);
  const canvasActionsRef = useRef<{ undo: () => void; redo: () => void; clear: () => void } | null>(null);
  const [tool, setTool] = useState<DrawingTool>("pencil");
  const [thickness, setThickness] = useState(12);
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  const [showGuide, setShowGuide] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(12);
  // 첫 진입 시만 노출되는 튜토리얼 카드. BE GO_SEQUENCE_SECONDS와 동일 7초.
  // 이 동안 TF.js 모델 다운로드가 백그라운드로 진행 — 사용자에게 로딩 렉을 가림.
  const [showTutorial, setShowTutorial] = useState(true);

  const { state: modelState, predict } = useDrawingModel(DRAWING_MODEL_BASE);
  const { muted, toggleMute } = useBgm({ src: DRAWING_SOUNDS.bgm, volume: 0.35 });

  // 라운드 종료 → 점수 publish.
  const handleSubmitScore = useCallback(
    (roundNumber: number, score: number) => {
      if (!socket?.connected || !roomId) return;
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: "DRAWING_SUBMIT",
          payload: { roundNumber, score },
        }),
      });
    },
    [socket, roomId],
  );

  // 모든 라운드 종료 시점 — 별도 처리 없음.
  // FinalView는 BE의 endData.leaderboard로 렌더, onEnd 호출 X (PLAGUE_APOTHECARY 패턴).
  // 화면 전환은 BE의 GAME_INTERMEDIATE_RANK 도착 시 셸이 GameModule을 unmount하며 자동 처리.
  const handleGameOver = useCallback(() => {
    /* no-op — useDrawingGame이 final phase 자체적으로 전환 */
  }, []);

  const game = useDrawingGame({
    matchInfo,
    roundClose,
    roundRank,
    endData,
    onSubmitScore: handleSubmitScore,
    onGameOver: handleGameOver,
    ready: modelState.kind === "ready",
  });

  // 새 라운드 진입 시 캔버스 리셋 + 가이드 다시 표시.
  const lastRoundIdx = useRef(-1);
  const confettiFiredRoundRef = useRef(-1);
  useEffect(() => {
    if (game.phase.kind !== "round") return;
    if (lastRoundIdx.current === game.phase.index) return;
    lastRoundIdx.current = game.phase.index;
    canvasHandleRef.current?.reset();
    setShowGuide(true);
  }, [game.phase]);

  // 80% 처음 도달 라운드에 1회 작은 색종이.
  useEffect(() => {
    if (game.phase.kind !== "round") return;
    if (game.maxProb < 0.8) return;
    if (confettiFiredRoundRef.current === game.phase.index) return;
    confettiFiredRoundRef.current = game.phase.index;
    fireSmallBurst();
  }, [game.maxProb, game.phase]);

  // 라운드 카운트다운 — matchInfo의 playStartsAt/playEndsAt 기준.
  useEffect(() => {
    if (game.phase.kind !== "round" || !matchInfo) return;
    const tick = window.setInterval(() => {
      const elapsedMs = Date.now() - matchInfo.playStartsAtEpochMs;
      const totalMs = matchInfo.durationSeconds * 1000;
      const leftMs = totalMs - elapsedMs;
      setSecondsLeft(Math.max(0, Math.ceil(leftMs / 1000)));
    }, 250);
    return () => window.clearInterval(tick);
  }, [game.phase, matchInfo]);

  // stroke 끝났을 때 → 가이드 토글 + 400ms debounce → predict → reportPrediction.
  const predictTimer = useRef<number | null>(null);
  const handleStrokeEnd = useCallback(() => {
    const isEmpty = canvasHandleRef.current?.isEmpty() ?? true;
    setShowGuide(isEmpty);
    if (predictTimer.current) window.clearTimeout(predictTimer.current);
    predictTimer.current = window.setTimeout(async () => {
      const canvas = canvasHandleRef.current?.getCanvas();
      if (!canvas) return;
      if (canvasHandleRef.current?.isEmpty()) return;
      const result = await predict(canvas, 5);
      if (!result) return;
      game.reportPrediction(result.predictions, result.preview);
    }, PREDICT_DEBOUNCE_MS);
  }, [predict, game]);

  useEffect(() => {
    return () => {
      if (predictTimer.current) window.clearTimeout(predictTimer.current);
    };
  }, []);

  // round-result phase에서 표시할 BE 랭킹.
  // useMemo로 안정화 — 같은 roundRank 객체 ref면 재계산 X.
  const roundLeaderboard: LiveParticipant[] = useMemo(() => {
    if (!roundRank) return [];
    return roundRank.leaderboard.map((e) => ({
      nickname: e.nickname,
      totalScore: e.totalScore,
    }));
  }, [roundRank]);

  return (
    <div
      className="drawing-game"
      style={{
        position: "absolute",
        inset: 0,
        background:
          "linear-gradient(135deg, #fff5f7 0%, #ffe9f0 45%, #fff8e7 100%)",
        overflow: "hidden",
      }}
    >
      {/* BGM 음소거 토글 — 우상단 absolute, 모든 phase에서 노출. */}
      <MuteToggle muted={muted} onToggle={toggleMute} />

      {/* 모델 로딩/에러 */}
      {modelState.kind === "loading" && (
        <CenterMessage title="AI 모델 로딩 중" subtitle="잠시만 기다려주세요…" />
      )}
      {modelState.kind === "error" && (
        <CenterMessage title="모델 로드 실패" subtitle={modelState.message} error />
      )}

      {/* 모델 로드는 됐는데 아직 BE의 DRAWING_START 안 도착한 상태 */}
      {modelState.kind === "ready" && game.phase.kind === "loading" && (
        <CenterMessage title="라운드 시작 대기" subtitle="다른 플레이어를 기다리는 중…" />
      )}

      {/* 게임 진행 (round / round-result) */}
      {(game.phase.kind === "round" || game.phase.kind === "round-result") && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            padding: 16,
            gap: 12,
          }}
        >
          <RoundHud
            roundIndex={game.phase.kind === "round" ? game.phase.index : game.phase.index}
            target={game.phase.kind === "round" ? game.phase.target : game.phase.result.target}
            secondsLeft={secondsLeft}
            totalScore={
              game.totalScore +
              (game.phase.kind === "round" ? game.currentScore : 0)
            }
          />

          <div
            style={{
              flex: 1,
              display: "grid",
              gridTemplateColumns: `${CANVAS_W}px ${AI_PANEL_W}px`,
              gap: 16,
              justifyContent: "center",
              minHeight: 0,
            }}
          >
            {/* 좌측 — 캔버스 + 도구바 */}
            <div style={{ display: "flex", flexDirection: "column", gap: 10, minHeight: 0 }}>
              <div
                style={{
                  position: "relative",
                  width: CANVAS_W,
                  height: CANVAS_H,
                  alignSelf: "center",
                }}
              >
                <DrawingCanvas
                  ref={canvasHandleRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  tool={tool}
                  thickness={thickness}
                  onStrokeEnd={handleStrokeEnd}
                  onHistoryChange={setHistory}
                  onMountActions={(actions) => {
                    canvasActionsRef.current = actions;
                  }}
                  disabled={game.phase.kind === "round-result"}
                />
                {/* 빈 캔버스 가이드 — 정답 이모지 노출 X. 중립 ✏️. */}
                {showGuide && game.phase.kind === "round" && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 10,
                      pointerEvents: "none",
                      color: "#cbd5e0",
                      animation: "dgGuideFade 2s ease-in-out infinite",
                    }}
                  >
                    <div style={{ fontSize: 56, opacity: 0.55 }}>✏️</div>
                    <div style={{ fontSize: 18 }}>
                      여기에{" "}
                      <strong style={{ color: "#a0aec0" }}>
                        {KO[game.phase.target] ?? game.phase.target}
                      </strong>
                      을(를) 그려보세요
                    </div>
                  </div>
                )}
              </div>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <Toolbar
                  tool={tool}
                  setTool={setTool}
                  thickness={thickness}
                  setThickness={setThickness}
                  canUndo={history.canUndo}
                  canRedo={history.canRedo}
                  onUndo={() => canvasActionsRef.current?.undo()}
                  onRedo={() => canvasActionsRef.current?.redo()}
                  onClear={() => canvasActionsRef.current?.clear()}
                />
              </div>
            </div>

            {/* 우측 — AI 패널 */}
            <AIThinkingPanel
              target={game.phase.kind === "round" ? game.phase.target : game.phase.result.target}
              predictions={game.livePredictions}
              maxProb={game.maxProb}
              currentScore={game.currentScore}
            />
          </div>
        </div>
      )}

      {/* 라운드 결과 오버레이 — round-result phase. BE의 roundRank.leaderboard 표시. */}
      {game.phase.kind === "round-result" && (
        <RoundResultView
          result={game.phase.result}
          liveRanking={roundLeaderboard}
          myNickname={myNickname}
        />
      )}

      {/* 최종 결과 — 전체 유저 랭킹 표시 (BE endData.leaderboard) */}
      {game.phase.kind === "final" && (
        <FinalView
          leaderboard={endData?.leaderboard ?? []}
          myNickname={myNickname}
        />
      )}

      {/* 첫 진입 7초 튜토리얼 — 모델 로딩/라운드 화면을 덮음(z-index 40). */}
      {showTutorial && (
        <TutorialView totalSeconds={7} onComplete={() => setShowTutorial(false)} />
      )}
    </div>
  );
}

function CenterMessage({ title, subtitle, error }: { title: string; subtitle: string; error?: boolean }) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        color: "#2d3748",
      }}
    >
      <div
        style={{
          fontSize: 12,
          letterSpacing: "0.4em",
          color: error ? "#ef4444" : "#a0aec0",
        }}
      >
        {error ? "ERROR" : "LOADING"}
      </div>
      <div style={{ fontSize: 24, fontWeight: 700, color: "#e84b83" }}>{title}</div>
      <div style={{ fontSize: 14, color: "#718096" }}>{subtitle}</div>
    </div>
  );
}
