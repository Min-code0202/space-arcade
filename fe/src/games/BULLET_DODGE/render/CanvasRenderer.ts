import type { GameSnapshot } from '../core/BulletDodgeGame';
import {
  BULLET_RADIUS,
  BULLET_VISUAL_HEIGHT,
  BULLET_VISUAL_WIDTH,
  PLAYER_RADIUS,
  PLAYER_VISUAL_HEIGHT,
  PLAYER_VISUAL_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../core/constants';
import { SeededRandom } from '../utils/SeededRandom';
import type { AssetLoader } from './AssetLoader';
import type { GameAssetKey } from './assetRegistry';
import { StarField } from './StarField';

/**
 * 렌더러 색상/시각 스타일.
 * 이미지 로드 실패 시 fallback 그리기와 배너 색상에 사용.
 * 배경색은 StarField가 그라디언트로 처리하므로 여기엔 없음.
 */
const COLORS = {
  playerFallback: '#00ffcc',
  bulletFallback: '#ff4444',
  bulletGlow: '#ff4444',
  bannerDefault: '#ffffff',
  bannerDanger: '#ff4444',
  bannerSuccess: '#00ffcc',
  bannerWarning: '#ffcc00',
  hitboxDebug: 'rgba(255, 0, 0, 0.4)',
} as const;

export interface CanvasRendererOptions {
  /** 로드된 에셋을 보유한 로더. 없으면 fallback 모드로 동작. */
  assets?: AssetLoader<GameAssetKey>;
  /** true면 히트박스를 빨갛게 오버레이 (개발 중 디버깅용). */
  showHitbox?: boolean;
}

/**
 * Canvas 2D 렌더러.
 *
 * [이미지 있을 때]
 *   - 플레이어: player.png를 PLAYER_VISUAL_WIDTH/HEIGHT 크기로 중앙 렌더
 *   - 총알: bullet.png를 진행 방향으로 회전시켜 렌더
 *
 * [이미지 없을 때 / 로드 실패]
 *   - 기존 원 그리기로 fallback. 게임이 멈추지 않는다.
 *
 * [히트박스 디버그]
 *   - showHitbox=true면 실제 충돌 판정 영역을 빨간 원으로 오버레이.
 *   - 비주얼이 실제 충돌 판정과 얼마나 다른지 한눈에 확인 가능.
 */
export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;
  private readonly dpr: number;
  private readonly assets: AssetLoader<GameAssetKey> | undefined;
  private readonly starField: StarField;
  private showHitbox: boolean;
  private readonly resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, options: CanvasRendererOptions = {}) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CanvasRenderer: 2D context를 가져올 수 없습니다');
    }
    this.canvas = canvas;
    this.ctx = ctx;
    this.dpr = window.devicePixelRatio || 1;
    this.assets = options.assets;
    this.showHitbox = options.showHitbox ?? false;

    // CSS 크기는 부모가 결정 (4:3 비율 유지하며 viewport 채움).
    // ResizeObserver로 표시 크기 변경을 감지하여 internal pixel + ctx scale을 동기화.
    this.syncCanvasToDisplaySize();
    this.resizeObserver = new ResizeObserver(() => this.syncCanvasToDisplaySize());
    this.resizeObserver.observe(canvas);

    // 별 배치용 시드는 별도로 생성. 게임 로직의 RNG와 독립.
    // 시각적 다양성만 원하므로 Date.now()로 매번 다르게.
    this.starField = new StarField(ctx, new SeededRandom(Date.now()));
  }

  /** 외부에서 명시적으로 호출하여 정리. React unmount 시 사용. */
  dispose(): void {
    this.resizeObserver.disconnect();
  }

  /**
   * canvas의 표시 크기(getBoundingClientRect)에 맞춰 internal 픽셀 수와 ctx scale을 갱신.
   *
   * [동작]
   *   게임 좌표는 항상 WORLD_WIDTH × WORLD_HEIGHT (800×600).
   *   화면 표시 크기가 1600×1200이면 ctx.scale(1600/800, 1200/600) = scale(2, 2).
   *   따라서 모든 그리기 코드는 게임 좌표(0~800, 0~600) 기준 그대로 동작.
   *
   * [HiDPI]
   *   internal 픽셀에 dpr까지 곱해서 retina 디스플레이에서도 선명하게.
   */
  private syncCanvasToDisplaySize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return; // mount 직후 등

    const displayWidth = Math.round(rect.width);
    const displayHeight = Math.round(rect.height);
    const internalWidth = Math.round(displayWidth * this.dpr);
    const internalHeight = Math.round(displayHeight * this.dpr);

    if (
      this.canvas.width === internalWidth &&
      this.canvas.height === internalHeight
    ) {
      return;
    }

    this.canvas.width = internalWidth;
    this.canvas.height = internalHeight;
    // canvas.width 할당 시 ctx 변환행렬이 reset되므로 매번 새로 적용.
    const scaleX = (displayWidth / WORLD_WIDTH) * this.dpr;
    const scaleY = (displayHeight / WORLD_HEIGHT) * this.dpr;
    this.ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  }

  /** 외부에서 토글 가능. 개발 HUD에 토글 버튼 붙일 때 사용. */
  setShowHitbox(value: boolean): void {
    this.showHitbox = value;
  }

  /**
   * 한 프레임 그리기.
   * @param snapshot 게임 상태
   * @param dt 직전 프레임으로부터의 경과 시간(초). 배경 별 이동 계산용.
   */
  render(snapshot: GameSnapshot, dt: number): void {
    // 배경 먼저 — 그라디언트 + 별. clear도 여기서 함께 처리됨.
    this.starField.render(this.ctx, dt);

    this.drawBullets(snapshot);  // 총알을 먼저 그려서 플레이어가 위에 오도록
    this.drawPlayer(snapshot);
    if (this.showHitbox) {
      this.drawHitboxes(snapshot);
    }
    this.drawOverlayText(snapshot);
  }

  // ============================================================
  //  그리기 단계
  // ============================================================

  // clear는 더 이상 사용되지 않음 (StarField가 그라디언트로 배경을 채움)

  private drawPlayer(snapshot: GameSnapshot): void {
    const { player } = snapshot;
    const img = this.assets?.get('player');
    const ctx = this.ctx;

    if (img) {
      // 이미지 중심을 플레이어 position에 맞춰 배치
      ctx.drawImage(
        img,
        player.position.x - PLAYER_VISUAL_WIDTH / 2,
        player.position.y - PLAYER_VISUAL_HEIGHT / 2,
        PLAYER_VISUAL_WIDTH,
        PLAYER_VISUAL_HEIGHT,
      );
    } else {
      // Fallback: 기존 원 + glow
      ctx.save();
      ctx.shadowBlur = 15;
      ctx.shadowColor = COLORS.playerFallback;
      ctx.fillStyle = COLORS.playerFallback;
      ctx.beginPath();
      ctx.arc(player.position.x, player.position.y, PLAYER_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBullets(snapshot: GameSnapshot): void {
    const img = this.assets?.get('bullet');
    const ctx = this.ctx;

    if (img) {
      for (const b of snapshot.bullets) {
        // 속도 벡터로부터 진행 방향 각도 계산.
        // 원본 이미지가 "위에서 아래로 떨어지는 세로 빔" 모양이므로
        // 기본 방향(위쪽, -π/2)을 보정하기 위해 +π/2를 더해준다.
        // 이렇게 하면 이미지의 "아래쪽 끝"이 총알의 진행 방향을 가리킨다.
        const angle = Math.atan2(b.velocity.y, b.velocity.x) + Math.PI / 2;

        ctx.save();
        ctx.translate(b.position.x, b.position.y);
        ctx.rotate(angle);
        ctx.drawImage(
          img,
          -BULLET_VISUAL_WIDTH / 2,
          -BULLET_VISUAL_HEIGHT / 2,
          BULLET_VISUAL_WIDTH,
          BULLET_VISUAL_HEIGHT,
        );
        ctx.restore();
      }
    } else {
      // Fallback: 기존 빨간 원 + glow
      ctx.save();
      ctx.shadowBlur = 5;
      ctx.shadowColor = COLORS.bulletGlow;
      ctx.fillStyle = COLORS.bulletFallback;
      for (const b of snapshot.bullets) {
        ctx.beginPath();
        ctx.arc(b.position.x, b.position.y, BULLET_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * 히트박스 디버그 오버레이.
   * 비주얼 크기와 실제 충돌 판정이 얼마나 다른지 시각적으로 확인.
   * 개발 중에만 켜고 프로덕션에선 끄는 용도.
   */
  private drawHitboxes(snapshot: GameSnapshot): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = COLORS.hitboxDebug;

    ctx.beginPath();
    ctx.arc(
      snapshot.player.position.x,
      snapshot.player.position.y,
      PLAYER_RADIUS,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    for (const b of snapshot.bullets) {
      ctx.beginPath();
      ctx.arc(b.position.x, b.position.y, BULLET_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawOverlayText(snapshot: GameSnapshot): void {
    if (!snapshot.bannerText) return;

    // 페이즈 전환 배너("Phase 1!" 등)는 그리지 않는다.
    // 화면 중앙에 큼지막하게 떠서 잠깐이지만 총알을 가려 회피를 방해함.
    // 카운트다운/사망/클리어 같은 다른 배너는 그대로 유지.
    if (
      snapshot.phase === 'PLAYING' &&
      snapshot.bannerText.startsWith('Phase')
    ) {
      return;
    }

    const color = this.pickBannerColor(snapshot);
    const lines = snapshot.bannerText.split('\n');
    const ctx = this.ctx;

    ctx.save();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 48px Pretendard, sans-serif';
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';

    const lineHeight = 56;
    const totalHeight = lineHeight * lines.length;
    const startY = WORLD_HEIGHT / 2 - totalHeight / 2 + lineHeight / 2;

    lines.forEach((line: string, i: number) => {
      ctx.fillText(line, WORLD_WIDTH / 2, startY + i * lineHeight);
    });

    ctx.restore();
  }

  private pickBannerColor(snapshot: GameSnapshot): string {
    if (snapshot.phase === 'DEAD') return COLORS.bannerDanger;
    if (snapshot.phase === 'CLEARED') return COLORS.bannerSuccess;
    if (snapshot.phase === 'PLAYING' && snapshot.bannerText?.startsWith('Phase')) {
      return COLORS.bannerWarning;
    }
    return COLORS.bannerDefault;
  }
}