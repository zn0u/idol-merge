import Matter from 'matter-js';
import { PHYSICS } from '../config/gameConfig.js';
import { idolByLevel } from '../config/idols.js';
import { now } from '../utils/math.js';

let nextId = 1;

/**
 * 一個角色 = 定義資料 + 一個 Matter.js 圓形剛體。
 * 這裡不碰 DOM，方便在 Node 中做物理 / 合成邏輯測試。
 *
 * 重要：物理半徑（body.circleRadius）與顯示半徑（displayRadius）分開，
 * 預設兩者相同，確保看到的大小就是碰撞的大小。
 */
export class Idol {
  constructor(level, x, y, { fromMerge = false } = {}) {
    const def = idolByLevel(level);

    this.id = nextId++;
    this.level = level;
    this.def = def;
    this.radius = def.radius;
    this.displayRadius = def.radius * (def.displayScale ?? 1);
    this.fromMerge = fromMerge;

    /** @type {'active' | 'merged'} */
    this.state = 'active';
    this.removed = false;
    this.createdAt = now();
    this.overLineMs = 0;

    this.body = Matter.Bodies.circle(x, y, def.radius, {
      label: 'idol',
      restitution: PHYSICS.restitution,
      friction: PHYSICS.friction,
      frictionStatic: PHYSICS.frictionStatic,
      frictionAir: PHYSICS.frictionAir,
      density: PHYSICS.density,
      slop: PHYSICS.slop,
    });

    // 透過 plugin 反向取得實體，避免每幀掃描陣列
    this.body.plugin.idol = this;
    this.body.plugin.level = level;
  }

  get position() {
    return this.body.position;
  }

  isActive() {
    return this.state === 'active' && !this.removed;
  }
}
