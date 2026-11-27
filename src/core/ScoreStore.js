import { STORAGE_KEY } from '../config/gameConfig.js';

/** 最高分保存（localStorage 不可用時退回記憶體） */
export class ScoreStore {
  constructor(key = STORAGE_KEY) {
    this.key = key;
    this.memoryBest = 0;
    this.available = this.#probe();
    this.best = this.load();
  }

  #probe() {
    try {
      const probeKey = `${this.key}:probe`;
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      return true;
    } catch {
      return false;
    }
  }

  load() {
    if (!this.available) return this.memoryBest;
    try {
      const raw = window.localStorage.getItem(this.key);
      const value = Number.parseInt(raw ?? '0', 10);
      return Number.isFinite(value) && value > 0 ? value : 0;
    } catch {
      return 0;
    }
  }

  save(value) {
    const next = Math.max(0, Math.floor(Number(value) || 0));
    this.memoryBest = Math.max(this.memoryBest, next);
    // 同步更新記憶體中的最高分，呼叫端（HUD / 結算畫面）才不會讀到舊值
    this.best = Math.max(this.best ?? 0, next);
    if (!this.available) return;
    try {
      window.localStorage.setItem(this.key, String(this.best));
    } catch {
      /* 忽略：無痕模式等情況 */
    }
  }
}
