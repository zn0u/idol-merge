import { imageUrlFor, idolByLevel } from '../config/idols.js';
import { cgUrlFor, milestoneArtwork } from '../config/milestones.js';

const AUTO_DISMISS_MS = 4200;
/** 出現後的這段時間內忽略點擊，避免觸發它的那一下順手把 CG 關掉 */
const ARM_DELAY_MS = 400;

function sparklesHtml(count) {
  let html = '';
  for (let i = 0; i < count; i += 1) {
    const left = Math.round(Math.random() * 100);
    const top = Math.round(Math.random() * 100);
    const delay = (Math.random() * 2.4).toFixed(2);
    const size = (6 + Math.random() * 10).toFixed(0);
    html += `<i style="left:${left}%;top:${top}%;animation-delay:${delay}s;width:${size}px;height:${size}px"></i>`;
  }
  return html;
}

/**
 * 里程碑 CG 畫面
 * ---------------------------------------------------------------
 * 分數跨過門檻時全螢幕播放，遊戲會暫停，玩家點一下或等 4.2 秒後繼續。
 *
 * 有兩種呈現：
 *   1. public/assets/cg/ 放了對應檔名 → 直接顯示整張 CG 圖
 *   2. 沒有圖 → 用該等級的角色圖做成一張發光的大頭貼 CG（預設）
 * 所以就算完全不放圖，里程碑也一定有東西可看。
 */
