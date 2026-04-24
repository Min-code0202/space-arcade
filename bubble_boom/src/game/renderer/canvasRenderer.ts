import type { GameState, RoundConfig } from "../types";

type RendererAssets = {
  far: HTMLImageElement;
  sand: HTMLImageElement;
  fg1: HTMLImageElement;
  fg2: HTMLImageElement;
  bubble: HTMLImageElement;
  bubbleSheet: HTMLImageElement;
};

// bubble_sheet.png 스펙: 480x28, 24x28 프레임 20개(가로 배열) — pop 애니메이션
const BUBBLE_SHEET_FRAMES = 20;
const BUBBLE_SHEET_FRAME_W = 24;
const BUBBLE_SHEET_FRAME_H = 28;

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
  const shakeBase = now < state.shakeUntil ? Math.sin(now * 0.2) * 6 : 0;
  const missShake = now < state.missShakeUntil ? Math.sin(now * 0.52) * 12 : 0;
  const shakeX = shakeBase + missShake;
  const tsunamiActive = now < state.tsunamiUntil;
  const tsunamiFactor = tsunamiActive ? (state.tsunamiUntil - now) / tsunamiDurationMs : 0;

  ctx.save();
  ctx.translate(shakeX, 0);
  ctx.clearRect(0, 0, canvasW, canvasH);

  // 먼 배경은 살짝만 덧입혀서 body의 preview.png 픽셀아트가 비쳐 보이도록
  drawTiled(ctx, assets.far, 0, 0.22, state.bgScroll, 4, canvasW);
  drawTiled(ctx, assets.sand, canvasH - 230, 0.5, state.bgScroll * 1.2, 4, canvasW);

  // 빛줄기 — 기존 4개 → 5개로 늘리고 투명도/폭 상향
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 5; i += 1) {
    const beamX = canvasW * (0.12 + i * 0.22) + Math.sin(now * 0.00028 + i * 2.2) * 40;
    const grad = ctx.createLinearGradient(beamX, 0, beamX + 200, canvasH);
    grad.addColorStop(0, "rgba(180, 240, 255, 0.32)");
    grad.addColorStop(0.5, "rgba(170, 235, 255, 0.18)");
    grad.addColorStop(1, "rgba(170, 235, 255, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(beamX - 60, 0);
    ctx.lineTo(beamX + 50, 0);
    ctx.lineTo(beamX + 310, canvasH);
    ctx.lineTo(beamX + 140, canvasH);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 기포 파티클: 44 → 96 (더 풍성하게 바닥에서 위로 상승)
  for (let i = 0; i < 96; i += 1) {
    const travel = (now * (0.012 + (i % 5) * 0.0014) + i * 67) % (canvasH + 90);
    const x = ((i * 91 + now * 0.006) % (canvasW + 120)) - 40;
    const y = canvasH - travel;
    const r = 1.1 + (i % 5) * 0.7;
    const alpha = 0.2 + ((i * 13) % 10) * 0.025;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(205, 245, 255, 0.95)";
    ctx.beginPath();
    ctx.arc(x + Math.sin(now * 0.0012 + i) * 6, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const bubble of state.bubbles) {
    if (bubble.isPopped) {
      const POP_TTL = 320;
      const age = now - bubble.poppedAt;
      if (age > POP_TTL) continue;
      const progress = age / POP_TTL;
      const poppedFast = !bubble.isDecoy && bubble.speedMultiplier >= 1.5;

      // bubble_sheet.png의 프레임으로 픽셀 pop 애니메이션 재생
      ctx.save();
      if (assets.bubbleSheet.complete && assets.bubbleSheet.naturalWidth > 0) {
        const frameIdx = Math.min(BUBBLE_SHEET_FRAMES - 1, Math.floor(progress * BUBBLE_SHEET_FRAMES));
        const burstScale = 1 + progress * (poppedFast ? 0.5 : 0.36);
        const dw = bubble.r * 2 * burstScale;
        const dh = dw * (BUBBLE_SHEET_FRAME_H / BUBBLE_SHEET_FRAME_W);
        ctx.imageSmoothingEnabled = false; // 픽셀 선명도 유지
        ctx.drawImage(
          assets.bubbleSheet,
          frameIdx * BUBBLE_SHEET_FRAME_W,
          0,
          BUBBLE_SHEET_FRAME_W,
          BUBBLE_SHEET_FRAME_H,
          bubble.x - dw * 0.5,
          bubble.y - dh * 0.5,
          dw,
          dh
        );
        ctx.imageSmoothingEnabled = true;
      } else if (assets.bubble.complete && assets.bubble.naturalWidth > 0) {
        // 스프라이트 시트 로딩 실패 시 단일 프레임 폴백
        const rr = bubble.r * (1 + progress * 0.32);
        ctx.globalAlpha = 1 - progress;
        ctx.drawImage(assets.bubble, bubble.x - rr, bubble.y - rr, rr * 2, rr * 2);
      }
      ctx.restore();

      // 빠른 방울은 추가로 금빛 스파크 한두 개
      if (poppedFast) {
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        const sparkCount = 10;
        for (let i = 0; i < sparkCount; i += 1) {
          const a = (Math.PI * 2 * i) / sparkCount + progress * 0.9;
          const px = bubble.x + Math.cos(a) * (14 + progress * 34);
          const py = bubble.y + Math.sin(a) * (14 + progress * 34);
          ctx.fillStyle = "rgba(255, 218, 140, 0.9)";
          ctx.beginPath();
          ctx.arc(px, py, 2.2 + (1 - progress) * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      continue;
    }

    const waveDx = tsunamiActive ? Math.sin(now * 0.06 + bubble.y * 0.06) * 10 * tsunamiFactor : 0;
    const waveDy = tsunamiActive ? Math.cos(now * 0.048 + bubble.x * 0.04) * 7 * tsunamiFactor : 0;
    // 방울 크기 오실레이션 제거 — 일정한 크기 유지 (좌우 스웨이만 남김)
    const depth = 1;
    const slowSwayX = Math.sin(now * 0.00135 + bubble.wobbleSeed * 0.7) * 6;
    const slowSwayY = Math.cos(now * 0.00115 + bubble.wobbleSeed * 0.5) * 4.2;
    const drawX = bubble.x + waveDx + slowSwayX;
    const drawY = bubble.y + waveDy + slowSwayY;
    const hoverScale = state.hoveredBubbleNumber === bubble.number ? 1.18 : 1;
    const drawR = bubble.r * depth * hoverScale;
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

    // ─── 진짜 방울 전용: 외부 글로우(아우라) — 가짜/빠른 방울과 대비 강화 ───
    const isRealBubble = !bubble.isDecoy && !isFast;
    if (isRealBubble) {
      ctx.save();
      const auraGrad = ctx.createRadialGradient(drawX, drawY, drawR * 0.72, drawX, drawY, drawR * 1.55);
      auraGrad.addColorStop(0, "rgba(160, 240, 255, 0.28)");
      auraGrad.addColorStop(1, "rgba(160, 240, 255, 0)");
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(drawX, drawY, drawR * 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (assets.bubble.complete && assets.bubble.naturalWidth > 0) {
      ctx.save();
      if (bubble.isDecoy) ctx.globalAlpha = 0.9;
      // 진짜 방울은 블러 최소화(선명), 가짜 방울은 기존처럼 흐리게 → 시각 대비
      ctx.filter = bubble.isDecoy
        ? `blur(${Math.max(0, (1 - depth) * 2.6)}px)`
        : `blur(${Math.max(0, (1 - depth) * 0.5)}px)`;
      ctx.drawImage(assets.bubble, drawX - drawR, drawY - drawR, drawR * 2, drawR * 2);
      if (bubble.isDecoy) {
        // 가짜: 어둡고 채도 낮은 오버레이 (기존보다 더 채도 감소)
        ctx.fillStyle = "rgba(34, 56, 76, 0.34)";
        ctx.beginPath();
        ctx.arc(drawX, drawY, drawR - 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (isFast) {
        ctx.fillStyle = "rgba(255, 185, 84, 0.2)";
        ctx.beginPath();
        ctx.arc(drawX, drawY, drawR - 1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 진짜 방울: 내부 하이라이트 — 픽셀 배경에서 "뜨는" 느낌
        ctx.save();
        const hx = drawX - drawR * 0.34;
        const hy = drawY - drawR * 0.38;
        const hlGrad = ctx.createRadialGradient(hx, hy, 0, hx, hy, drawR * 0.5);
        hlGrad.addColorStop(0, "rgba(255, 255, 255, 1)");
        hlGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.55)");
        hlGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = hlGrad;
        ctx.beginPath();
        ctx.arc(hx, hy, drawR * 0.5, 0, Math.PI * 2);
        ctx.fill();
        // 추가 센터 스팟(더 선명한 작은 광점)
        ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
        ctx.beginPath();
        ctx.arc(hx - drawR * 0.04, hy - drawR * 0.04, drawR * 0.13, 0, Math.PI * 2);
        ctx.fill();
        // 하단 초승달 반사
        const cgrad = ctx.createRadialGradient(drawX, drawY + drawR * 0.42, 0, drawX, drawY + drawR * 0.42, drawR * 0.5);
        cgrad.addColorStop(0, "rgba(200, 248, 255, 0.42)");
        cgrad.addColorStop(1, "rgba(200, 248, 255, 0)");
        ctx.fillStyle = cgrad;
        ctx.beginPath();
        ctx.arc(drawX, drawY + drawR * 0.32, drawR * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else {
      ctx.fillStyle = bubble.isDecoy ? "rgba(127, 168, 195, 0.74)" : isFast ? "rgba(255, 202, 125, 0.84)" : "rgba(158, 232, 255, 0.8)";
      ctx.beginPath();
      ctx.arc(drawX, drawY, drawR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 외곽선: 진짜 방울은 진한 남색 + 두껍게(픽셀 배경에서도 선명)
    // 가짜는 기존 흐릿한 회청색 유지 (인지 교란 의도)
    // 빠른 방울은 기존 노란 외곽선 유지 (노란 방울 컨셉)
    if (!bubble.isDecoy && !isFast) {
      // 진짜: 이중 스트로크 — 바깥은 진한 남색, 안쪽에 얇은 흰색 림라이트
      ctx.strokeStyle = "rgba(10, 21, 48, 0.92)";
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.arc(drawX, drawY, drawR - 1.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(220, 250, 255, 0.82)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(drawX, drawY, drawR - 3.2, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = bubble.isDecoy
        ? "rgba(178, 210, 228, 0.46)"
        : "rgba(255, 224, 150, 0.96)";
      ctx.lineWidth = bubble.isDecoy ? 1.8 : 2.7;
      ctx.beginPath();
      ctx.arc(drawX, drawY, drawR - 1, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 숫자: 진한 그림자(스트로크 굵게) + 밝은 fill → 읽힘성·선명도 강화
    ctx.font = bubble.number < 10 ? "900 32px 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif" : "900 30px 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = bubble.isDecoy ? "rgba(10, 30, 48, 0.86)" : "rgba(1, 14, 26, 1)";
    ctx.lineWidth = bubble.isDecoy ? 4 : 6;
    ctx.strokeText(String(bubble.number), drawX, drawY + 0.5);
    ctx.fillStyle = bubble.isDecoy ? "#b7c7d3" : isFast ? "#fff4d2" : "#ffffff";
    ctx.fillText(String(bubble.number), drawX, drawY + 0.5);
  }

  for (const popup of state.floatingScores) {
    const age = now - popup.createdAt;
    if (age >= popup.ttl) continue;
    const progress = Math.max(0, Math.min(1, age / popup.ttl));
    const y = popup.y - progress * 54;
    const scale = 0.86 + Math.min(1, progress * 2.2) * 0.3;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.translate(popup.x, y);
    ctx.scale(scale, scale);
    ctx.font = "900 26px 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif";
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
    ctx.font = `900 ${popup.combo >= 5 ? 34 : 30}px 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(4, 27, 45, 0.95)";
    ctx.strokeText(`Combo x${popup.combo}`, 0, 0);
    ctx.fillStyle = popup.combo >= 5 ? "#ffd58f" : "#baf3ff";
    ctx.fillText(`Combo x${popup.combo}`, 0, 0);
    ctx.restore();
  }

  for (const popup of state.missPopups) {
    const age = now - popup.createdAt;
    if (age >= popup.ttl) continue;
    const progress = Math.max(0, Math.min(1, age / popup.ttl));
    const y = popup.y - progress * 34;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.translate(popup.x, y);
    ctx.font = "900 26px 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(45, 8, 11, 0.95)";
    ctx.strokeText(popup.text, 0, 0);
    ctx.fillStyle = "#ff8d93";
    ctx.fillText(popup.text, 0, 0);
    ctx.restore();
  }

  for (const smoke of state.missSmokes) {
    const age = now - smoke.createdAt;
    if (age >= smoke.ttl) continue;
    const progress = Math.max(0, Math.min(1, age / smoke.ttl));
    const alpha = (1 - progress) * 0.62;
    const x = smoke.x + smoke.vx * progress;
    const y = smoke.y + smoke.vy * progress;
    const r = smoke.radius + progress * 12;
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    grad.addColorStop(0, "rgba(22, 22, 22, 0.82)");
    grad.addColorStop(1, "rgba(22, 22, 22, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawTiled(ctx, assets.fg1, canvasH - 246, 0.28, state.fgScroll, 4, canvasW);
  drawTiled(ctx, assets.fg2, canvasH - 242, 0.32, state.fgScroll * 1.3, 4, canvasW);

  if (tsunamiActive) {
    ctx.save();
    ctx.globalAlpha = 0.3 + tsunamiFactor * 0.28;
    ctx.fillStyle = "rgba(121, 231, 255, 0.42)";
    ctx.fillRect(0, 0, canvasW, canvasH);

    ctx.globalAlpha = 0.68;
    // 물결을 화면 전체 높이에 균등 분포 — 위아래 모두 덮도록
    const waveCount = Math.max(12, Math.ceil(canvasH / 70));
    const spacing = canvasH / waveCount;
    for (let i = 0; i < waveCount; i += 1) {
      const yBase = spacing * (i + 0.5);
      const waveSpeed = 0.062;
      ctx.strokeStyle = `rgba(199, 248, 255, ${0.26 + 0.06 * (i % 4)})`;
      ctx.lineWidth = 2.2 + (i % 5) * 0.22;
      ctx.beginPath();
      for (let x = 0; x <= canvasW; x += 12) {
        const y = yBase + Math.sin(x * 0.04 + now * waveSpeed + i) * (18 + (i % 6) * 2) * (0.9 + tsunamiFactor);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 중앙 WAVE 텍스트는 React 상단 경고 배너 + NPC 말풍선으로 통합되어 제거됨
  // (state.tsunamiPopupUntil은 여전히 엔진에서 세팅되며, App에서 구독해 배너로 표시)

  if (now < state.penaltyUntil && state.roundIdx >= 0) {
    const remain = (state.penaltyUntil - now) / rounds[state.roundIdx].penaltyMs;
    ctx.fillStyle = `rgba(255, 74, 74, ${0.14 + remain * 0.2})`;
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  if (now < state.missFlashUntil) {
    const remain = Math.max(0, (state.missFlashUntil - now) / 100);
    ctx.fillStyle = `rgba(255, 36, 52, ${0.09 + remain * 0.28})`;
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  ctx.restore();
};

