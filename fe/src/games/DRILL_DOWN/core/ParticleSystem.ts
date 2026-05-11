import {
  PARTICLE_GRAVITY,
  PARTICLE_INITIAL_VX_MAX,
  PARTICLE_INITIAL_VY,
  PARTICLE_LIFETIME_MS,
  PARTICLES_PER_BLOCK,
} from "./constants";

/**
 * 파편 입자.
 * 위치/속도는 셀 단위(부동소수). 렌더러가 blockPx 곱해서 픽셀 변환.
 *
 * 카메라가 따라 스크롤해도 입자 셀 좌표는 그대로라 자연스럽게 화면 밖으로 흘러감.
 */
export interface Particle {
  /** 가로 셀 좌표 (0..GRID_WIDTH). */
  col: number;
  /** 세로 셀 좌표 = 깊이. world 좌표. */
  depth: number;
  /** 가로 속도(cells/sec). */
  vc: number;
  /** 세로 속도(cells/sec). */
  vd: number;
  color: string;
  bornAt: number;
  lifetime: number;
  size: number;   // 셀 단위 크기(시각). 0.05 ~ 0.15
}

/**
 * 확장되는 링 플래시. BOMB 폭발(big=true)·일반 클러스터 시작(big=false)에서 spawn.
 */
interface Flash {
  col: number;       // 셀 중심
  depth: number;     // 셀 중심
  bornAt: number;
  lifetime: number;
  color: string;
  big: boolean;
}

/**
 * 파편 시스템 + 플래시.
 *
 * 책임:
 *  - 블록 파괴 시 spawn() → 입자
 *  - BOMB / 클러스터 시작 시 spawnFlash() → 확장 링
 *  - tick(now, dt) → 중력/수명
 *  - draw → 셀 좌표 → 픽셀 변환
 */
export class ParticleSystem {
  private particles: Particle[] = [];
  private flashes: Flash[] = [];

  /**
   * (col, depth) 셀 중심에서 파편 생성.
   * color는 BlockType별 톤(렌더러 팔레트 참조해서 호출자가 정함).
   */
  spawn(col: number, depth: number, color: string, now: number, count = PARTICLES_PER_BLOCK): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        col: col + 0.5 + (Math.random() - 0.5) * 0.3,
        depth: depth + 0.5 + (Math.random() - 0.5) * 0.3,
        vc: (Math.random() - 0.5) * 2 * PARTICLE_INITIAL_VX_MAX,
        vd: PARTICLE_INITIAL_VY + Math.random() * 4, // 위로 튐 + 약간 변동
        color,
        bornAt: now,
        lifetime: PARTICLE_LIFETIME_MS + Math.random() * 250,
        size: 0.08 + Math.random() * 0.07,
      });
    }
  }

  /** 폭탄 폭발 — 더 많은 입자, 강한 초기 속도. */
  spawnBurst(col: number, depth: number, color: string, now: number): void {
    this.spawn(col, depth, color, now, PARTICLES_PER_BLOCK * 2);
  }

  /** 링 플래시 — BOMB(big) / 일반 클러스터(small). */
  spawnFlash(col: number, depth: number, color: string, now: number, big: boolean): void {
    this.flashes.push({
      col: col + 0.5,
      depth: depth + 0.5,
      bornAt: now,
      lifetime: big ? 320 : 180,
      color,
      big,
    });
  }

  tick(now: number, dt: number): void {
    this.particles = this.particles.filter((p) => now - p.bornAt < p.lifetime);
    this.flashes = this.flashes.filter((f) => now - f.bornAt < f.lifetime);

    for (const p of this.particles) {
      p.vd += PARTICLE_GRAVITY * dt;
      p.col += p.vc * dt;
      p.depth += p.vd * dt;
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    blockPx: number,
    cameraOffsetY: number,
    now: number,
  ): void {
    // 플래시 먼저 (입자보다 뒤편)
    for (const f of this.flashes) {
      const age = (now - f.bornAt) / f.lifetime;
      const eased = 1 - (1 - age) * (1 - age); // ease-out
      const maxR = f.big ? 1.9 : 0.8;
      const radius = eased * maxR * blockPx;
      const alpha = Math.max(0, 1 - age);
      const cx = f.col * blockPx;
      const cy = f.depth * blockPx + cameraOffsetY;

      ctx.globalAlpha = alpha * (f.big ? 0.85 : 0.55);
      ctx.strokeStyle = f.color;
      ctx.lineWidth = blockPx * (f.big ? 0.08 : 0.05);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      if (f.big) {
        // 폭탄 내부 글로우
        ctx.globalAlpha = alpha * 0.4;
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 입자
    for (const p of this.particles) {
      const age = (now - p.bornAt) / p.lifetime;
      const alpha = Math.max(0, 1 - age);
      const sizePx = p.size * blockPx;
      const x = p.col * blockPx - sizePx / 2;
      const y = p.depth * blockPx + cameraOffsetY - sizePx / 2;

      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(x, y, sizePx, sizePx);
    }
    ctx.globalAlpha = 1;
  }

  count(): number {
    return this.particles.length + this.flashes.length;
  }
}
