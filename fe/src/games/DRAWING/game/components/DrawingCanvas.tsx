import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/**
 * 그림판 — 연필 / 지우개 + undo/redo + 전체 지우기.
 *
 * 지우개:
 *   tool="eraser"이면 stroke 색이 배경(#fffafa) — 그린 stroke를 덮어써 지우는 방식.
 *   별도 globalCompositeOperation 안 씀 (배경 #fffafa로 통일이라 그냥 같은 색 stroke로 OK).
 *
 * Undo/Redo:
 *   stroke 시작 직전 ImageData를 history stack에 push (최대 HISTORY_LIMIT).
 *   undo는 history pop → ctx에 putImageData, redo stack에 현재 상태 push.
 *   redo는 반대. clear도 history에 쌓여서 undo로 복구 가능.
 *
 * 외부 노출:
 *   - getCanvas / isEmpty: 추론용
 *   - onMountActions: undo / redo / clear 함수
 *   - onHistoryChange: canUndo / canRedo 변경 알림
 *   - onStrokeEnd: stroke 끝났을 때 (부모가 debounce 후 predict 트리거)
 */

export type DrawingTool = "pencil" | "eraser";

/** 배경색 — fillBackground / 지우개 stroke / cursor 색 모두 동일 source. */
const CANVAS_BG = "#fffafa";

export interface DrawingCanvasHandle {
  reset: () => void;
  getCanvas: () => HTMLCanvasElement | null;
  isEmpty: () => boolean;
}

interface Props {
  width: number;
  height: number;
  thickness: number;
  /** 그리기 도구. 기본 pencil. */
  tool?: DrawingTool;
  disabled?: boolean;
  onStrokeEnd?: () => void;
  /** 부모(DrawingGame)가 undo/redo/clear 버튼을 wiring할 수 있도록 mount 시 1회 호출 */
  onMountActions?: (actions: { undo: () => void; redo: () => void; clear: () => void }) => void;
  /** undo/redo 가능 여부 변화 시 호출 — 버튼 disabled UI에 사용 */
  onHistoryChange?: (info: { canUndo: boolean; canRedo: boolean }) => void;
}

const HISTORY_LIMIT = 40;

export const DrawingCanvas = forwardRef<DrawingCanvasHandle, Props>(function DrawingCanvas(
  { width, height, thickness, tool = "pencil", disabled, onStrokeEnd, onMountActions, onHistoryChange },
  ref,
) {
  // tool이 변경되어도 stroke 시점에 직접 strokeStyle 세팅이라 ref 활용. (state ref 불필요)
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const drawingRef = useRef(false);
  const historyRef = useRef<ImageData[]>([]);
  const redoRef = useRef<ImageData[]>([]);
  const onStrokeEndRef = useRef(onStrokeEnd);
  onStrokeEndRef.current = onStrokeEnd;

  const fillBackground = () => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    // CANVAS_BG = #fffafa 살짝 따뜻한 흰색 — 캔버스 background와 매칭.
    // isEmpty/preprocess는 RGB 합으로 판단해 모델에 영향 X.
    ctx.fillStyle = CANVAS_BG;
    ctx.fillRect(0, 0, width, height);
  };

  const notifyHistory = () => {
    onHistoryChange?.({
      canUndo: historyRef.current.length > 0,
      canRedo: redoRef.current.length > 0,
    });
  };

  /** stroke 시작 또는 clear 직전에 현재 상태를 history에 push. redo stack은 비움. */
  const pushHistory = () => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const snap = ctx.getImageData(0, 0, width, height);
    historyRef.current.push(snap);
    if (historyRef.current.length > HISTORY_LIMIT) historyRef.current.shift();
    redoRef.current = [];
    notifyHistory();
  };

  const undo = () => {
    const ctx = ctxRef.current;
    if (!ctx || historyRef.current.length === 0) return;
    const current = ctx.getImageData(0, 0, width, height);
    redoRef.current.push(current);
    const prev = historyRef.current.pop()!;
    ctx.putImageData(prev, 0, 0);
    notifyHistory();
    // undo 후 AI가 다시 추측하도록 부모에게 알림.
    onStrokeEndRef.current?.();
  };

  const redo = () => {
    const ctx = ctxRef.current;
    if (!ctx || redoRef.current.length === 0) return;
    const current = ctx.getImageData(0, 0, width, height);
    historyRef.current.push(current);
    const next = redoRef.current.pop()!;
    ctx.putImageData(next, 0, 0);
    notifyHistory();
    onStrokeEndRef.current?.();
  };

  const clear = () => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    pushHistory();
    fillBackground();
    // clear는 빈 캔버스라 predict 호출 불필요 (isEmpty 가드에 막힘) — 그냥 알림만 보냄.
    onStrokeEndRef.current?.();
  };

  // 첫 mount — 흰 배경 + 액션 함수 외부 노출.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctxRef.current = ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // strokeStyle은 매 stroke 시작 시 tool에 따라 설정 (onPointerDown).
    fillBackground();
    historyRef.current = [];
    redoRef.current = [];
    notifyHistory();
    onMountActions?.({ undo, redo, clear });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({
    reset: () => {
      // 라운드 reset — 히스토리 비우고 흰 배경.
      historyRef.current = [];
      redoRef.current = [];
      fillBackground();
      notifyHistory();
    },
    getCanvas: () => canvasRef.current,
    isEmpty: () => {
      const ctx = ctxRef.current;
      if (!ctx) return true;
      // 배경 #fffafa = (255, 250, 250). 합 755. stroke는 검정 (합 0).
      // 합 < 700이면 stroke 픽셀로 간주.
      const data = ctx.getImageData(0, 0, width, height).data;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] + data[i + 1] + data[i + 2] < 700) return false;
      }
      return true;
    },
  }));

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const ctx = ctxRef.current;
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    // stroke 시작 직전에 history push — undo로 이 stroke를 되돌릴 수 있게.
    pushHistory();
    const p = getPos(e);
    drawingRef.current = true;
    ctx.lineWidth = thickness;
    // 지우개는 배경색으로 덮어쓰기 — 같은 #fffafa라 globalCompositeOperation 안 써도 OK.
    ctx.strokeStyle = tool === "eraser" ? CANVAS_BG : "#000000";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    // 단일 클릭(점)도 보이도록 미세 선분 추가
    ctx.lineTo(p.x + 0.01, p.y + 0.01);
    ctx.stroke();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = ctxRef.current;
    if (!ctx) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
    onStrokeEnd?.();
  };

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        background: CANVAS_BG,
        borderRadius: "24px",
        border: "3px solid #ffc2d7",
        cursor: disabled ? "not-allowed" : tool === "eraser" ? "cell" : "crosshair",
        touchAction: "none",
        width: "100%",
        height: "100%",
        display: "block",
        boxShadow: "0 12px 32px rgba(255, 107, 157, 0.18)",
      }}
    />
  );
});