export class MilestoneOverlay {
  constructor(root, { onDismiss } = {}) {
    this.root = root;
    this.onDismiss = onDismiss;
    this.current = null;
    this.dismissing = false;
    this.armed = false;
    this.timer = 0;
    this.armTimer = 0;
    this.cgCache = new Map(); // 分數 → HTMLImageElement | null

    this.root.addEventListener('click', () => this.dismiss());
    this.handleKey = (event) => {
      if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') {
        if (this.isVisible()) this.dismiss();
      }
    };
    window.addEventListener('keydown', this.handleKey);
  }

  isVisible() {
    return !this.root.hidden && this.current !== null;
  }

  /**
   * @param {object} milestone
   * @param {{score:number, best:number}} stats
   */
  show(milestone, { score, best } = {}) {
    if (!milestone) return;
    this.current = milestone;
    this.dismissing = false;
    this.armed = false;

    const accent = milestone.accent || '#ffd166';
    const art = milestoneArtwork(milestone);
    const num = milestone.label ?? String(milestone.score);

    this.root.style.setProperty('--accent', accent);
    this.root.innerHTML = `
      <div class="cg__glow" aria-hidden="true"></div>
      <div class="cg__card" role="dialog" aria-modal="true" aria-label="里程碑 ${num}">
        <p class="cg__kicker">${milestone.kicker ?? 'MILESTONE'}</p>
        <div class="cg__art">
          <div class="cg__rays" aria-hidden="true"></div>
          <div class="cg__avatar">
            ${art ? `<img class="cg__face" src="${imageUrlFor(art)}" alt="" draggable="false" />` : ''}
          </div>
          <img class="cg__full" alt="" hidden />
        </div>
        <p class="cg__number">${num}</p>
        <h2 class="cg__title">${milestone.title ?? ''}</h2>
        <p class="cg__sub">${milestone.subtitle ?? ''}</p>
        <p class="cg__stats">
          <span>SCORE <strong>${Number(score ?? milestone.score).toLocaleString('en-US')}</strong></span>
          <span>BEST <strong>${Number(best ?? 0).toLocaleString('en-US')}</strong></span>
        </p>
        <button class="btn btn--primary cg__btn" type="button">繼續</button>
      </div>
      <div class="cg__sparks" aria-hidden="true">${sparklesHtml(14)}</div>
    `;

    this.root.hidden = false;
    // 下一幀再加 class，讓 CSS 進場動畫有作用
    requestAnimationFrame(() => this.root.classList.add('is-visible'));

    if (art) this.#cropFace(this.root.querySelector('.cg__face'), art);
    this.#loadCustomCg(milestone);

    clearTimeout(this.timer);
    clearTimeout(this.armTimer);
    this.timer = setTimeout(() => this.dismiss(), AUTO_DISMISS_MS);
    this.armTimer = setTimeout(() => {
      this.armed = true;
    }, ARM_DELAY_MS);
  }

  dismiss() {
    if (!this.isVisible() || this.dismissing || !this.armed) return;
    this.dismissing = true;
    clearTimeout(this.timer);
    clearTimeout(this.armTimer);

    this.root.classList.remove('is-visible');
    this.root.classList.add('is-leaving');
    const done = () => {
      this.#reset();
      this.onDismiss?.();
    };
    // 等淡出動畫（或最多 320ms）
    setTimeout(done, 280);
  }

  /** 立即關閉（重新開始時使用），不觸發 onDismiss */
  hide() {
    clearTimeout(this.timer);
    clearTimeout(this.armTimer);
    this.#reset();
  }

  #reset() {
    this.current = null;
    this.dismissing = false;
    this.armed = false;
    this.root.hidden = true;
    this.root.classList.remove('is-visible', 'is-leaving');
    this.root.innerHTML = '';
  }

  /**
   * 用與 Canvas 渲染器相同的公式，把 (faceX, faceY) 對準圓心裁切。
   * 全部用百分比，容器大小改變也不需要重算。
   */
  #cropFace(img, def) {
    if (!img) return;
    const apply = () => {
      const iw = img.naturalWidth || 1;
      const ih = img.naturalHeight || 1;
      const fx = def.faceX ?? 0.5;
      const fy = def.faceY ?? 0.5;
      const zoom = def.faceZoom ?? 1;
      const ratio = iw / ih;
      const dw = Math.max(1, ratio) * zoom;
      const dh = Math.max(1 / ratio, 1) * zoom;
      img.style.width = `${dw * 100}%`;
      img.style.height = `${dh * 100}%`;
      img.style.left = `${(0.5 - fx * dw) * 100}%`;
      img.style.top = `${(0.5 - fy * dh) * 100}%`;
    };
    if (img.complete && img.naturalWidth) apply();
    else img.addEventListener('load', apply, { once: true });
  }

  /** 有自訂 CG 就換上；沒有就維持預設的大頭貼 */
  #loadCustomCg(milestone) {
    const url = cgUrlFor(milestone);
    if (!url) return;

    const full = this.root.querySelector('.cg__full');
    if (!full) return;

    if (this.cgCache.has(milestone.score)) {
      const cached = this.cgCache.get(milestone.score);
      if (cached) this.#revealCustomCg(full, cached);
      return;
    }

    // 先用 HEAD 確認檔案存在，避免缺圖時在 console 留下 404 紅字
    fetch(url, { method: 'HEAD', cache: 'no-store' })
      .then((res) => {
        if (!res.ok) {
          this.cgCache.set(milestone.score, null);
          return;
        }
        const probe = new Image();
        probe.decoding = 'async';
        probe.onload = () => {
          this.cgCache.set(milestone.score, probe);
          if (this.current === milestone) this.#revealCustomCg(full, probe);
        };
        probe.onerror = () => {
          this.cgCache.set(milestone.score, null);
        };
        probe.src = url;
      })
      .catch(() => {
        this.cgCache.set(milestone.score, null);
      });
  }

  #revealCustomCg(full, img) {
    full.src = img.src;
    full.hidden = false;
    full.classList.add('is-ready');
    // 自訂 CG 出現時，圓形大頭貼淡出，避免兩張圖疊在一起
    this.root.querySelector('.cg__avatar')?.classList.add('is-hidden');
  }
}

/** 方便除錯 / 測試：列出所有會用到的等級角色 */
export function milestoneLevel(m) {
  return idolByLevel(m.level);
}
