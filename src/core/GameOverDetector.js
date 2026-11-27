import { DANGER } from '../config/gameConfig.js';

/**
 * 遊戲結束判定
 * 角色「停在」警戒線上方持續超過 graceMs 才結束，避免下落過程中誤判。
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

    for (const idol of idols) {
      if (!idol.isActive()) continue;

      const aboveLine = idol.body.bounds.min.y < this.lineY;
      // body.speed 並非 Matter.js 保證存在的屬性，直接由速度向量計算較穩健
      const speed = Math.hypot(idol.body.velocity.x, idol.body.velocity.y);
      const isResting = speed < this.maxSpeed;
      const oldEnough = now - idol.createdAt > this.minAgeMs;

      if (aboveLine && isResting && oldEnough) {
        idol.overLineMs += dt;
      } else if (idol.overLineMs > 0) {
        idol.overLineMs = Math.max(0, idol.overLineMs - dt * this.decayRate);
      }

      if (idol.overLineMs >= this.graceMs) {
        gameOver = true;
      }
    }

    return gameOver;
  }
}
