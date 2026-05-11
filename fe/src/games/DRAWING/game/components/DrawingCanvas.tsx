import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Tool } from "../types";

/**
 * 그림판.
 *
 * 도구:
 *   - pencil: 자유선 (black stroke on white background — 학습 데이터 분포에 맞춤)
 *   - eraser: 흰색 stroke (배경 복원)
 *   - rect / circle / triangle: 드래그로 외곽선만 그림 (채움 X)
 *
 * 히스토리:
 *   stroke 끝날 때마다 ImageData를 stack에 push. 최대 30개. undo/redo는 그 stack을 이동.
 *
 * 좌표:
 *   부모는 1280×720 기준이지만 캔버스 실제 픽셀은 그대로 native size로 둠 (디자인 기준 좌표).
 *   상위에서 transform: scale로 줄어들면 pointer event는 자동으로 비율 맞게 들어옴.
 */

export interface DrawingCanvasHandle {
  /** 현재 캔버스를 새 흰 배경으로 리셋. 히스토리도 비움. */
  reset: () => void;
  /** 추론용 — 원본 canvas element 반환. 전처리 유틸이 픽셀 읽음. */
  getCanvas: () => HTMLCanvasElement | null;
  /** 빈 캔버스 여부 (흰 배경만 있는지). 점수 0 처리에 사용. */
  isEmpty: () => boolean;
}

interface Props {
  width: number;
  height: number;
  tool: Tool;
  thickness: number;
  /** undo/redo 가능 여부가 바뀌면 부모에 알림 — 버튼 disabled UI에 사용. */
  onHistoryChange?: (info: { canUndo: boolean; canRedo: boolean }) => void;
  /** 외부에서 호출 (toolbar 버튼) */
  onMountActions?: (actions: { undo: () => void; redo: () => void; clear: () => void }) => void;
}

const HISTORY_LIMIT = 30;

export const DrawingCanvas = forwardRef<DrawingCanvasHandle, Props>(function DrawingCanvas(
  { width, height, tool, thickness, onHistoryChange, onMountActions },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const redoRef = useRef<ImageData[]>([]);
  const snapshotRef = useRef<ImageData | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const drawingRef = useRef(false);
  const [, forceRender] = useState(0);

  const notifyHistory = () => {
    onHistoryChange?.({
      canUndo: historyRef.current.length > 0,
      canRedo: redoRef.current.length > 0,
    });
  };

  const fillBackground = () => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  };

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
    forceRender((n) => n + 1);
  };

  const redo = () => {
    const ctx = ctxRef.current;
    if (!ctx || redoRef.current.length === 0) return;
    const current = ctx.getImageData(0, 0, width, height);
    historyRef.current.push(current);
    const next = redoRef.current.pop()!;
    ctx.putImageData(next, 0, 0);
    notifyHistory();
    forceRender((n) => n + 1);
  };

  const clear = () => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    // clear도 history에 쌓여서 undo로 복구 가능하도록
    pushHistory();
    fillBackground();
    forceRender((n) => n + 1);
  };

  // 캔버스 초기화 — 첫 mount 시 흰 배경 채우기.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctxRef.current = ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    fillBackground();
    historyRef.current = [];
    redoRef.current = [];
    notifyHistory();
    onMountActions?.({ undo, redo, clear });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({
    reset: () => {
      historyRef.current = [];
      redoRef.current = [];
      fillBackground();
      notifyHistory();
      forceRender((n) => n + 1);
    },
    getCanvas: () => canvasRef.current,
    isEmpty: () => {
      const ctx = ctxRef.current;
      if (!ctx) return true;
      // 흰 배경(255,255,255)만 있으면 empty. 한 픽셀이라도 다르면 false.
      // 성능: 4픽셀씩 step으로 빠르게 검사 (작은 점 누락 위험은 game-acceptable).
      const data = ctx.getImageData(0, 0, width, height).data;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255) return false;
      }
      return true;
    },
  }));

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    // CSS 크기 → 캔버스 픽셀 좌표 (transform: scale 영향 자동 보정).
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pushHistory();
    const p = getPos(e);
    startRef.current = p;
    drawingRef.current = true;
    ctx.lineWidth = thickness;
    ctx.strokeStyle = tool === "eraser" ? "#ffffff" : "#000000";

    if (tool === "pencil" || tool === "eraser") {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      // 점 찍기만 해도 보이도록 한 픽셀 그어줌
      ctx.lineTo(p.x + 0.01, p.y + 0.01);
      ctx.stroke();
    } else {
      snapshotRef.current = ctx.getImageData(0, 0, width, height);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = ctxRef.current;
    if (!ctx || !drawingRef.current) return;
    const p = getPos(e);
    const start = startRef.current!;

    if (tool === "pencil" || tool === "eraser") {
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      return;
    }

    // 도형 — 매 move마다 snapshot 복원 후 다시 그림 (preview rubber-band).
    if (snapshotRef.current) ctx.putImageData(snapshotRef.current, 0, 0);
    ctx.beginPath();
    if (tool === "rect") {
      ctx.strokeRect(start.x, start.y, p.x - start.x, p.y - start.y);
    } else if (tool === "circle") {
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      const r = Math.sqrt(dx * dx + dy * dy);
      ctx.arc(start.x, start.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (tool === "triangle") {
      // 정삼각형 비슷하게 — start를 윗꼭짓점, p를 아랫변 가운데로 가정해 좌우 대칭.
      const baseHalf = Math.abs(p.x - start.x);
      const baseY = p.y;
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(start.x - baseHalf, baseY);
      ctx.lineTo(start.x + baseHalf, baseY);
      ctx.closePath();
      ctx.stroke();
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    startRef.current = null;
    snapshotRef.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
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
        background: "#ffffff",
        border: "2px solid rgba(168,85,247,0.35)",
        borderRadius: "12px",
        cursor: tool === "eraser" ? "cell" : "crosshair",
        touchAction: "none",
        width: "100%",
        height: "100%",
        display: "block",
      }}
    />
  );
});
