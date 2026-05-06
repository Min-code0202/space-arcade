import { PHASE } from './constants.js';

// EDM 페이즈 파티클은 strobe 스프라이트, 그 외(Jazz/Classical/Hiphop/Rock)는 warm
const spriteTypeFor = (phase) => (phase === 'EDM' ? 'strobe' : 'warm');

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this._ambientTimer = 0;
  }

  emitHit(x, y, phase) {
    const color = (PHASE[phase] ?? PHASE.JAZZ).wallColor;
    const type = spriteTypeFor(phase);
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 100 + Math.random() * 260;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.4 + Math.random() * 0.3, maxLife: 0.7,
        size: 2 + Math.random() * 3,
        color, type,
        rot: Math.random() * Math.PI * 2,
      });
    }
  }

  emitPass(x, y, phase) {
    const color = (PHASE[phase] ?? PHASE.JAZZ).key;
    const type = spriteTypeFor(phase);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 40 + Math.random() * 80;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.25 + Math.random() * 0.2, maxLife: 0.45,
        size: 1.5 + Math.random() * 1.5,
        color, type,
        rot: Math.random() * Math.PI * 2,
      });
    }
  }

  emitGate(x, y, phase) {
    const color = (PHASE[phase] ?? PHASE.JAZZ).key;
    const type = spriteTypeFor(phase);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const s = 180 + Math.random() * 100;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.55, maxLife: 0.55,
        size: 3 + Math.random() * 2,
        color, type,
        rot: a,
      });
    }
  }

  updateAmbient(dt, phase, canvasW, canvasH) {
    this._ambientTimer += dt;
    if (this._ambientTimer < 0.12) return;
    this._ambientTimer = 0;

    const amb = (PHASE[phase] ?? PHASE.JAZZ).ambient;
    const color = amb.colors[Math.floor(Math.random() * amb.colors.length)];
    const type = spriteTypeFor(phase);
    // 바깥 링에서 중심 방향으로 천천히 drift
    const a0 = Math.random() * Math.PI * 2;
    const r0 = 250 + Math.random() * 200;
    const cx = canvasW / 2 + Math.cos(a0) * r0;
    const cy = canvasH / 2 + Math.sin(a0) * r0;
    const toward = Math.atan2(canvasH / 2 - cy, canvasW / 2 - cx);
    this.particles.push({
      x: cx, y: cy,
      vx: Math.cos(toward) * amb.drift * (0.4 + Math.random()),
      vy: Math.sin(toward) * amb.drift * (0.4 + Math.random()),
      life: 2.5 + Math.random() * 2, maxLife: 4.5,
      size: 1 + Math.random() * 2,
      color, type,
      rot: Math.random() * Math.PI * 2,
    });
  }

  // close-call / milestone 등 강조 — 텍스트가 살짝 위로 떠오르는 popup
  // 가독성: 사용자 피드백 반영 (16 → 22), life ↑ (0.6 → 0.85)로 노출 시간 ↑
  emitTextPopup(x, y, text, color = '#ffe080', size = 22) {
    this.particles.push({
      x, y,
      vx: 0, vy: -50,
      life: 0.85, maxLife: 0.85,
      size,
      color,
      text,
    });
  }

  update(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
    if (this.particles.length > 250) this.particles.splice(0, this.particles.length - 250);
  }

  // sprites 전달되면 스프라이트 + additive blend, 아니면 색상 원 fallback
  draw(ctx, sprites = {}) {
    const spr = {
      warm:   sprites.particleWarm,
      strobe: sprites.particleStrobe,
    };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      const alpha = Math.min(1, t * 1.8);
      ctx.globalAlpha = alpha;
      const sprite = spr[p.type];
      if (p.text) {
        // 텍스트 popup — additive 는 끄고 일반 blend
        // 가독성: outline을 폰트 크기에 비례(약 18%)해 작은 캔버스에서 글자 뭉개짐 방지.
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${p.size}px 'DotGothic16', monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = Math.max(2, p.size * 0.18);
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(0,0,0,0.92)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.shadowColor = 'rgba(0,0,0,0.7)';
        ctx.shadowBlur = Math.max(3, p.size * 0.27);
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      } else if (sprite?.complete && sprite.naturalWidth > 0) {
        const size = p.size * 5 * Math.min(1, t + 0.3);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot ?? 0);
        ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * Math.min(1, t + 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
