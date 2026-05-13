import { BLOCK_TAP_COST, GRID_WIDTH } from "../core/constants";
import type { GameState, PlayerPose } from "../core/GameState";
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
 * 블록:
 *  - 전부 절차적 렌더(시트 없음). 타입별 전용 그리기 함수가 gradient·bevel·texture로
 *    시인성을 만들고, BOMB/MAGMA는 `now` 기반으로 미세 펄스.
 *
 * 추가:
 *  - 파편 입자 그리기 (ParticleSystem이 위치/색 보유)
 *  - 폭발 셰이크: shakeUntil/shakeAmount로 카메라 x/y 흔들기
 */
export interface PlayerSprites {
  idle?: HTMLImageElement | null;
  drillingDown?: HTMLImageElement | null;
  drillingSide1?: HTMLImageElement | null;
  drillingSide2?: HTMLImageElement | null;
  falling?: HTMLImageElement | null;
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
    // canvas size 변경 시 ctx state가 리셋됨 — 픽셀아트가 흐려지지 않도록 매번 끔.
    this.ctx.imageSmoothingEnabled = false;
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
        this.drawBlock(x, y, blockPx, cell.type, cell.tapCount, now);
      }
    }

    // 입자
    particles.draw(ctx, blockPx, cameraOffsetY, now);

    // 플레이어 — 시각 상태에 따라 포즈 선택. idle bob 효과.
    const visual = state.getVisualState(now);
    this.drawPlayer(state.playerCol * blockPx, playerScreenY, blockPx, visual, now);

    ctx.restore();

    // HUD는 흔들리지 않게 restore 후
    this.drawHud(state, w);

    if (state.isStunned(now)) {
      ctx.fillStyle = "rgba(255, 107, 0, 0.18)";
      ctx.fillRect(0, 0, w, h);
    }
  }

  /**
   * 타입별 전용 함수로 dispatch.
   * 시인성 원칙:
   *   - DIRT/SAND: 입자 텍스처 + 따뜻한 톤. 부드러움/푸석푸석함.
   *   - ROCK/HARD: gradient bevel + 균열선. 단단함의 명도 차이로 구분.
   *   - BEDROCK: 검정 base + 차가운 청회색 chevron. 부술 수 없는 무게감.
   *   - BOMB/MAGMA: now 기반 펄스 + radial glow. 위험 신호.
   */
  private drawBlock(
    x: number,
    y: number,
    size: number,
    type: BlockType,
    tapCount: number,
    now: number,
  ): void {
    switch (type) {
      case "DIRT":    this.drawDirt(x, y, size); break;
      case "SAND":    this.drawSand(x, y, size); break;
      case "ROCK":    this.drawRock(x, y, size); break;
      case "HARD":    this.drawHard(x, y, size); break;
      case "BEDROCK": this.drawBedrock(x, y, size); break;
      case "BOMB":    this.drawBomb(x, y, size, now); break;
      case "MAGMA":   this.drawMagma(x, y, size, now); break;
      default: return;
    }
    this.drawBlockOverlay(x, y, size, type, tapCount);
  }

  /** 셀 경계 외곽선 + 굴착 누적(taps) 진행도 darken. */
  private drawBlockOverlay(
    x: number,
    y: number,
    size: number,
    type: BlockType,
    tapCount: number,
  ): void {
    const { ctx } = this;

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

  /** DIRT — 따뜻한 갈색 흙. 위→아래 명도 gradient + 입자 텍스처 + 큰 자갈 2개. */
  private drawDirt(x: number, y: number, size: number): void {
    const { ctx } = this;
    const g = ctx.createLinearGradient(x, y, x, y + size);
    g.addColorStop(0, "#a06a36");
    g.addColorStop(1, "#6e4520");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
    this.drawGrainTexture(x, y, size, "#5a3618", "#c89460");
    // 큰 자갈 — deterministic 위치 2개
    const h = cellHash(x, y);
    ctx.fillStyle = "rgba(40, 22, 8, 0.55)";
    const r1 = size * 0.13;
    ctx.beginPath();
    ctx.arc(
      x + size * (0.25 + ((h >>> 0) % 50) / 200),
      y + size * (0.55 + (((h >>> 8) & 0xff) % 30) / 200),
      r1, 0, Math.PI * 2,
    );
    ctx.fill();
    ctx.beginPath();
    ctx.arc(
      x + size * (0.7 + (((h >>> 16) & 0xff) % 40) / 300),
      y + size * (0.3 + (((h >>> 24) & 0xff) % 30) / 200),
      r1 * 0.7, 0, Math.PI * 2,
    );
    ctx.fill();
  }

  /** SAND — 황톳빛. dune 느낌의 가로 ripple 2줄 + 밝은 grain. */
  private drawSand(x: number, y: number, size: number): void {
    const { ctx } = this;
    const g = ctx.createLinearGradient(x, y, x, y + size);
    g.addColorStop(0, "#f4d68a");
    g.addColorStop(1, "#c89a4e");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
    this.drawGrainTexture(x, y, size, "#a87a30", "#fff1c0");
    // ripple — 살짝 곡선 느낌의 가로선 2개
    ctx.strokeStyle = "rgba(120, 80, 30, 0.32)";
    ctx.lineWidth = Math.max(1, size * 0.04);
    ctx.beginPath();
    ctx.moveTo(x + size * 0.12, y + size * 0.38);
    ctx.quadraticCurveTo(x + size * 0.5, y + size * 0.30, x + size * 0.88, y + size * 0.40);
    ctx.moveTo(x + size * 0.10, y + size * 0.72);
    ctx.quadraticCurveTo(x + size * 0.5, y + size * 0.66, x + size * 0.90, y + size * 0.74);
    ctx.stroke();
  }

  /** ROCK — 회색 돌. bevel(top-left 밝음) + 균열선 + 흰 highlight 픽셀. */
  private drawRock(x: number, y: number, size: number): void {
    const { ctx } = this;
    const g = ctx.createLinearGradient(x, y, x + size, y + size);
    g.addColorStop(0, "#9a9a9a");
    g.addColorStop(0.5, "#7a7a7a");
    g.addColorStop(1, "#4f4f4f");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
    // 균열 — deterministic 2개
    const h = cellHash(x, y);
    ctx.strokeStyle = "rgba(30, 30, 30, 0.55)";
    ctx.lineWidth = Math.max(1, size * 0.05);
    ctx.beginPath();
    const a1 = ((h >>> 0) % 100) / 100;
    ctx.moveTo(x + size * (0.15 + a1 * 0.2), y + size * 0.18);
    ctx.lineTo(x + size * (0.45 + a1 * 0.1), y + size * 0.62);
    ctx.lineTo(x + size * (0.30 + a1 * 0.15), y + size * 0.88);
    ctx.stroke();
    ctx.beginPath();
    const a2 = (((h >>> 12) & 0xff) % 100) / 100;
    ctx.moveTo(x + size * (0.62 + a2 * 0.1), y + size * 0.10);
    ctx.lineTo(x + size * (0.78 + a2 * 0.08), y + size * 0.55);
    ctx.stroke();
    // 좌상단 highlight
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    ctx.fillRect(x + size * 0.08, y + size * 0.08, size * 0.18, size * 0.06);
  }

  /** HARD — 진한 회색 단단 돌. 어두운 bevel + 굵은 cross 균열 + 광물 specks 2개. */
  private drawHard(x: number, y: number, size: number): void {
    const { ctx } = this;
    const g = ctx.createLinearGradient(x, y, x + size, y + size);
    g.addColorStop(0, "#4d4f55");
    g.addColorStop(0.55, "#2e3036");
    g.addColorStop(1, "#16181c");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
    // 굵은 cross crack
    ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
    ctx.lineWidth = Math.max(1.2, size * 0.07);
    ctx.beginPath();
    ctx.moveTo(x + size * 0.18, y + size * 0.25);
    ctx.lineTo(x + size * 0.55, y + size * 0.50);
    ctx.lineTo(x + size * 0.42, y + size * 0.82);
    ctx.moveTo(x + size * 0.55, y + size * 0.50);
    ctx.lineTo(x + size * 0.84, y + size * 0.30);
    ctx.stroke();
    // 광물 specks (밝은 점 2개) — deterministic
    const h = cellHash(x, y);
    ctx.fillStyle = "rgba(220, 230, 255, 0.85)";
    const sp = size * 0.06;
    ctx.fillRect(
      x + size * (0.22 + ((h >>> 0) % 40) / 200),
      y + size * (0.30 + (((h >>> 8) & 0xff) % 40) / 200),
      sp, sp,
    );
    ctx.fillRect(
      x + size * (0.65 + (((h >>> 16) & 0xff) % 30) / 200),
      y + size * (0.72 + (((h >>> 24) & 0xff) % 20) / 200),
      sp * 0.8, sp * 0.8,
    );
    // 좌상단 짙은 highlight
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(x + size * 0.06, y + size * 0.06, size * 0.16, size * 0.05);
  }

  /** BEDROCK — 거의 검정. 차가운 청회색 chevron 패턴으로 "부술 수 없음" 분위기. */
  private drawBedrock(x: number, y: number, size: number): void {
    const { ctx } = this;
    const g = ctx.createLinearGradient(x, y, x, y + size);
    g.addColorStop(0, "#1c1f26");
    g.addColorStop(1, "#04060a");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
    // chevron — 두 줄 굵은 ▼
    ctx.strokeStyle = "rgba(110, 130, 170, 0.32)";
    ctx.lineWidth = Math.max(1.5, size * 0.07);
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x + size * 0.18, y + size * 0.32);
    ctx.lineTo(x + size * 0.50, y + size * 0.50);
    ctx.lineTo(x + size * 0.82, y + size * 0.32);
    ctx.moveTo(x + size * 0.18, y + size * 0.62);
    ctx.lineTo(x + size * 0.50, y + size * 0.80);
    ctx.lineTo(x + size * 0.82, y + size * 0.62);
    ctx.stroke();
    // 좌상단 차가운 sheen
    ctx.fillStyle = "rgba(140, 180, 220, 0.10)";
    ctx.fillRect(x + size * 0.06, y + size * 0.06, size * 0.22, size * 0.05);
  }

  /**
   * BOMB — 원형 폭탄 실루엣. radial 빨간 코어 + 셀 가장자리는 검정 사각으로 둘러
   * 셀-경계는 유지하되 시각 중심은 구가 되도록.
   * now 기반 펄스: 코어 밝기가 1.5Hz로 깜빡임.
   */
  private drawBomb(x: number, y: number, size: number, now: number): void {
    const { ctx } = this;
    // base 사각형 — 셀 형태 유지
    ctx.fillStyle = "#0d0d0d";
    ctx.fillRect(x, y, size, size);
    // 펄스 (0~1)
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0095);
    const cx = x + size * 0.5;
    const cy = y + size * 0.55;
    const r = size * 0.42;
    // outer red glow
    const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.15);
    glow.addColorStop(0, `rgba(255, 90, 50, ${0.55 + pulse * 0.35})`);
    glow.addColorStop(0.55, `rgba(180, 30, 20, ${0.25 + pulse * 0.20})`);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, size, size);
    // 검정 sphere
    ctx.fillStyle = "#141414";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // 좌상단 highlight (구 느낌)
    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    ctx.beginPath();
    ctx.arc(cx - r * 0.35, cy - r * 0.35, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    // 빨간 코어 ✦
    ctx.fillStyle = `rgba(255, ${110 + Math.floor(pulse * 90)}, 60, ${0.85 + pulse * 0.15})`;
    ctx.font = `bold ${Math.floor(size * 0.46)}px Pretendard, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("✦", cx, cy);
    // 위쪽 fuse 스파크
    const sparkR = size * (0.06 + pulse * 0.04);
    ctx.fillStyle = `rgba(255, 220, 120, ${0.7 + pulse * 0.3})`;
    ctx.beginPath();
    ctx.arc(cx + r * 0.55, cy - r * 0.85, sparkR, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * MAGMA — 흐르는 용암. 위→아래 hot gradient + radial 펄스 코어 + bubble specks.
   * now 기반 펄스: 0.9Hz로 중심 yellow가 호흡, bubble은 deterministic 위치.
   */
  private drawMagma(x: number, y: number, size: number, now: number): void {
    const { ctx } = this;
    // base gradient — 위가 더 밝음
    const g = ctx.createLinearGradient(x, y, x, y + size);
    g.addColorStop(0, "#ff9333");
    g.addColorStop(0.55, "#e44a16");
    g.addColorStop(1, "#7a1404");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
    // 펄스 코어 — radial 노란 중심
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0058);
    const cx = x + size * 0.5;
    const cy = y + size * 0.48;
    const r = size * (0.34 + pulse * 0.08);
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    core.addColorStop(0, `rgba(255, 255, 200, ${0.85 + pulse * 0.15})`);
    core.addColorStop(0.45, "rgba(255, 200, 80, 0.55)");
    core.addColorStop(1, "rgba(255, 100, 30, 0)");
    ctx.fillStyle = core;
    ctx.fillRect(x, y, size, size);
    // bubbles — 3개 deterministic 위치, 작은 yellow dots
    const h = cellHash(x, y);
    ctx.fillStyle = "rgba(255, 240, 170, 0.85)";
    const bRad = size * 0.05;
    for (let i = 0; i < 3; i++) {
      const hh = ((h >>> (i * 7)) | 0) >>> 0;
      const bx = x + size * (0.18 + ((hh % 100) / 100) * 0.64);
      const by = y + size * (0.20 + (((hh >>> 7) % 100) / 100) * 0.60);
      ctx.beginPath();
      ctx.arc(bx, by, bRad * (0.7 + (i % 2) * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    // 표면 ripple — 위쪽에 가로 밝은 선
    ctx.strokeStyle = `rgba(255, 230, 150, ${0.30 + pulse * 0.25})`;
    ctx.lineWidth = Math.max(1, size * 0.04);
    ctx.beginPath();
    ctx.moveTo(x + size * 0.12, y + size * 0.22);
    ctx.quadraticCurveTo(x + size * 0.5, y + size * 0.14, x + size * 0.88, y + size * 0.22);
    ctx.stroke();
  }

  /**
   * 플레이어 1칸 크기. screenY는 플레이어가 딛고 선 위치(=row=depth 셀의 *상단*).
   * 셀 자체는 screenY-size 부터 screenY 까지.
   *
   * visual state로 포즈 결정 (idle / drillingDown / drillingSide / falling / stunned).
   * facing='left'면 가로 미러. 모든 포즈에 idle bob(미세 y 오프셋) 적용.
   * 스프라이트가 주입돼있으면 그걸로, 아니면 procedural fallback.
   */
  private drawPlayer(
    worldX: number,
    screenY: number,
    size: number,
    visual: { pose: PlayerPose; facing: "left" | "right" },
    now: number,
  ): void {
    const sprite = this.pickPlayerSprite(visual.pose, now);
    // 호흡 bob — idle은 크게(±1.6%), 그 외는 작게(±0.7%). 1.6Hz/0.8Hz로 변주.
    const bobAmp = visual.pose === "idle" ? size * 0.016 : size * 0.007;
    const bobFreq = visual.pose === "idle" ? 0.0017 : 0.0028;
    const bobY = Math.sin(now * bobFreq) * bobAmp;

    if (sprite) {
      this.drawPlayerSprite(sprite, worldX, screenY + bobY, size, visual.facing);
      return;
    }
    this.drawPlayerProcedural(worldX, screenY + bobY, size);
  }

  /** 포즈 → 스프라이트 선택. drillingSide는 시간으로 1↔2 frame swap. */
  private pickPlayerSprite(pose: PlayerPose, now: number): HTMLImageElement | null | undefined {
    const s = this.playerSprites;
    switch (pose) {
      case "stunned":      return s.stunned ?? s.idle;
      case "falling":      return s.falling ?? s.idle;
      case "drillingDown": return s.drillingDown ?? s.idle;
      case "drillingSide": {
        const frame = Math.floor(now / 110) % 2;
        const swap = frame === 0 ? s.drillingSide1 : s.drillingSide2;
        return swap ?? s.drillingSide1 ?? s.drillingSide2 ?? s.idle;
      }
      case "idle":
      default:             return s.idle;
    }
  }

  /** 스프라이트 — 캐릭터 PNG가 세로로 길어서 1.4셀 높이로 그려 그리드 위로 머리가 살짝 튀어나옴. */
  private drawPlayerSprite(
    sprite: HTMLImageElement,
    worldX: number,
    screenY: number,
    size: number,
    facing: "left" | "right",
  ): void {
    const { ctx } = this;
    const drawH = size * 1.4;
    const drawW = size * (sprite.width / sprite.height) * 1.4;
    const x = worldX + (size - drawW) / 2;
    const y = screenY - drawH;
    if (facing === "left") {
      ctx.save();
      ctx.translate(x + drawW, y);
      ctx.scale(-1, 1);
      ctx.drawImage(sprite, 0, 0, drawW, drawH);
      ctx.restore();
    } else {
      ctx.drawImage(sprite, x, y, drawW, drawH);
    }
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

/**
 * 셀(x,y) → 32bit hash. 카메라 스크롤해도 같은 셀은 같은 패턴 → 자갈/specks/bubbles 위치 안정.
 * (floor x,y의 곱-XOR — 단순하지만 시각용으로 충분.)
 */
function cellHash(x: number, y: number): number {
  return ((Math.floor(x) * 73856093) ^ (Math.floor(y) * 19349663)) >>> 0;
}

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
