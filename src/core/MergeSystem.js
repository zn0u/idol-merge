import Matter from 'matter-js';
import { Idol } from '../entities/Idol.js';
import { idolByLevel, MAX_LEVEL } from '../config/idols.js';
import { MERGE, WORLD } from '../config/gameConfig.js';
import { clamp } from '../utils/math.js';

const { Body } = Matter;

function pairKey(a, b) {
  return a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
}

/**
 * 合成系統
 * ---------------------------------------------------------------
 * 流程：collisionStart 只「記錄」可能的合成配對，等 Engine.update 結束後
 * 才在 process() 中真正執行。這樣可以保證：
 *   1. 同一組碰撞不會在一個物理步內重複觸發
 *   2. 已經被合成的物件不會被第二組碰撞再消耗一次（state = 'merged'）
 *   3. 新生成的角色不會被當下的碰撞事件再次合成（它不在佇列裡）
 *   4. 連鎖合成靠「下一步的新碰撞」自然發生，不會一幀內無限遞迴
 *
 * 另外，process() 會再確認兩者仍然相鄰，避免把已經彈開的配對誤合成。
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
    for (let i = 0; i < pairs.length; i += 1) {
      const pair = pairs[i];
      const a = pair.bodyA?.plugin?.idol;
      const b = pair.bodyB?.plugin?.idol;
      if (!a || !b || a === b) continue;
      if (!a.isActive() || !b.isActive()) continue;
      if (a.level !== b.level) continue;
      if (a.level >= MAX_LEVEL) continue; // 最高等級不再合成

      const key = pairKey(a, b);
      if (this.queuedKeys.has(key)) continue;
      this.queuedKeys.add(key);
      this.queue.push({ a, b, key });
    }
  }

  /**
   * 必須在 Engine.update() 之後呼叫。
   * @returns {number} 這一步實際完成的合成次數
   */
  process() {
    if (this.queue.length === 0) return 0;

    let merges = 0;
    while (this.queue.length > 0 && merges < MERGE.maxPerStep) {
      const item = this.queue.shift();
      this.queuedKeys.delete(item.key);
      const { a, b } = item;

      // 其中一個可能已經被同一幀內的另一組合消耗掉了
      if (!a.isActive() || !b.isActive()) continue;
      if (a.level !== b.level || a.level >= MAX_LEVEL) continue;
      if (!this.#touching(a, b)) continue;

      this.#merge(a, b);
      merges += 1;
    }

    // 極端情況下別讓佇列無限成長
    if (this.queue.length > 64) {
      this.queue.length = 64;
      this.queuedKeys.clear();
      for (const item of this.queue) this.queuedKeys.add(item.key);
    }

    return merges;
  }

  /** 確認兩個角色在物理步結束後仍然相鄰（避免誤合成已彈開的配對） */
  #touching(a, b) {
    const dx = a.body.position.x - b.body.position.x;
    const dy = a.body.position.y - b.body.position.y;
    const reach = a.radius + b.radius + 2;
    return dx * dx + dy * dy <= reach * reach;
  }

  #merge(a, b) {
    a.state = 'merged';
    b.state = 'merged';
    this.physics.remove(a.body);
    this.physics.remove(b.body);

    const level = a.level + 1;
    const def = idolByLevel(level);
    const r = def.radius;
    const inset = MERGE.edgeInset;

    // 生成在兩者的連線中點，並夾在容器內：新角色比舊的大，
    // 若貼牆合成，中點可能讓它卡進牆裡，所以一定要 clamp
    const x = clamp((a.position.x + b.position.x) / 2, r + inset, WORLD.width - r - inset);
    const y = clamp(
      (a.position.y + b.position.y) / 2,
      r + inset,
      this.physics.floorY - r - inset,
    );

    const merged = new Idol(level, x, y, { fromMerge: true });

    // 《合成大西瓜》式：新角色原地生成，速度歸零，不會被父物件彈飛
    const retain = MERGE.velocityRetain;
    Body.setVelocity(merged.body, {
      x: ((a.body.velocity.x + b.body.velocity.x) / 2) * retain,
      y: ((a.body.velocity.y + b.body.velocity.y) / 2) * retain,
    });
    Body.setAngularVelocity(merged.body, 0);

    merged.body.plugin.mergedFrom = [a.id, b.id];
    this.physics.add(merged.body);
    this.totalMerges += 1;
    this.onMerge?.({ a, b, merged });
  }

  reset() {
    this.queue = [];
    this.queuedKeys.clear();
  }
}
