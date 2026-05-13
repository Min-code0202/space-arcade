import { BLOCK_TAP_COST, GRID_WIDTH } from "../core/constants";
import type { GameState } from "../core/GameState";
import type { ParticleSystem } from "../core/ParticleSystem";
import type { BlockType } from "../core/types";

/**
 * 드릴 다운 canvas 렌더러.
 *
 * 카메라:
 *  - blockPx = canvas.width / GRID_WIDTH (가로 fit)
 *  - 플레이어 화면 25% 지점 고정. visualDepth(부동) 사용 — 한 칸 떨어질 때 부드럽게 lerp됨.
 *  - cameraOffsetY = playerScreenY - visualDepth * blockPx
 *
 * 플레이어:
 *  - 한 칸(1셀) 크기. 작은 약간의 여백.
 *
 * 추가:
 *  - 파편 입자 그리기 (ParticleSystem이 위치/색 보유)
 *  - 폭발 셰이크: shakeUntil/shakeAmount로 카메라 x/y 흔들기
 */
export interface PlayerSprites {
  idle?: HTMLImageElement | null;
  stunned?: HTMLImageElement | null;
}

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;

  /** 셰이크 — DrillDown이 trigger()로 시작. */
  private shakeUntil = 0;
  private shakeAmount = 0;

  /** 캐릭터 스프라이트 (CDN). 없으면 procedural fallback. */
  private playerSprites: PlayerSprites = {};

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("[DrillDown] canvas 2d context unavailable");
    this.canvas = canvas;
    this.ctx = ctx;
  }

  setPlayerSprites(sprites: PlayerSprites): void {
    this.playerSprites = sprites;
  }

  resize(width: number, height: number): void {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  /** 외부에서 폭발 등으로 셰이크 시작. */
  triggerShake(durationMs: number, amountPx: number, now: number): void {
    this.shakeUntil = now + durationMs;
    this.shakeAmount = amountPx;
  }

  draw(state: GameState, particles: ParticleSystem, now: number): void {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#0a0506";
    ctx.fillRect(0, 0, w, h);

    const blockPx = w / GRID_WIDTH;
    const playerScreenY = h * 0.28;
    const playerWorldY = state.visualDepth * blockPx;
    let cameraOffsetY = playerScreenY - playerWorldY;
    let shakeDx = 0;

    if (now < this.shakeUntil) {
      const t = (this.shakeUntil - now) / 250; // 점감
      const intensity = Math.min(1, t) * this.shakeAmount;
      shakeDx = (Math.random() - 0.5) * intensity * 2;
      cameraOffsetY += (Math.random() - 0.5) * intensity * 2;
    }

    const firstVisibleD = Math.max(
      0,
      Math.floor((-cameraOffsetY) / blockPx) - 1,
    );
    const lastVisibleD = Math.ceil((h - cameraOffsetY) / blockPx) + 1;

    ctx.save();
    ctx.translate(shakeDx, 0);

    for (let d = firstVisibleD; d <= lastVisibleD; d++) {
      const row = state.getRow(d);
      for (let c = 0; c < GRID_WIDTH; c++) {
        const cell = row[c];
        if (cell.type === "EMPTY") continue;
        const x = c * blockPx;
        const y = cameraOffsetY + d * blockPx;
        this.drawBlock(x, y, blockPx, cell.type, cell.tapCount);
      }
    }

    // 입자
    particles.draw(ctx, blockPx, cameraOffsetY, now);

    // 플레이어 (한 칸) — 스턴 중이면 다른 포즈
    const stunned = state.isStunned(now);
    this.drawPlayer(state.playerCol * blockPx, playerScreenY, blockPx, stunned);

    ctx.restore();

    // HUD는 흔들리지 않게 restore 후
    this.drawHud(state, w);

    if (state.isStunned(now)) {
      ctx.fillStyle = "rgba(255, 107, 0, 0.18)";
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawBlock(
    x: number,
    y: number,
    size: number,
    type: BlockType,
    tapCount: number,
  ): void {
    const { ctx } = this;
    const palette = BLOCK_PALETTE[type];
    if (!palette) return;

    ctx.fillStyle = palette.body;
    ctx.fillRect(x, y, size, size);

    // 흙·모래는 입자 텍스처(점점이) — 단단 블록과 한눈에 구분
    if (type === "DIRT") {
      this.drawGrainTexture(x, y, size, "#6e4520", "#b07a40");
    } else if (type === "SAND") {
      this.drawGrainTexture(x, y, size, "#c4994d", "#fde6a6");
    } else if (palette.inner) {
      ctx.fillStyle = palette.inner;
      const pad = size * 0.18;
      ctx.fillRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
    }

    if (palette.glyph) {
      ctx.fillStyle = palette.glyph;
      ctx.font = `bold ${Math.floor(size * 0.42)}px Pretendard, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(palette.glyph, x + size / 2, y + size / 2);
    }

    // BEDROCK 패턴 — 빗금
    if (type === "BEDROCK") {
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < size; i += size / 4) {
        ctx.moveTo(x + i, y);
        ctx.lineTo(x, y + i);
        ctx.moveTo(x + size, y + i);
        ctx.lineTo(x + i, y + size);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);

    if (tapCount > 0) {
      const cost = BLOCK_TAP_COST[type];
      if (cost > 0 && cost < Number.MAX_SAFE_INTEGER) {
        const alpha = Math.min(0.55, (tapCount / cost) * 0.55);
        ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
        ctx.fillRect(x, y, size, size);
      }
    }
  }

  /**
   * 플레이어 1칸 크기. screenY는 플레이어가 딛고 선 위치(=row=depth 셀의 *상단*).
   * 셀 자체는 screenY-size 부터 screenY 까지.
   *
   * 스프라이트가 주입돼있으면 그걸로, 아니면 procedural fallback.
   */
  private drawPlayer(worldX: number, screenY: number, size: number, stunned: boolean): void {
    const sprite = stunned
      ? this.playerSprites.stunned ?? this.playerSprites.idle
      : this.playerSprites.idle;

    if (sprite) {
      this.drawPlayerSprite(sprite, worldX, screenY, size);
      return;
    }
    this.drawPlayerProcedural(worldX, screenY, size);
  }

  /** 스프라이트 — 캐릭터 PNG가 세로로 길어서 1.4셀 높이로 그려 그리드 위로 머리가 살짝 튀어나옴. */
  private drawPlayerSprite(
    sprite: HTMLImageElement,
    worldX: number,
    screenY: number,
    size: number,
  ): void {
    const { ctx } = this;
    const drawH = size * 1.4;
    const drawW = size * (sprite.width / sprite.height) * 1.4;
    const x = worldX + (size - drawW) / 2;
    const y = screenY - drawH;
    ctx.drawImage(sprite, x, y, drawW, drawH);
  }

  /** 스프라이트 로드 실패 시 fallback. */
  private drawPlayerProcedural(worldX: number, screenY: number, size: number): void {
    const { ctx } = this;
    const padX = size * 0.1;
    const padTop = size * 0.08;
    const x = worldX + padX;
    const y = screenY - size + padTop;
    const w = size - padX * 2;
    const h = size - padTop;

    ctx.fillStyle = "#ffd166";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#241712";
    ctx.fillRect(x + w * 0.15, y + h * 0.1, w * 0.7, h * 0.22);
    ctx.fillStyle = "#c0c0c0";
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - size * 0.14, screenY - size * 0.02);
    ctx.lineTo(x + w / 2 + size * 0.14, screenY - size * 0.02);
    ctx.lineTo(x + w / 2, screenY + size * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  /**
   * 입자형 블록 텍스처(흙·모래 공용) — 점 5+2개를 deterministic 위치에 찍음.
   * 카메라 스크롤해도 같은 셀은 같은 패턴(시각적 안정성).
   *
   * @param darkColor 메인 입자 색(어두운)
   * @param liteColor 보조 입자 색(밝은 — 모래는 노란빛, 흙은 갈색빛)
   */
  private drawGrainTexture(
    x: number,
    y: number,
    size: number,
    darkColor: string,
    liteColor: string,
  ): void {
    const { ctx } = this;
    const baseHash = (Math.floor(x) * 73856093) ^ (Math.floor(y) * 19349663);
    ctx.fillStyle = darkColor;
    for (let i = 0; i < 5; i++) {
      const h = ((baseHash * (i + 1)) >>> 0) % 1000;
      const dx = (h % 100) / 100;
      const dy = ((h / 100) | 0) / 10;
      const dotSize = size * (0.07 + (i % 3) * 0.02);
      ctx.fillRect(
        x + size * (0.1 + dx * 0.8) - dotSize / 2,
        y + size * (0.1 + dy * 0.8) - dotSize / 2,
        dotSize,
        dotSize,
      );
    }
    ctx.fillStyle = liteColor;
    for (let i = 0; i < 2; i++) {
      const h = ((baseHash * (i + 7)) >>> 0) % 1000;
      const dx = (h % 100) / 100;
      const dy = ((h / 100) | 0) / 10;
      const dotSize = size * 0.05;
      ctx.fillRect(
        x + size * (0.15 + dx * 0.7) - dotSize / 2,
        y + size * (0.15 + dy * 0.7) - dotSize / 2,
        dotSize,
        dotSize,
      );
    }
  }

  private drawHud(state: GameState, w: number): void {
    const { ctx } = this;
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.fillRect(0, 0, w, 36);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 18px Pretendard, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(`${state.depth}m`, 12, 18);
  }
}

interface BlockPalette {
  body: string;
  inner?: string;
  glyph?: string;
}

const BLOCK_PALETTE: Partial<Record<BlockType, BlockPalette>> = {
  DIRT: { body: "#8b5a2b" },                                 // 입자 텍스처는 drawGrainTexture
  SAND: { body: "#e2c270" },                                 // 모래(연쇄 전용) — 밝은 황톳빛
  ROCK: { body: "#7a7a7a", inner: "#5a5a5a" },
  BOMB: { body: "#3a3a3a", inner: "#e2433a", glyph: "✦" },
  HARD: { body: "#2a2a2a", inner: "#4a4a4a" },
  MAGMA: { body: "#ff6b00", inner: "#ffcc40" },
  BEDROCK: { body: "#1a1a1a", inner: "#101010" },
};

/** 입자 색을 BlockType에 매핑 (useGameLoop에서 spawn 호출 시 사용). */
export function blockParticleColor(type: BlockType): string {
  switch (type) {
    case "DIRT": return "#a06b30";
    case "SAND": return "#f0d590";
    case "ROCK": return "#9a9a9a";
    case "BOMB": return "#ffb060";
    case "HARD": return "#666";
    case "MAGMA": return "#ffcc40";
    case "BEDROCK": return "#444";
    default: return "#ccc";
  }
}
