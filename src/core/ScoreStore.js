import { STORAGE_KEY, LEGACY_STORAGE_KEYS } from '../config/gameConfig.js';

/**
 * 最高分保存
 * ---------------------------------------------------------------
 * 儲存優先順序：localStorage → sessionStorage → 記憶體。
 *
 * 有些手機瀏覽器（無痕模式、微信／IG 等內建 webview）會擋 localStorage，
 * 或把頁面在背景提前殺掉。為了讓最高分盡可能不丟：
 *   1. 任何一種 storage 可用就寫進去（localStorage 不行就退 sessionStorage）
 *   2. Game 會在「打破紀錄當下」就呼叫 save()，而不是只等遊戲結束
 *   3. 頁面被切到背景 / 關閉前也會再存一次（見 Game 的 pagehide / visibilitychange）
 */
export class ScoreStore {
  constructor(key = STORAGE_KEY) {
    this.key = key;
    this.memoryBest = 0;
    this.storage = this.#detectStorage();
    this.best = this.load();
  }

  /** 回傳第一個可用的 storage；都沒有則 null（退回記憶體） */
  #detectStorage() {
    const candidates = [];
    try {
      candidates.push(window.localStorage);
    } catch {
      /* 某些環境連存取 localStorage 都會 throw */
    }
    try {
      candidates.push(window.sessionStorage);
    } catch {
      /* ignore */
    }
    for (const storage of candidates) {
      try {
        const probeKey = `${this.key}:probe`;
        storage.setItem(probeKey, '1');
        storage.removeItem(probeKey);
        return storage;
      } catch {
        /* try next */
      }
    }
    return null;
  }

  load() {
    if (!this.storage) return this.memoryBest;
    try {
      let value = Number.parseInt(this.storage.getItem(this.key) ?? '0', 10);
      if (!Number.isFinite(value) || value <= 0) {
        // 沒有新紀錄時，沿用舊名稱的分數，玩家換版不會「掉分」
        for (const legacy of LEGACY_STORAGE_KEYS) {
          const legacyValue = Number.parseInt(this.storage.getItem(legacy) ?? '0', 10);
          if (Number.isFinite(legacyValue) && legacyValue > value) value = legacyValue;
        }
      }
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
    if (!this.storage) return;
    try {
      this.storage.setItem(this.key, String(this.best));
    } catch {
      /* 忽略：寫入失敗時仍保有記憶體中的 best */
    }
  }
}
