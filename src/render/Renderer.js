import { WORLD, DANGER, DROP } from '../config/gameConfig.js';
import { clamp, easeOutBack, TAU } from '../utils/math.js';

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/**
 * Canvas 渲染器
 * 世界座標固定 400x720，透過 canvas 的 backing store 比例縮放，
 * 因此視窗 / 手機工具列改變時只影響畫布尺寸，不影響物理與遊戲狀態。
 */
export class Renderer {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.assets = assets;
    this.gradients = null;

    this.resize = this.resize.bind(this);
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas.parentElement);
    window.addEventListener('orientationchange', this.resize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this.resize);
    }

    this.resize();
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const availW = Math.max(120, rect.width);
    const availH = Math.max(160, rect.height);
    const scale = Math.min(availW / WORLD.width, availH / WORLD.height);

    const cssW = Math.max(1, Math.round(WORLD.width * scale));
    const cssH = Math.max(1, Math.round(WORLD.height * scale));

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const bw = Math.max(1, Math.round(cssW * dpr));
    const bh = Math.max(1, Math.round(cssH * dpr));

    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }
  }

  #ensureGradients(ctx) {
    if (this.gradients) return;
    const W = WORLD.width;
    const H = WORLD.height;

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1c1440');
    bg.addColorStop(0.45, '#141033');
    bg.addColorStop(1, '#090715');

    const floorGlow = ctx.createRadialGradient(W / 2, H + 40, 20, W / 2, H + 40, W * 0.95);
    floorGlow.addColorStop(0, 'rgba(236, 72, 153, 0.32)');
    floorGlow.addColorStop(0.5, 'rgba(139, 92, 246, 0.16)');
    floorGlow.addColorStop(1, 'rgba(139, 92, 246, 0)');

    const spot = ctx.createRadialGradient(W / 2, -120, 30, W / 2, 300, 380);
    spot.addColorStop(0, 'rgba(180, 200, 255, 0.12)');
    spot.addColorStop(1, 'rgba(180, 200, 255, 0)');

    const dropZone = ctx.createLinearGradient(0, 0, 0, DANGER.y);
    dropZone.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
    dropZone.addColorStop(1, 'rgba(255, 255, 255, 0)');

    const dangerWash = ctx.createLinearGradient(0, DANGER.y, 0, DANGER.y + 70);
    dangerWash.addColorStop(0, 'rgba(255, 74, 110, 0.5)');
    dangerWash.addColorStop(1, 'rgba(255, 74, 110, 0)');

    const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.78);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.42)');

    this.gradients = { bg, floorGlow, spot, dropZone, dangerWash, vignette };
  }

  render(state) {
    const { ctx } = this;
    const { width, height } = this.canvas;
    if (!width || !height) return;

    ctx.setTransform(width / WORLD.width, 0, 0, height / WORLD.height, 0, 0);
    this.#ensureGradients(ctx);

    this.#drawBackdrop(ctx);
    this.#drawDropZone(ctx);
    this.#drawDangerLine(ctx, state);
    this.#drawIdols(ctx, state);
    this.#drawHeld(ctx, state);
    state.effects.render(ctx);
    this.#drawVignette(ctx);
    this.#drawFrame(ctx);
  }

  #drawBackdrop(ctx) {
    const { bg, floorGlow, spot } = this.gradients;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  }

  #drawDropZone(ctx) {
    ctx.fillStyle = this.gradients.dropZone;
    ctx.fillRect(0, 0, WORLD.width, DANGER.y);
  }

  #drawDangerLine(ctx, state) {
    const y = DANGER.y;
    const pressure = clamp(state.dangerPressure ?? 0, 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(state.now / 240);

    if (pressure > 0.05) {
      ctx.save();
      ctx.globalAlpha = pressure * (0.55 + pulse * 0.45);
      ctx.fillStyle = this.gradients.dangerWash;
      ctx.fillRect(0, y, WORLD.width, 70);
      ctx.restore();
    }

    ctx.save();
    ctx.setLineDash([11, 9]);
    ctx.lineDashOffset = -state.now / 45;
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(255, 112, 145, ${0.30 + pressure * 0.55})`;
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(WORLD.width - 8, y);
    ctx.stroke();
    ctx.restore();
  }

  #drawIdols(ctx, state) {
    for (const idol of state.idols) {
      if (!idol.isActive()) continue;

      const age = Math.max(0, state.now - idol.createdAt);
      const t = clamp(age / (idol.fromMerge ? 280 : 170), 0, 1);

      // 合成出來的角色從 0.55 倍彈出並略微過衝；一般投放則是柔和進場
      const scale = idol.fromMerge
        ? 0.55 + 0.45 * easeOutBack(t)
        : 0.88 + 0.12 * easeOutBack(t);

      const alpha = clamp(age / 90, 0, 1);

      this.#drawAvatar(ctx, {
        x: idol.position.x,
        y: idol.position.y,
        r: idol.displayRadius * scale,
        def: idol.def,
        level: idol.level,
        alpha,
      });
    }
  }

  #drawHeld(ctx, state) {
    const def = state.held;
    if (!def) return;

    const r = def.radius * (def.displayScale ?? 1);
    const x = clamp(state.heldX, r + 2, WORLD.width - r - 2);
    const y = DROP.y + Math.sin(state.now / 380) * 2.2;

    // 落點輔助線
    ctx.save();
    ctx.setLineDash([4, 11]);
    ctx.lineDashOffset = -state.now / 28;
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.beginPath();
    ctx.moveTo(x, y + r + 8);
    ctx.lineTo(x, WORLD.height - 14);
    ctx.stroke();
    ctx.restore();

    // 脈動光圈
    const pulse = 0.5 + 0.5 * Math.sin(state.now / 320);
    ctx.beginPath();
    ctx.arc(x, y, r + 7 + pulse * 4, 0, TAU);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.08 + (1 - pulse) * 0.12})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    this.#drawAvatar(ctx, { x, y, r, def, level: def.level, alpha: 1 });
  }

  #drawAvatar(ctx, { x, y, r, def, level, alpha = 1 }) {
    if (r <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;

    // 柔和陰影
    const shadow = ctx.createRadialGradient(x, y + r * 0.22, r * 0.15, x, y + r * 0.22, r * 1.08);
    shadow.addColorStop(0, 'rgba(0, 0, 0, 0.38)');
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(x, y + r * 0.22, r * 1.08, 0, TAU);
    ctx.fill();

    // 圓形底 + 圖片
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.closePath();
    ctx.fillStyle = def.color;
    ctx.fill();
    ctx.clip();

    const img = this.assets.get(level);
    if (img) {
      // 等比裁切填滿圓形（支援非正方形圖片）
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      const cover = Math.max((r * 2) / iw, (r * 2) / ih);
      const dw = iw * cover;
      const dh = ih * cover;
      ctx.drawImage(img, x - dw / 2, y - dh / 2, dw, dh);
    } else {
      this.#drawFallbackFace(ctx, x, y, r, def);
    }

    // 立體感：左上高光、右下暗角
    const gloss = ctx.createRadialGradient(
      x - r * 0.38,
      y - r * 0.45,
      r * 0.08,
      x,
      y,
      r * 1.25,
    );
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
    gloss.addColorStop(0.42, 'rgba(255, 255, 255, 0.06)');
    gloss.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = gloss;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();

    // 外圈
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, r - 1.1), 0, TAU);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = Math.max(1, r * 0.055);
    ctx.stroke();

    // 內圈微光
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, r - r * 0.13), 0, TAU);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = Math.max(0.8, r * 0.03);
    ctx.stroke();

    ctx.restore();
  }

  #drawFallbackFace(ctx, x, y, r, def) {
    const g = ctx.createLinearGradient(x, y - r, x, y + r);
    g.addColorStop(0, def.color);
    g.addColorStop(1, def.accent || def.color);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    // 眼睛
    ctx.fillStyle = 'rgba(28, 22, 62, 0.82)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.1, Math.max(1, r * 0.085), 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + r * 0.3, y - r * 0.1, Math.max(1, r * 0.085), 0, TAU);
    ctx.fill();

    // 腮紅
    ctx.fillStyle = 'rgba(255, 120, 160, 0.35)';
    ctx.beginPath();
    ctx.arc(x - r * 0.5, y + r * 0.16, Math.max(1, r * 0.1), 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + r * 0.5, y + r * 0.16, Math.max(1, r * 0.1), 0, TAU);
    ctx.fill();

    // 微笑
    ctx.strokeStyle = 'rgba(28, 22, 62, 0.7)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y + r * 0.08, r * 0.26, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  }

  #drawVignette(ctx) {
    ctx.fillStyle = this.gradients.vignette;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  }

  #drawFrame(ctx) {
    roundRectPath(ctx, 1, 1, WORLD.width - 2, WORLD.height - 2, 18);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    roundRectPath(ctx, 5, 5, WORLD.width - 10, WORLD.height - 10, 14);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
