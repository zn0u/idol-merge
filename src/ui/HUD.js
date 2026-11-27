import { imageUrlFor } from '../config/idols.js';

/** 分數、最高分、下一個人物預覽 */
export class HUD {
  constructor({ scoreEl, bestEl, nextAvatar, nextImg }) {
    this.scoreEl = scoreEl;
    this.bestEl = bestEl;
    this.nextAvatar = nextAvatar;
    this.nextImg = nextImg;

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

  setScore(value, { bump = true } = {}) {
    this.scoreEl.textContent = String(value);
    if (bump && value > 0) {
      this.scoreEl.classList.remove('is-bumped');
      // 強制 reflow 以重新觸發動畫
      void this.scoreEl.offsetWidth;
      this.scoreEl.classList.add('is-bumped');
    }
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
}
