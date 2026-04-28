import { PHASE as P } from './constants.js';

export class ParticleSystem {
  constructor() {
    this.particles     = [];
    this._ambientTimer = 0;
  }

  emitHit(x, y) {
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd   = 80 + Math.random() * 220;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 80,
        gravity: 500, life: 0.35 + Math.random() * 0.25, maxLife: 0.6,
        size: 2 + Math.random() * 3,
        color: Math.random() < 0.5 ? '#c8a060' : '#e0c890',
      });
    }
  }

  emitCoin(x, y) {
    for (let i = 0; i < 8; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
      const spd   = 120 + Math.random() * 120;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        gravity: 350, life: 0.5 + Math.random() * 0.2, maxLife: 0.7,
        size: 2 + Math.random() * 2,
        color: Math.random() < 0.6 ? '#e8a020' : '#fff0a0',
      });
    }
  }

  emitGate(x, y, phase) {
    const color = (P[phase] ?? P.NORMAL).gateColor;
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const spd   = 180 + Math.random() * 80;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        gravity: 0, life: 0.55, maxLife: 0.55,
        size: 3 + Math.random() * 2,
        color,
      });
    }
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 60,
        vy: (Math.random() - 0.5) * 60,
        gravity: 0, life: 0.8 + Math.random() * 0.4, maxLife: 1.2,
        size: 1.5,
        color: '#ffe0c0',
      });
    }
  }

  updateAmbient(dt, phase, canvasW, canvasH) {
    this._ambientTimer += dt;
    if (this._ambientTimer < 0.08) return;
    this._ambientTimer = 0;

    const amb    = (P[phase] ?? P.NORMAL).ambient;
    const color  = amb.colors[Math.floor(Math.random() * amb.colors.length)];
    const startY = amb.vy < 0
      ? canvasH * (0.4 + Math.random() * 0.6)
      : canvasH * (Math.random() * 0.6);

    this.particles.push({
      x: Math.random() * canvasW,
      y: startY,
      vx: (Math.random() - 0.5) * amb.spread,
      vy: amb.vy * (0.6 + Math.random() * 0.8),
      gravity: 0,
      life: 2.5 + Math.random() * 2,
      maxLife: 4.5,
      size: 1 + Math.random() * 2,
      color,
    });
  }

  update(dt) {
    for (const p of this.particles) {
      p.x    += p.vx * dt;
      p.y    += p.vy * dt;
      p.vy   += p.gravity * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
    if (this.particles.length > 250) this.particles.splice(0, this.particles.length - 250);
  }

  // 점수 팝업 — 통과/코인 시 작은 숫자 위로 떠오름
  emitScorePopup(x, y, text, color = '#ffe080', size = 14) {
    this.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 20,
      vy: -60,
      gravity: 40,
      life: 0.7, maxLife: 0.7,
      size,
      color,
      text,
    });
  }

  // hit/gate 강조용 — particleSpark 스프라이트 기반 burst 생성
  emitSparkBurst(x, y, count = 6, spread = 160) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd   = 60 + Math.random() * spread;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        gravity: 0, life: 0.45 + Math.random() * 0.25, maxLife: 0.7,
        size: 22 + Math.random() * 14,
        sprite: 'spark',              // 렌더러가 sparkTexture 사용
      });
    }
  }

  draw(ctx, sprites) {
    const spark = sprites?.particleSpark;
    const sparkReady = spark?.complete && spark.naturalWidth > 0;

    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      ctx.globalAlpha = Math.min(1, t * 1.8);

      if (p.sprite === 'spark' && sparkReady) {
        const s = p.size * Math.min(1, t + 0.3);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';     // additive blend
        ctx.drawImage(spark, p.x - s / 2, p.y - s / 2, s, s);
        ctx.restore();
      } else if (p.text) {
        ctx.save();
        ctx.font = `900 ${p.size}px 'DotGothic16', monospace`;
        ctx.fillStyle = p.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 3;
        ctx.shadowOffsetY = 1;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * Math.min(1, t + 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
