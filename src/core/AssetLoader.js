import { imageUrlFor } from '../config/idols.js';

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`無法載入素材：${url}`));
    img.src = url;
  });
}

/**
 * 集中載入所有等級的人物圖片。
 * 任何一張載入失敗都不會中斷遊戲，渲染時會改用程序繪製的替代角色。
 */
export class AssetLoader {
  constructor(defs) {
    this.defs = defs;
    this.images = new Map();
    this.missing = [];
    this.loaded = 0;
  }

  async load() {
    const results = await Promise.all(
      this.defs.map((def) =>
        loadImage(imageUrlFor(def))
          .then((img) => ({ def, img }))
          .catch(() => ({ def, img: null })),
      ),
    );

    for (const { def, img } of results) {
      if (img) {
        this.images.set(def.level, img);
        this.loaded += 1;
      } else {
        this.missing.push(def);
      }
    }

    if (this.missing.length > 0) {
      console.warn(
        `[IDOL MERGE] 有 ${this.missing.length} 張素材未載入，已使用替代圖形：\n` +
          this.missing.map((d) => `  - ${imageUrlFor(d)}`).join('\n'),
      );
    }

    return { loaded: this.loaded, missing: this.missing };
  }

  get(level) {
    return this.images.get(level) ?? null;
  }
}
