import { imageUrlFor } from '../config/idols.js';

/**
 * 分數、最高分、下一個人物預覽、里程碑進度、連擊提示
 */
export class HUD {
  constructor({
    scoreEl,
    bestEl,
    nextAvatar,
    nextImg,
    milestoneBar,
    milestoneEl,
    milestoneNext,
    comboBadge,
    comboValue,
  }) {
    this.scoreEl = scoreEl;
    this.bestEl = bestEl;
    this.nextAvatar = nextAvatar;
    this.nextImg = nextImg;
    this.milestoneBar = milestoneBar;
    this.milestoneEl = milestoneEl;
    this.milestoneNext = milestoneNext;
    this.comboBadge = comboBadge;
    this.comboValue = comboValue;

    this.scoreShown = 0;
    this._scoreRaf = 0;
    this._comboTimer = 0;

    this.nextImg.draggable = false;
    this.nextImg.addEventListener('error', () => {
      this.nextImg.classList.add('is-hidden');
      this.nextAvatar.classList.remove('has-image');
    });
    this.nextImg.addEventListener('load', () => {
      this.nextImg.classList.remove('is-hidden');
      this.nextAvatar.classList.add('has-image');
    });
  }

  #cancelScoreAnim() {
    if (this._scoreRaf) {
      cancelAnimationFrame(this._scoreRaf);
      this._scoreRaf = 0;
    }
  }

  /**
   * 分數用「滾動數字」呈現，連鎖合成的加分会一段一段跳上去。
   * bump=false 時直接跳到位（重新開始 / 結算用）。
   */
  setScore(value, { bump = true } = {}) {
    const target = Math.max(0, Math.round(Number(value) || 0));
    const from = this.scoreShown ?? 0;

    if (!bump || target === from) {
      if (!bump) {
        this.#cancelScoreAnim();
        this.scoreShown = target;
        this.scoreEl.textContent = String(target);
      }
      return;
    }

    this.#cancelScoreAnim();
    const start = performance.now();
    const duration = Math.min(460, 140 + Math.abs(target - from) * 5);

    const step = (t) => {
      const k = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = Math.round(from + (target - from) * eased);
      this.scoreShown = v;
      this.scoreEl.textContent = String(v);
      if (k < 1) {
        this._scoreRaf = requestAnimationFrame(step);
      } else {
        this.scoreShown = target;
        this.scoreEl.textContent = String(target);
        this._scoreRaf = 0;
      }
    };
    this._scoreRaf = requestAnimationFrame(step);

    this.scoreEl.classList.remove('is-bumped');
    // 強制 reflow 以重新觸發動畫
    void this.scoreEl.offsetWidth;
    this.scoreEl.classList.add('is-bumped');
  }

  setBest(value) {
    this.bestEl.textContent = String(value);
  }

  setNext(def) {
    if (!def) {
      this.nextImg.removeAttribute('src');
      this.nextImg.classList.add('is-hidden');
      return;
    }
    this.nextAvatar.style.setProperty('--level-color', def.color);
    this.nextAvatar.style.setProperty('--level-accent', def.accent || def.color);
    // 讓預覽縮圖也對準臉部，而非一律置中
    this.nextAvatar.style.setProperty('--face-x', `${(def.faceX ?? 0.5) * 100}%`);
    this.nextAvatar.style.setProperty('--face-y', `${(def.faceY ?? 0.5) * 100}%`);
    this.nextAvatar.dataset.level = String(def.level);
    this.nextAvatar.title = def.name;
    this.nextImg.src = imageUrlFor(def);
  }

  /**
   * 里程碑進度條
   * @param {{ratio:number, to:number|null, from:number}} progress
   */
  setMilestoneProgress(progress) {
    if (!this.milestoneBar) return;
    const ratio = Math.max(0, Math.min(1, progress?.ratio ?? 0));
    this.milestoneBar.style.transform = `scaleX(${ratio})`;
    if (this.milestoneEl) {
      this.milestoneEl.style.setProperty('--fill', `${(ratio * 100).toFixed(1)}%`);
      this.milestoneEl.dataset.target = progress?.to ? String(progress.to) : '';
      this.milestoneEl.title = progress?.to
        ? `距離下一個里程碑 ${progress.to} 分`
        : '已達成全部里程碑';
    }
    if (this.milestoneNext) {
      this.milestoneNext.textContent = progress?.to
        ? `✦ ${progress.to.toLocaleString('en-US')}`
        : '✦ MAX';
    }
  }

  /** 連擊提示：2 連以上才顯示，1.2 秒沒有新合成就自動收起 */
  setCombo(count) {
    if (!this.comboBadge) return;
    if (count >= 2) {
      if (this.comboValue) this.comboValue.textContent = String(count);
      this.comboBadge.hidden = false;
      this.comboBadge.dataset.combo = String(count);
      this.comboBadge.classList.remove('is-pop');
      void this.comboBadge.offsetWidth;
      this.comboBadge.classList.add('is-pop');
    } else {
      this.comboBadge.hidden = true;
      this.comboBadge.classList.remove('is-pop');
    }
  }
}
