import { useCallback, useRef, useState } from "react";
import { DrawingCanvas, type DrawingCanvasHandle } from "./game/components/DrawingCanvas";
import { Toolbar } from "./game/components/Toolbar";
import { RoundHud } from "./game/components/RoundHud";
import { RoundResultView } from "./game/components/RoundResultView";
import { FinalView } from "./game/components/FinalView";
import { useDrawingModel } from "./game/hooks/useDrawingModel";
import { useDrawingGame } from "./game/hooks/useDrawingGame";
import type { LiveParticipant, RoundResult, Tool } from "./game/types";

interface Props {
  myNickname: string;
  liveRanking: LiveParticipant[];
  /** 게임 종료 시 호출. score는 총점 0~300. */
  onEnd: (totalScore: number, perRound: RoundResult[]) => void;
}

// 디자인 기준: 1280×720 박스 내부. 캔버스는 가운데 880×580 정도.
const CANVAS_W = 880;
const CANVAS_H = 580;

/**
 * DRAWING 게임 메인 컴포넌트.
 * 셸/dev 양쪽이 동일하게 마운트하며 socket 의존성은 ShellAdapter/dev/main에서 처리.
 */
export function DrawingGame({ myNickname, liveRanking, onEnd }: Props) {
  const canvasHandleRef = useRef<DrawingCanvasHandle>(null);
  const canvasActionsRef = useRef<{ undo: () => void; redo: () => void; clear: () => void } | null>(null);
  const [tool, setTool] = useState<Tool>("pencil");
  const [thickness, setThickness] = useState(12);
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  // 최종 화면 노출용 — useDrawingGame이 onComplete로 넘겨주는 시점에 캡처.
  const [finalSummary, setFinalSummary] = useState<{ total: number; perRound: RoundResult[] } | null>(null);

  const handleComplete = useCallback(
    (total: number, perRound: RoundResult[]) => {
      setFinalSummary({ total, perRound });
      onEnd(total, perRound);
    },
    [onEnd],
  );

  const { state: modelState, predict } = useDrawingModel("/games/drawing/model");

  // 라운드 종료 시 호출 — 현재 캔버스를 evaluate.
  const evaluate = useCallback(async () => {
    const canvas = canvasHandleRef.current?.getCanvas();
    if (!canvas) return null;
    if (canvasHandleRef.current?.isEmpty()) return null;
    return predict(canvas, 5);
  }, [predict]);

  const { phase, secondsLeft, totalScore } = useDrawingGame({
    evaluate,
    onComplete: handleComplete,
    ready: modelState.kind === "ready",
  });

  // 라운드 시작 시 캔버스/도구 리셋.
  // phase가 round로 바뀌고 round.index가 바뀔 때마다 reset (라운드 사이엔 결과 화면이라 안 보임).
  const lastResetIdx = useRef(-1);
  if (phase.kind === "round" && lastResetIdx.current !== phase.index) {
    lastResetIdx.current = phase.index;
    // setState 호출 X — render 중에 ref만 변경. 다음 effect cycle에서 실행.
    queueMicrotask(() => canvasHandleRef.current?.reset());
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)",
        overflow: "hidden",
      }}
    >
      <style>{`@keyframes drawingBlink { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>

      {/* 로딩 / 에러 화면 */}
      {modelState.kind === "loading" && (
        <CenterMessage title="AI 모델 로딩 중" subtitle="잠시만 기다려주세요..." />
      )}
      {modelState.kind === "error" && (
        <CenterMessage title="모델 로드 실패" subtitle={modelState.message} error />
      )}

      {/* 게임 진행 — round 또는 round-result phase일 때 캔버스/HUD/도구 노출 */}
      {(phase.kind === "round" || phase.kind === "round-result") && (
        <>
          <RoundHud
            roundIndex={phase.kind === "round" ? phase.index : phase.index}
            target={phase.kind === "round" ? phase.target : phase.result.target}
            secondsLeft={secondsLeft}
            totalScore={totalScore}
          />

          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              width: CANVAS_W,
              height: CANVAS_H,
            }}
          >
            <DrawingCanvas
              ref={canvasHandleRef}
              width={CANVAS_W}
              height={CANVAS_H}
              tool={tool}
              thickness={thickness}
              onHistoryChange={setHistory}
              onMountActions={(actions) => {
                canvasActionsRef.current = actions;
              }}
            />
          </div>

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
        </>
      )}

      {/* 라운드 종료 오버레이 — 캔버스 위에 5초 노출 */}
      {phase.kind === "round-result" && (
        <RoundResultView
          result={phase.result}
          liveRanking={liveRanking}
          myNickname={myNickname}
        />
      )}

      {/* 최종 결과 */}
      {phase.kind === "final" && finalSummary && (
        <FinalView totalScore={finalSummary.total} perRound={finalSummary.perRound} />
      )}
    </div>
  );
}

function CenterMessage({
  title,
  subtitle,
  error,
}: {
  title: string;
  subtitle: string;
  error?: boolean;
}) {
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
