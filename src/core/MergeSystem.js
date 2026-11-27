import Matter from 'matter-js';
import { Idol } from '../entities/Idol.js';
import { MAX_LEVEL } from '../config/idols.js';
import { MERGE } from '../config/gameConfig.js';

const { Body } = Matter;

/**
 * 合成系統
 * ---------------------------------------------------------------
 * 流程：collisionStart 只「記錄」可能的合成配對，等 Engine.update 結束後
 * 才在 process() 中真正執行。這樣可以保證：
 *   1. 同一組碰撞不會在一個物理步內重複觸發
 *   2. 已經被合成的物件不會被第二組碰撞再消耗一次
 *   3. 新生成的角色不會被當下的碰撞事件再次合成（它不在佇列裡）
 */
export class MergeSystem {
  constructor({ physics, onMerge }) {
    this.physics = physics;
    this.onMerge = onMerge;
    this.queue = [];
    this.queuedKeys = new Set();
    this.totalMerges = 0;
  }

  /** 由 physics.onCollisionStart 呼叫：只排隊，不動世界 */
  handlePairs(pairs) {
    for (const pair of pairs) {
      const a = pair.bodyA?.plugin?.idol;
      const b = pair.bodyB?.plugin?.idol;
      if (!a || !b || a === b) continue;
      if (!a.isActive() || !b.isActive()) continue;
      if (a.level !== b.level) continue;
      if (a.level >= MAX_LEVEL) continue; // 最高等級不再合成

      const key = a.id < b.id ? `${a.id}_${b.id}` : `${b.id}_${a.id}`;
      if (this.queuedKeys.has(key)) continue;
      this.queuedKeys.add(key);
      this.queue.push({ a, b });
    }
  }

  /** 必須在 Engine.update() 之後呼叫 */
  process() {
    if (this.queue.length === 0) return;

    const queue = this.queue;
    this.queue = [];
    this.queuedKeys.clear();

    for (const { a, b } of queue) {
      // 其中一個可能已經被同一幀內的另一組合消耗掉了
      if (!a.isActive() || !b.isActive()) continue;
      if (a.level !== b.level || a.level >= MAX_LEVEL) continue;

      a.state = 'merged';
      b.state = 'merged';
      this.physics.remove(a.body);
      this.physics.remove(b.body);

      const merged = new Idol(
        a.level + 1,
        (a.position.x + b.position.x) / 2,
        (a.position.y + b.position.y) / 2,
        { fromMerge: true },
      );

      // 繼承一點父物件的速度，但大幅衰減，避免新角色被彈飛
      Body.setVelocity(merged.body, {
        x: ((a.body.velocity.x + b.body.velocity.x) / 2) * MERGE.velocityRetain,
        y: ((a.body.velocity.y + b.body.velocity.y) / 2) * MERGE.velocityRetain,
      });

      this.physics.add(merged.body);
      this.totalMerges += 1;
      this.onMerge?.({ a, b, merged });
    }
  }

  reset() {
    this.queue = [];
    this.queuedKeys.clear();
  }
}
