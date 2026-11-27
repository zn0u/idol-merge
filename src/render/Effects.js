import { clamp, easeOutCubic, TAU } from '../utils/math.js';

/**
 * 合成特效：粒子、擴散光圈、飄分數。
 * 全部使用世界座標，由 Renderer 在縮放後的 context 中繪製。
 */
export class Effects {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.popups = [];
  }

  burst(x, y, color, radius) {
    const count = 14;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * TAU + Math.random() * 0.5;
      const speed = 90 + Math.random() * 210;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        ttl: 420 + Math.random() * 320,
        life: 0,
        size: 1.6 + Math.random() * 3,
        color,
        spin: (Math.random() - 0.5) * 8,
        rot: Math.random() * TAU,
      });
    }
    this.rings.push({
      x,
      y,
      r0: radius * 0.7,
      r1: radius * 2.5,
      ttl: 460,
      life: 0,
      color,
      width: Math.max(2, radius * 0.09),
    });
  }

  popup(x, y, text, color) {
    this.popups.push({ x, y, text, color, ttl: 820, life: 0 });
  }

  update(dt) {
    const s = dt / 1000;

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.ttl) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 620 * s;
      p.vx *= 1 - 1.6 * s;
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.rot += p.spin * s;
    }

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.ttl) this.rings.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i];
      p.life += dt;
      if (p.life >= p.ttl) this.popups.splice(i, 1);
    }
  }

  render(ctx) {
    for (const ring of this.rings) {
      const t = clamp(ring.life / ring.ttl, 0, 1);
      const alpha = (1 - t) * 0.85;
      const radius = ring.r0 + (ring.r1 - ring.r0) * easeOutCubic(t);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, TAU);
      ctx.strokeStyle = hexToRgba(ring.color, alpha);
      ctx.lineWidth = ring.width * (1 - t * 0.5);
      ctx.stroke();
    }

    for (const p of this.particles) {
      const t = clamp(p.life / p.ttl, 0, 1);
      const alpha = 1 - t * t;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      const size = p.size * (1 - t * 0.45);
      // 小菱形，比方塊更像星光
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.62, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 0.62, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (const p of this.popups) {
      const t = clamp(p.life / p.ttl, 0, 1);
      const alpha = t < 0.15 ? t / 0.15 : 1 - easeOutCubic((t - 0.15) / 0.85);
      const rise = easeOutCubic(t) * 34;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 17px "Segoe UI", "PingFang TC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8, 6, 20, 0.75)';
      ctx.strokeText(p.text, p.x, p.y - rise);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y - rise);
      ctx.restore();
    }
  }

  clear() {
    this.particles.length = 0;
    this.rings.length = 0;
    this.popups.length = 0;
  }

  /** 是否還有特效在播放（沒有時可以整幀跳過重繪） */
  isActive() {
    return this.particles.length > 0 || this.rings.length > 0 || this.popups.length > 0;
  }
}

function hexToRgba(hex, alpha) {
  if (typeof hex !== 'string' || !hex.startsWith('#') || hex.length < 7) {
    return `rgba(255, 255, 255, ${alpha})`;
  }
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
