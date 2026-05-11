import { useCallback, useEffect, useRef, useState } from "react";
import { DrawingCanvas, type DrawingCanvasHandle } from "./game/components/DrawingCanvas";
import { Toolbar } from "./game/components/Toolbar";
import { RoundHud } from "./game/components/RoundHud";
import { AIThinkingPanel } from "./game/components/AIThinkingPanel";
import { RoundResultView } from "./game/components/RoundResultView";
import { FinalView } from "./game/components/FinalView";
import { MuteToggle } from "./game/components/MuteToggle";
import { useDrawingModel } from "./game/hooks/useDrawingModel";
import { useDrawingGame } from "./game/hooks/useDrawingGame";
import { useBgm } from "./game/hooks/useBgm";
import type { LiveParticipant, RoundResult } from "./game/types";
import { KO, EMOJI } from "./game/data/classes";
import { fireSmallBurst } from "./game/utils/confetti";
import { DRAWING_MODEL_BASE, DRAWING_SOUNDS } from "./assets";
import "./drawing.css";

interface Props {
  myNickname: string;
  liveRanking: LiveParticipant[];
  /** 게임 종료 시 호출. score는 총점 0~300. */
  onEnd: (totalScore: number, perRound: RoundResult[]) => void;
}

// 컨셉 A 레이아웃: 1280×720 안.
// 세로 합산(상단패딩 + HUD + gap + 캔버스 + gap + 도구바 + 하단패딩)이 720을 넘지 않게 캔버스 높이 조정.
// 캔버스 높이를 460으로 두면 약 16+150+10+460+10+52+16 ≈ 714 < 720 OK.
const CANVAS_W = 720;
const CANVAS_H = 460;
const AI_PANEL_W = 320;
/** stroke 종료 후 이만큼 안 그리면 실시간 predict 실행 */
const PREDICT_DEBOUNCE_MS = 400;

export function DrawingGame({ myNickname, liveRanking, onEnd }: Props) {
  const canvasHandleRef = useRef<DrawingCanvasHandle>(null);
  const canvasActionsRef = useRef<{ undo: () => void; redo: () => void; clear: () => void } | null>(null);
  const [thickness, setThickness] = useState(12);
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  // 빈 캔버스 가이드 노출 여부. 라운드 시작 시 true, 첫 stroke 끝나면 false.
  const [showGuide, setShowGuide] = useState(true);

  const { state: modelState, predict } = useDrawingModel(DRAWING_MODEL_BASE);
  // BGM — DrawingGame이 마운트되어 있는 동안 loop 재생. 언마운트 시 자동 해제.
  const { muted, toggleMute } = useBgm({ src: DRAWING_SOUNDS.bgm, volume: 0.35 });

  const [finalSummary, setFinalSummary] = useState<{ total: number; perRound: RoundResult[] } | null>(null);

  const handleComplete = useCallback(
    (total: number, perRound: RoundResult[]) => {
      setFinalSummary({ total, perRound });
      onEnd(total, perRound);
    },
    [onEnd],
  );

  const game = useDrawingGame({
    onComplete: handleComplete,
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

  // 80% 처음 도달한 라운드에서 한 번만 작은 색종이 burst.
  useEffect(() => {
    if (game.phase.kind !== "round") return;
    if (game.maxProb < 0.8) return;
    if (confettiFiredRoundRef.current === game.phase.index) return;
    confettiFiredRoundRef.current = game.phase.index;
    fireSmallBurst();
  }, [game.maxProb, game.phase]);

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

  // 라운드 종료/언마운트 시 pending predict 취소.
  useEffect(() => {
    return () => {
      if (predictTimer.current) window.clearTimeout(predictTimer.current);
    };
  }, []);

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

      {/* BGM 음소거 토글 — 우상단 absolute. 모든 phase에서 노출. */}
      <MuteToggle muted={muted} onToggle={toggleMute} />

      {/* 모델 로딩/에러 */}
      {modelState.kind === "loading" && (
        <CenterMessage title="AI 모델 로딩 중" subtitle="잠시만 기다려주세요…" />
      )}
      {modelState.kind === "error" && (
        <CenterMessage title="모델 로드 실패" subtitle={modelState.message} error />
      )}

      {/* 게임 진행 (round / round-result 둘 다 같은 레이아웃, round-result에만 오버레이) */}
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
            secondsLeft={game.secondsLeft}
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
            {/* 좌측 — 캔버스 + 하단 슬림 도구바 */}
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
                  thickness={thickness}
                  onStrokeEnd={handleStrokeEnd}
                  onHistoryChange={setHistory}
                  onMountActions={(actions) => {
                    canvasActionsRef.current = actions;
                  }}
                  disabled={game.phase.kind === "round-result"}
                />
                {/* 빈 캔버스 가이드 — pointer-events 차단 안 함 */}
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
                    <div style={{ fontSize: 56, opacity: 0.55 }}>
                      {EMOJI[game.phase.target] ?? "✏️"}
                    </div>
                    <div style={{ fontSize: 18 }}>
                      여기에 <strong style={{ color: "#a0aec0" }}>{KO[game.phase.target] ?? game.phase.target}</strong>
                      를 그려보세요
                    </div>
                  </div>
                )}
              </div>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <Toolbar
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

      {/* 라운드 결과 오버레이 — 5초 노출 */}
      {game.phase.kind === "round-result" && (
        <RoundResultView
          result={game.phase.result}
          liveRanking={liveRanking}
          myNickname={myNickname}
        />
      )}

      {/* 최종 결과 */}
      {game.phase.kind === "final" && finalSummary && (
        <FinalView totalScore={finalSummary.total} perRound={finalSummary.perRound} />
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
        color: "white",
      }}
    >
      <div
        style={{
          fontSize: 11,
          letterSpacing: "0.4em",
          color: error ? "#fca5a5" : "rgba(255,255,255,0.6)",
        }}
      >
        {error ? "ERROR" : "LOADING"}
      </div>
      <div style={{ fontSize: 24, fontWeight: 700 }}>{title}</div>
      <div style={{ fontSize: 14, color: "rgba(255,255,255,0.6)" }}>{subtitle}</div>
    </div>
  );
}
