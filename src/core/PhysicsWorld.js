import Matter from 'matter-js';
import { WORLD, PHYSICS } from '../config/gameConfig.js';
import { clamp } from '../utils/math.js';

const { Engine, Composite, Bodies, Body, Events } = Matter;

/**
 * 包住 Matter.js 的物理世界：容器牆壁、固定步長推進、碰撞事件，
 * 以及每個物理步之後的「安全校正」（contain）。
 *
 * contain() 是穩定性的最後一道防線：
 *   1. 把速度 / 角速度限制在合理範圍，避免碰撞求解異常把角色彈飛
 *   2. 把跑出容器（穿牆、穿地板、飛出頂端）的角色拉回界內並歸零該軸速度
 * 這些校正只處理「超出容許穿透量」的異常狀況，正常接觸完全不受影響，
 * 所以不會干擾堆疊與滾動。
 *
 * 不依賴 DOM，可直接在 Node 中測試。
 */
export class PhysicsWorld {
  constructor() {
    this.engine = Engine.create({ enableSleeping: false });
    this.engine.gravity.y = PHYSICS.gravityY;
    this.engine.gravity.scale = 0.001;

    // 提高求解品質，讓堆疊更穩定、不易穿插
    this.engine.positionIterations = PHYSICS.positionIterations;
    this.engine.velocityIterations = PHYSICS.velocityIterations;
    this.engine.constraintIterations = PHYSICS.constraintIterations;

    this.world = this.engine.world;
    this.floorY = WORLD.height;
    this.walls = this.#createWalls();
    Composite.add(this.world, this.walls);
  }

  #createWalls() {
    const t = PHYSICS.wallThickness;
    const w = WORLD.width;
    const h = WORLD.height;
    const floorTop = this.floorY;

    const opts = {
      isStatic: true,
      label: 'wall',
      friction: 0.6,
      frictionStatic: 1,
      restitution: PHYSICS.wallRestitution,
    };

    return [
      // 地板：上緣正好貼齊世界底部
      Bodies.rectangle(w / 2, floorTop + t / 2, w + t * 2, t, opts),
      // 左牆：右緣在 x = 0
      Bodies.rectangle(-t / 2, h / 2, t, h * 3, opts),
      // 右牆：左緣在 x = WORLD.width
      Bodies.rectangle(w + t / 2, h / 2, t, h * 3, opts),
    ];
  }

  add(body) {
    Composite.add(this.world, body);
  }

  remove(body) {
    Composite.remove(this.world, body);
  }

  step(delta) {
    Engine.update(this.engine, delta);
  }

  onCollisionStart(callback) {
    Events.on(this.engine, 'collisionStart', (event) => callback(event.pairs));
  }

  /**
   * 每個物理步之後呼叫：限制速度並把跑出容器的角色拉回界內。
   * @param {import('../entities/Idol.js').Idol[]} idols
   * @returns {number} 被校正的角色數量（測試 / 除錯用）
   */
  contain(idols) {
    const left = 0;
    const right = WORLD.width;
    const floor = this.floorY;
    const tol = PHYSICS.containmentTolerance;
    const maxSpeed = PHYSICS.maxSpeed;
    const maxAngular = PHYSICS.maxAngularSpeed;
    let corrections = 0;

    for (let i = 0; i < idols.length; i += 1) {
      const idol = idols[i];
      if (!idol.isActive()) continue;

      const body = idol.body;
      const r = body.circleRadius;

      let x = body.position.x;
      let y = body.position.y;
      let vx = body.velocity.x;
      let vy = body.velocity.y;
      let fixed = false;

      // 速度上限
      const speed = Math.hypot(vx, vy);
      if (speed > maxSpeed) {
        const k = maxSpeed / speed;
        vx *= k;
        vy *= k;
        fixed = true;
      }

      // 左右牆（穿透超過容許量才校正）
      if (x - r < left - tol) {
        x = left + r;
        if (vx < 0) vx = 0;
        fixed = true;
      } else if (x + r > right + tol) {
        x = right - r;
        if (vx > 0) vx = 0;
        fixed = true;
      }

      // 地板與頂端
      if (y + r > floor + tol) {
        y = floor - r;
        if (vy > 0) vy = 0;
        fixed = true;
      } else if (y - r < -tol) {
        y = r;
        if (vy < 0) vy = 0;
        fixed = true;
      }

      if (fixed) {
        // setPosition 之後一定要 setVelocity，否則 Matter 會用舊的
        // positionPrev 反推出一個巨大的速度，反而把角色彈飛
        Body.setPosition(body, { x, y }, false);
        Body.setVelocity(body, { x: vx, y: vy });
        corrections += 1;
      }

      const w = body.angularVelocity;
      if (w > maxAngular || w < -maxAngular) {
        Body.setAngularVelocity(body, clamp(w, -maxAngular, maxAngular));
      }
    }

    return corrections;
  }

  /** 移除所有角色（保留牆壁），用於重新開始 */
  clearIdols() {
    const bodies = Composite.allBodies(this.world).filter((b) => b.label === 'idol');
    for (const body of bodies) {
      Composite.remove(this.world, body);
    }
  }

  get idolBodyCount() {
    return Composite.allBodies(this.world).filter((b) => b.label === 'idol').length;
  }
}
