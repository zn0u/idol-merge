import { WORLD, DANGER, DROP } from '../config/gameConfig.js';
import { idolByLevel } from '../config/idols.js';
import { clamp, easeOutBack, TAU } from '../utils/math.js';

/** 精靈畫布半徑 = 角色半徑 * EXTENT_RATIO（留給外圈描邊） */
const EXTENT_RATIO = 1.14;
const MAX_SPRITE_SIZE = 512;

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
 * ---------------------------------------------------------------
 * 世界座標固定 400x720，透過 canvas 的 backing store 比例縮放。
 *
 * 效能：每個等級的角色外觀（圓形裁切、漸層光澤、外圈）只「畫一次」，
 * 存成離屏精靈；之後每一幀只是 drawImage，手機上可大幅降低開銷。
 * 陰影也預先做成柔邊貼圖，避免每幀建立徑向漸層。
 */
export class Renderer {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.assets = assets;
    this.gradients = null;
    this.dangerWash = null;
    this.bgCanvas = null;
    /** 需要重畫一次（尺寸改變 / 首帧） */
    this.dirty = true;
    this.spriteCache = new Map();
    this.shadowSprite = null;
    this.renderScale = 2;
    this._spriteScale = 0;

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

    // 上限 2 倍：3x 螢幕上的差異肉眼幾乎看不出來，但像素量少一半
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const bw = Math.max(1, Math.round(cssW * dpr));
    const bh = Math.max(1, Math.round(cssH * dpr));

    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }

    this.renderScale = bw / WORLD.width;
    // 裝置像素比或視窗大幅變動時重建精靈，避免模糊
    if (Math.abs(this.renderScale - this._spriteScale) > 0.15) {
      this._spriteScale = this.renderScale;
      this.spriteCache.clear();
    }

    this.#buildBackground();
    this.dirty = true;
  }

  /**
   * 把所有「不會動」的背景（漸層、暗角、外框）預先合成成一張離屏圖。
   * 每一幀從 5 次全畫布漸層填色，降成 1 次 drawImage。
   */
  #buildBackground() {
    const { width, height } = this.canvas;
    if (!width || !height) return;

    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const g = off.getContext('2d');
    g.setTransform(width / WORLD.width, 0, 0, height / WORLD.height, 0, 0);

    this.#buildGradients(g);

    const W = WORLD.width;
    const H = WORLD.height;
    const { bg, floorGlow, spot, dropZone, vignette } = this.gradients;

    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.fillStyle = spot;
    g.fillRect(0, 0, W, H);
    g.fillStyle = floorGlow;
    g.fillRect(0, 0, W, H);
    g.fillStyle = dropZone;
    g.fillRect(0, 0, W, DANGER.y);
    g.fillStyle = vignette;
    g.fillRect(0, 0, W, H);

    // 左右內側陰影：讓容器有「凹下去」的立體感
    const sideShade = 30;
    const leftShade = g.createLinearGradient(0, 0, sideShade, 0);
    leftShade.addColorStop(0, 'rgba(0, 0, 0, 0.30)');
    leftShade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = leftShade;
    g.fillRect(0, 0, sideShade, H);

    const rightShade = g.createLinearGradient(W, 0, W - sideShade, 0);
    rightShade.addColorStop(0, 'rgba(0, 0, 0, 0.30)');
    rightShade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = rightShade;
    g.fillRect(W - sideShade, 0, sideShade, H);

    // 地板表面：一條亮線 + 下方微光，角色落地處看起來像真的地面
    const floorTop = H - 2;
    g.fillStyle = 'rgba(180, 165, 255, 0.16)';
    g.fillRect(0, floorTop, W, 2);
    g.fillStyle = 'rgba(180, 165, 255, 0.05)';
    g.fillRect(0, floorTop - 12, W, 12);

    this.#drawFrame(g);

    this.bgCanvas = off;
  }

  #buildGradients(ctx) {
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

    const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.78);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.42)');

    this.gradients = { bg, floorGlow, spot, dropZone, vignette };
  }

  /** 警戒線的紅色漸層建立於主 context（漸層物件不跨 canvas 共用） */
  #dangerWashGradient(ctx) {
    if (this.dangerWash) return this.dangerWash;
    const g = ctx.createLinearGradient(0, DANGER.y, 0, DANGER.y + 70);
    g.addColorStop(0, 'rgba(255, 74, 110, 0.5)');
    g.addColorStop(1, 'rgba(255, 74, 110, 0)');
    this.dangerWash = g;
    return g;
  }

  render(state) {
    const { ctx } = this;
    const { width, height } = this.canvas;
    if (!width || !height) return;

    // 靜態背景：一次 1:1 貼圖（取代 5 次全畫布漸層填色）
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.bgCanvas) ctx.drawImage(this.bgCanvas, 0, 0);

    ctx.setTransform(width / WORLD.width, 0, 0, height / WORLD.height, 0, 0);

    this.#drawDangerLine(ctx, state);
    this.#drawIdols(ctx, state);
    this.#drawHeld(ctx, state);
    state.effects.render(ctx);

    this.dirty = false;
  }

  #drawDangerLine(ctx, state) {
    const y = DANGER.y;
    const pressure = clamp(state.dangerPressure ?? 0, 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(state.now / 240);

    if (pressure > 0.05) {
      ctx.save();
      ctx.globalAlpha = pressure * (0.55 + pulse * 0.45);
      ctx.fillStyle = this.#dangerWashGradient(ctx);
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
    for (let i = 0; i < state.idols.length; i += 1) {
      const idol = state.idols[i];
      if (!idol.isActive()) continue;

      const age = Math.max(0, state.now - idol.createdAt);
      const t = clamp(age / (idol.fromMerge ? 280 : 170), 0, 1);

      // 合成出來的角色從 0.55 倍彈出並略微過衝；一般投放則是柔和進場
      const scale = idol.fromMerge
        ? 0.55 + 0.45 * easeOutBack(t)
        : 0.82 + 0.18 * easeOutBack(t);

      const alpha = clamp(age / 90, 0, 1);

      this.#drawAvatar(ctx, {
        x: idol.position.x,
        y: idol.position.y,
        r: idol.displayRadius * scale,
        def: idol.def,
        level: idol.level,
        alpha,
      });

      // 合成瞬間的白色閃光：只在前 130ms，一次 fill，成本極低
      if (idol.fromMerge && age < 130) {
        ctx.save();
        ctx.globalAlpha = (1 - age / 130) * 0.5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(idol.position.x, idol.position.y, idol.displayRadius * scale, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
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

  /** 取得（或建立）某個等級的離屏精靈 */
  #spriteFor(level) {
    let sprite = this.spriteCache.get(level);
    if (sprite) return sprite;

    const def = idolByLevel(level);
    const baseR = def.displayRadius ?? def.radius;
    const half = baseR * EXTENT_RATIO;

    const pxPerWorld = clamp(this.renderScale || 2, 1.5, 4) * 1.2;
    const size = Math.round(clamp(half * 2 * pxPerWorld, 48, MAX_SPRITE_SIZE));
    const scale = size / (half * 2);

    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const g = off.getContext('2d');
    g.setTransform(scale, 0, 0, scale, 0, 0);
    this.#paintAvatar(g, half, half, baseR, def, level);

    sprite = off;
    this.spriteCache.set(level, sprite);
    return sprite;
  }

  /** 預先做好的柔邊圓形陰影貼圖 */
  #shadowFor() {
    if (this.shadowSprite) return this.shadowSprite;
    const S = 128;
    const off = document.createElement('canvas');
    off.width = S;
    off.height = S;
    const g = off.getContext('2d');
    const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grd.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    grd.addColorStop(0.5, 'rgba(0, 0, 0, 0.3)');
    grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    this.shadowSprite = off;
    return off;
  }

  #drawAvatar(ctx, { x, y, r, def, level, alpha = 1 }) {
    if (r <= 0) return;

    // 柔和接地陰影（貼圖拉伸，不做漸層）
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.drawImage(this.#shadowFor(), x - r * 1.05, y + r * 0.12, r * 2.1, r * 0.92);
    ctx.restore();

    const e = r * EXTENT_RATIO;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.#spriteFor(level), x - e, y - e, e * 2, e * 2);
    ctx.restore();
  }

  /** 把一個角色的完整外觀畫到指定 context（僅在建立精靈時呼叫） */
  #paintAvatar(ctx, x, y, r, def, level) {
    if (r <= 0) return;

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
      // 等比裁切填滿圓形，並以「臉部中心」為錨點：
      // 不直接置中，而是讓 (faceX, faceY) 這個點落在圓心，
      // 這樣照片素材球體上呈現的就是臉，而不是胸口或背景。
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      const fx = def.faceX ?? 0.5;
      const fy = def.faceY ?? 0.5;
      const zoom = def.faceZoom ?? 1;
      const cover = Math.max((r * 2) / iw, (r * 2) / ih) * zoom;
      const dw = iw * cover;
      const dh = ih * cover;
      ctx.drawImage(img, x - fx * dw, y - fy * dh, dw, dh);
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
