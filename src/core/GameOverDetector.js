import { DANGER } from '../config/gameConfig.js';

/**
 * 遊戲結束判定
 * ---------------------------------------------------------------
 * 只有同時滿足以下條件才會累計「危險時間」：
 *   1. 角色頂端超過警戒線
 *   2. 角色幾乎靜止（不是正在下落或彈跳）
 *   3. 角色已存在一段時間（剛投放 / 剛合成的不算）
 * 連續停留超過 graceMs 才判負；一旦離開警戒區或開始移動，
 * 計時器會快速回落，所以短暫碰撞、彈跳都不會誤觸發。
 */
export class GameOverDetector {
  constructor({
    lineY = DANGER.y,
    graceMs = DANGER.graceMs,
    minAgeMs = DANGER.minAgeMs,
    maxSpeed = DANGER.maxSpeed,
    decayRate = DANGER.decayRate,
  } = {}) {
    this.lineY = lineY;
    this.graceMs = graceMs;
    this.minAgeMs = minAgeMs;
    this.maxSpeed = maxSpeed;
    this.decayRate = decayRate;
  }

  reset() {
    // 計時器存在角色身上，換場時角色會被丟棄，不需要額外清理
  }

  /**
   * @param {import('../entities/Idol.js').Idol[]} idols
   * @param {number} dt 毫秒
   * @param {number} now 當前時間
   * @returns {boolean} 是否結束
   */
  update(idols, dt, now) {
    let gameOver = false;

    for (let i = 0; i < idols.length; i += 1) {
      const idol = idols[i];
      if (!idol.isActive()) continue;

      const body = idol.body;
      const aboveLine = body.bounds.min.y < this.lineY;
      // body.speed 並非 Matter.js 保證存在的屬性，直接由速度向量計算較穩健
      const speed = Math.hypot(body.velocity.x, body.velocity.y);
      const isResting = speed < this.maxSpeed;
      const oldEnough = now - idol.createdAt >= this.minAgeMs;

      if (aboveLine && isResting && oldEnough) {
        idol.overLineMs = Math.min(this.graceMs, idol.overLineMs + dt);
      } else if (idol.overLineMs > 0) {
        idol.overLineMs = Math.max(0, idol.overLineMs - dt * this.decayRate);
      }

      if (idol.overLineMs >= this.graceMs) gameOver = true;
    }

    return gameOver;
  }
}
