import Matter from 'matter-js';
import { WORLD, PHYSICS } from '../config/gameConfig.js';

const { Engine, Composite, Bodies, Events } = Matter;

const FLOOR_GAP = 2; // 地板表面距離畫面底部 2px

/**
 * 包住 Matter.js 的物理世界：容器牆壁、固定步長推進、碰撞事件。
 * 不依賴 DOM，可直接在 Node 中測試。
 */
export class PhysicsWorld {
  constructor() {
    this.engine = Engine.create({ enableSleeping: false });
    this.engine.gravity.y = PHYSICS.gravityY;
    this.engine.gravity.scale = 0.001;

    // 提高求解品質，讓堆疊更穩定、不易穿插
    this.engine.positionIterations = 8;
    this.engine.velocityIterations = 6;

    this.world = this.engine.world;
    this.walls = this.#createWalls();
    Composite.add(this.world, this.walls);
  }

  #createWalls() {
    const t = PHYSICS.wallThickness;
    const w = WORLD.width;
    const h = WORLD.height;
    const floorY = h - FLOOR_GAP;

    const opts = {
      isStatic: true,
      label: 'wall',
      friction: 0.6,
      frictionStatic: 1,
      restitution: 0.02,
    };

    return [
      // 地板
      Bodies.rectangle(w / 2, floorY + t / 2, w + t * 2, t, opts),
      // 左牆
      Bodies.rectangle(-t / 2, h / 2, t, h * 3, opts),
      // 右牆
      Bodies.rectangle(w + t / 2, h / 2, t, h * 3, opts),
      // 遠方天花板（防止合成時的衝擊把角色推出畫面）
      Bodies.rectangle(w / 2, -1200, w + t * 2, t, opts),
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
