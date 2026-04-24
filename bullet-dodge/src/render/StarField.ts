import {
  BACKGROUND_GRADIENT,
  NEBULAE,
  STAR_LAYERS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../core/constants';
import type { SeededRandom } from '../utils/SeededRandom';

/**
 * 한 별의 상태. 위치 + 크기 + 투명도 + 후광 여부.
 */
interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
  glow: boolean;
}

/** 같은 원근 거리의 별 그룹. */
interface StarLayer {
  stars: Star[];
  speedPerSec: number;
}

/**
 * 사전 생성된 성운 스프라이트.
 * 매 프레임 radialGradient를 다시 만드는 건 비용이 크므로
 * 오프스크린 캔버스에 한 번 그려두고 이후에는 drawImage로 복사.
 */
interface NebulaSprite {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
}

/**
 * 우주 배경 렌더링 컴포넌트.
 *
 * [레이어 구성 (아래에서 위로)]
 * 1. 그라디언트 베이스 (짙은 남색, 위→아래 약간 변화)
 * 2. 성운 덩어리 (radialGradient로 그려둔 스프라이트 배치)
 * 3. 별들 (3레이어, 크기/밝기/속도 다양)
 *
 * [디자인 의도]
 * 실제 일러스트 배경 이미지 느낌을 코드로 재현.
 * 성운은 고정, 별만 흐름 — 시선 피로 없이 움직임 연출.
 *
 * [성능 최적화]
 * - 그라디언트: 생성자에서 1회 생성해 재사용
 * - 성운: 오프스크린 캔버스에 사전 렌더링 → drawImage (매우 빠름)
 * - 별 후광: shadowBlur 대신 radialGradient로 오프스크린에 미리 그림
 */
export class StarField {
  private readonly bgGradient: CanvasGradient;
  private readonly nebulae: NebulaSprite[];
  private readonly glowStarSprite: HTMLCanvasElement;
  private readonly layers: StarLayer[];

  constructor(ctx: CanvasRenderingContext2D, rng: SeededRandom) {
    // 1. 배경 그라디언트 (1회 생성)
    this.bgGradient = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    this.bgGradient.addColorStop(0, BACKGROUND_GRADIENT.top);
    this.bgGradient.addColorStop(1, BACKGROUND_GRADIENT.bottom);

    // 2. 성운 스프라이트 사전 렌더링
    this.nebulae = NEBULAE.map((cfg) => {
      const size = cfg.radius * 2;
      const canvas = createOffscreenCanvas(size, size);
      const nctx = canvas.getContext('2d');
      if (nctx) {
        const grad = nctx.createRadialGradient(
          cfg.radius, cfg.radius, 0,
          cfg.radius, cfg.radius, cfg.radius,
        );
        // 중심은 설정 색 * alpha, 바깥은 완전 투명
        grad.addColorStop(0, withAlpha(cfg.color, cfg.alpha));
        grad.addColorStop(0.5, withAlpha(cfg.color, cfg.alpha * 0.4));
        grad.addColorStop(1, withAlpha(cfg.color, 0));
        nctx.fillStyle = grad;
        nctx.fillRect(0, 0, size, size);
      }
      return {
        canvas,
        x: cfg.xRatio * WORLD_WIDTH - cfg.radius,
        y: cfg.yRatio * WORLD_HEIGHT - cfg.radius,
      };
    });

    // 3. 후광 별 스프라이트 (한 장으로 공용)
    // 모든 큰 별이 같은 후광 모양을 쓰도록 해서 비용 1회로 끝.
    this.glowStarSprite = createGlowStarSprite(16);

    // 4. 별 배치
    this.layers = STAR_LAYERS.map((cfg) => {
      const stars: Star[] = [];
      for (let i = 0; i < cfg.count; i++) {
        stars.push({
          x: rng.nextRange(0, WORLD_WIDTH),
          y: rng.nextRange(0, WORLD_HEIGHT),
          size: rng.nextRange(cfg.sizeMin, cfg.sizeMax),
          alpha: cfg.alpha,
          glow: cfg.glow,
        });
      }
      return { stars, speedPerSec: cfg.speedPerSec };
    });
  }

  /** 매 프레임 호출. 배경 전체 렌더링. */
  render(ctx: CanvasRenderingContext2D, dt: number): void {
    // 레이어 1: 그라디언트 베이스
    ctx.fillStyle = this.bgGradient;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 레이어 2: 성운 (고정, 사전 렌더링된 스프라이트)
    for (const n of this.nebulae) {
      ctx.drawImage(n.canvas, n.x, n.y);
    }

    // 레이어 3: 별들 (움직임)
    for (const layer of this.layers) {
      this.updateAndDrawLayer(ctx, layer, dt);
    }
  }

  private updateAndDrawLayer(
    ctx: CanvasRenderingContext2D,
    layer: StarLayer,
    dt: number,
  ): void {
    const move = layer.speedPerSec * dt;
    const first = layer.stars[0];
    if (!first) return;

    ctx.save();

    if (first.glow) {
      // 후광 있는 큰 별: 사전 렌더링된 스프라이트 사용
      ctx.globalAlpha = first.alpha;
      const sprite = this.glowStarSprite;
      const spriteSize = sprite.width;
      for (const star of layer.stars) {
        this.advanceStar(star, move);
        const drawSize = star.size * 4; // 후광 포함 크기
        ctx.drawImage(
          sprite,
          star.x - drawSize / 2,
          star.y - drawSize / 2,
          drawSize,
          drawSize,
        );
      }
      // sprite 사용 경고 회피용 참조
      void spriteSize;
    } else {
      // 일반 별: 단순 fillRect (빠름)
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = first.alpha;
      for (const star of layer.stars) {
        this.advanceStar(star, move);
        if (star.size < 1.3) {
          ctx.fillRect(star.x, star.y, star.size, star.size);
        } else {
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.size / 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  /** 별 위치 갱신 + 화면 밖 나가면 위쪽 재배치. */
  private advanceStar(star: Star, move: number): void {
    star.y += move;
    if (star.y > WORLD_HEIGHT + star.size) {
      star.y = -star.size;
      // 배경 별의 x 재배치는 시뮬레이션과 무관하므로 Math.random 허용
      star.x = Math.random() * WORLD_WIDTH;
    }
  }
}

// ============================================================
//  헬퍼
// ============================================================

/** 오프스크린 캔버스 생성. */
function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * hex 색상(#RRGGBB)에 alpha를 입혀 rgba 문자열로 변환.
 * 간단 구현 — #RRGGBB 형식만 지원.
 */
function withAlpha(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * 후광이 있는 별 모양 스프라이트 생성.
 * 중앙 흰색 → 바깥으로 투명. radialGradient 한 번만 생성.
 *
 * @param baseSize 결과 캔버스 한 변 크기(px). 실제 그릴 때 축소/확대 가능.
 */
function createGlowStarSprite(baseSize: number): HTMLCanvasElement {
  const canvas = createOffscreenCanvas(baseSize, baseSize);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const center = baseSize / 2;
  const grad = ctx.createRadialGradient(center, center, 0, center, center, center);
  grad.addColorStop(0,    'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.15, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.4,  'rgba(200, 220, 255, 0.25)');
  grad.addColorStop(1,    'rgba(200, 220, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, baseSize, baseSize);
  return canvas;
}