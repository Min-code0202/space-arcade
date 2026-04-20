import type { GameState, RoundConfig } from "../types";

type RendererAssets = {
  far: HTMLImageElement;
  sand: HTMLImageElement;
  fg1: HTMLImageElement;
  fg2: HTMLImageElement;
  bubble: HTMLImageElement;
};

type RenderFrameParams = {
  ctx: CanvasRenderingContext2D;
  now: number;
  state: GameState;
  assets: RendererAssets;
  rounds: RoundConfig[];
  canvasW: number;
  canvasH: number;
  tsunamiDurationMs: number;
};

const drawTiled = (ctx: CanvasRenderingContext2D, image: HTMLImageElement, y: number, alpha: number, scroll: number, scale: number, canvasW: number) => {
  if (!image.complete || image.naturalWidth === 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  const offset = -((scroll % w + w) % w);
  for (let x = offset - w; x < canvasW + w; x += w) {
    ctx.drawImage(image, x, y, w, h);
  }
  ctx.restore();
};

export const renderGameFrame = ({ ctx, now, state, assets, rounds, canvasW, canvasH, tsunamiDurationMs }: RenderFrameParams): void => {
  const shakeX = now < state.shakeUntil ? Math.sin(now * 0.2) * 6 : 0;
  const tsunamiActive = now < state.tsunamiUntil;
  const tsunamiFactor = tsunamiActive ? (state.tsunamiUntil - now) / tsunamiDurationMs : 0;

  ctx.save();
  ctx.translate(shakeX, 0);
  ctx.clearRect(0, 0, canvasW, canvasH);

  drawTiled(ctx, assets.far, 0, 1, state.bgScroll, 4, canvasW);
  drawTiled(ctx, assets.sand, canvasH - 230, 0.75, state.bgScroll * 1.2, 4, canvasW);

  for (const bubble of state.bubbles) {
    if (bubble.isPopped) {
      const age = now - bubble.poppedAt;
      if (age > 210) continue;
      const progress = age / 210;
      const burstScale = 1 + progress * 0.32;
      ctx.save();
      ctx.globalAlpha = 1 - progress;
      if (assets.bubble.complete && assets.bubble.naturalWidth > 0) {
        const rr = bubble.r * burstScale;
        ctx.drawImage(assets.bubble, bubble.x - rr, bubble.y - rr, rr * 2, rr * 2);
      }
      ctx.strokeStyle = "rgba(210, 244, 255, 0.8)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(bubble.x, bubble.y, bubble.r + progress * 20, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI * 2 * i) / 6 + progress * 0.9;
        const px = bubble.x + Math.cos(a) * (10 + progress * 24);
        const py = bubble.y + Math.sin(a) * (10 + progress * 24);
        ctx.fillStyle = "rgba(201, 246, 255, 0.8)";
        ctx.beginPath();
        ctx.arc(px, py, 1.6 + (1 - progress) * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    const waveDx = tsunamiActive ? Math.sin(now * 0.03 + bubble.y * 0.06) * 8 * tsunamiFactor : 0;
    const waveDy = tsunamiActive ? Math.cos(now * 0.024 + bubble.x * 0.04) * 5 * tsunamiFactor : 0;
    const drawX = bubble.x + waveDx;
    const drawY = bubble.y + waveDy;
    const drawR = bubble.r;
    const isFast = !bubble.isDecoy && bubble.speedMultiplier >= 1.5;

    if (isFast) {
      const speedNorm = Math.min(1, (bubble.speedMultiplier - 1.8) / 0.55);
      const trailX = drawX - bubble.vx * 0.55;
      const trailY = drawY - bubble.vy * 0.55;
      const trailX2 = drawX - bubble.vx * 0.92;
      const trailY2 = drawY - bubble.vy * 0.92;
      ctx.save();
      ctx.globalAlpha = 0.16 + speedNorm * 0.14;
      const trailGrad = ctx.createRadialGradient(trailX, trailY, 2, trailX, trailY, drawR * 1.08);
      trailGrad.addColorStop(0, "rgba(255, 215, 130, 0.72)");
      trailGrad.addColorStop(1, "rgba(255, 215, 130, 0)");
      ctx.fillStyle = trailGrad;
      ctx.beginPath();
      ctx.arc(trailX, trailY, drawR * 1.02, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.09 + speedNorm * 0.08;
      const trailGrad2 = ctx.createRadialGradient(trailX2, trailY2, 1, trailX2, trailY2, drawR * 0.95);
      trailGrad2.addColorStop(0, "rgba(255, 196, 104, 0.64)");
      trailGrad2.addColorStop(1, "rgba(255, 196, 104, 0)");
      ctx.fillStyle = trailGrad2;
      ctx.beginPath();
      ctx.arc(trailX2, trailY2, drawR * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (assets.bubble.complete && assets.bubble.naturalWidth > 0) {
      ctx.save();
      if (bubble.isDecoy) ctx.globalAlpha = 0.9;
      ctx.drawImage(assets.bubble, drawX - drawR, drawY - drawR, drawR * 2, drawR * 2);
      if (bubble.isDecoy) {
        ctx.fillStyle = "rgba(36, 61, 82, 0.2)";
        ctx.beginPath();
        ctx.arc(drawX, drawY, drawR - 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (isFast) {
        ctx.fillStyle = "rgba(255, 185, 84, 0.2)";
        ctx.beginPath();
        ctx.arc(drawX, drawY, drawR - 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      ctx.fillStyle = bubble.isDecoy ? "rgba(127, 168, 195, 0.74)" : isFast ? "rgba(255, 202, 125, 0.84)" : "rgba(158, 232, 255, 0.8)";
      ctx.beginPath();
      ctx.arc(drawX, drawY, drawR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = bubble.isDecoy ? "rgba(178, 210, 228, 0.54)" : isFast ? "rgba(255, 224, 150, 0.96)" : "rgba(203, 245, 255, 0.78)";
    ctx.lineWidth = bubble.isDecoy ? 2 : isFast ? 2.7 : 2.2;
    ctx.beginPath();
    ctx.arc(drawX, drawY, drawR - 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = bubble.number < 10 ? "900 22px Segoe UI" : "900 20px Segoe UI";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(2, 20, 36, 0.98)";
    ctx.lineWidth = 5;
    ctx.strokeText(String(bubble.number), drawX, drawY + 0.5);
    ctx.fillStyle = bubble.isDecoy ? "#dce9f5" : isFast ? "#fff4d2" : "#f7fcff";
    ctx.fillText(String(bubble.number), drawX, drawY + 0.5);
  }

  for (const popup of state.floatingScores) {
    const age = now - popup.createdAt;
    if (age >= popup.ttl) continue;
    const progress = Math.max(0, Math.min(1, age / popup.ttl));
    const y = popup.y - progress * 48;
    const scale = 0.86 + Math.min(1, progress * 2.2) * 0.3;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.translate(popup.x, y);
    ctx.scale(scale, scale);
    ctx.font = "900 28px Segoe UI";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(3, 30, 48, 0.95)";
    ctx.strokeText(popup.value, 0, 0);
    ctx.fillStyle = popup.color;
    ctx.fillText(popup.value, 0, 0);
    ctx.restore();
  }

  for (const popup of state.comboPopups) {
    const age = now - popup.createdAt;
    if (age >= popup.ttl) continue;
    const progress = Math.max(0, Math.min(1, age / popup.ttl));
    const y = popup.y - progress * 24;
    const scale = 0.84 + (1 - Math.abs(progress - 0.35) / 0.35) * 0.25;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.translate(popup.x, y);
    ctx.scale(scale, scale);
    ctx.font = `900 ${popup.combo >= 5 ? 34 : 30}px Segoe UI`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(4, 27, 45, 0.95)";
    ctx.strokeText(`콤보 x${popup.combo}`, 0, 0);
    ctx.fillStyle = popup.combo >= 5 ? "#ffd58f" : "#baf3ff";
    ctx.fillText(`콤보 x${popup.combo}`, 0, 0);
    ctx.restore();
  }

  drawTiled(ctx, assets.fg1, canvasH - 246, 0.28, state.fgScroll, 4, canvasW);
  drawTiled(ctx, assets.fg2, canvasH - 242, 0.32, state.fgScroll * 1.3, 4, canvasW);

  if (tsunamiActive) {
    ctx.save();
    ctx.globalAlpha = 0.22 + tsunamiFactor * 0.18;
    ctx.fillStyle = "rgba(121, 231, 255, 0.35)";
    ctx.fillRect(0, 0, canvasW, canvasH);

    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 5; i += 1) {
      const yBase = 80 + i * 95;
      ctx.strokeStyle = `rgba(199, 248, 255, ${0.25 + 0.09 * i})`;
      ctx.lineWidth = 2 + i * 0.2;
      ctx.beginPath();
      for (let x = 0; x <= canvasW; x += 16) {
        const y = yBase + Math.sin(x * 0.028 + now * 0.018 + i) * (16 + i * 2) * (0.6 + tsunamiFactor);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  if (now < state.penaltyUntil && state.roundIdx >= 0) {
    const remain = (state.penaltyUntil - now) / rounds[state.roundIdx].penaltyMs;
    ctx.fillStyle = `rgba(255, 74, 74, ${0.14 + remain * 0.2})`;
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  ctx.restore();
};
