import { useEffect, useRef } from "react";

interface Props {
  /** 28×28×1 = 784 길이 Float32Array (0~1). null이면 빈 캔버스. */
  preview: Float32Array | null;
  size?: number;
}

/**
 * AI가 본 28×28 흑백 이미지를 size×size 픽셀로 8배 확대해 그림.
 * 검정 배경 / 흰 stroke.
 */
export function AIPreview({ preview, size = 168 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, size, size);
    if (!preview) return;

    // 28×28 → ImageData → tmp canvas → 확대
    const img = new ImageData(28, 28);
    for (let i = 0; i < 28 * 28; i++) {
      const v = Math.floor(preview[i] * 255);
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    const tmp = document.createElement("canvas");
    tmp.width = 28;
    tmp.height = 28;
    tmp.getContext("2d")!.putImageData(img, 0, 0);
    ctx.drawImage(tmp, 0, 0, size, size);
  }, [preview, size]);

  return (
    <div style={{ textAlign: "center" }}>
      <div
        style={{
          fontSize: 11,
          color: "#ff6b9d",
          letterSpacing: "0.15em",
          marginBottom: 6,
        }}
      >
        🤖 AI가 본 그림
      </div>
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        style={{
          border: "3px solid #ffc2d7",
          borderRadius: 16,
          imageRendering: "pixelated",
          background: "#000",
          boxShadow: "0 4px 14px rgba(255, 107, 157, 0.18)",
        }}
      />
    </div>
  );
}
