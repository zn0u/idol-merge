import { PhysicsWorld } from './PhysicsWorld.js';
import { MergeSystem } from './MergeSystem.js';
import { InputController } from './InputController.js';
import { GameOverDetector } from './GameOverDetector.js';
import { Renderer } from '../render/Renderer.js';
import { Idol } from '../entities/Idol.js';
import { WORLD, PHYSICS, DROP } from '../config/gameConfig.js';
import { idolByLevel, randomSpawnLevel } from '../config/idols.js';
import { clamp, now } from '../utils/math.js';

/**
 * 遊戲主控制器：串接物理、合成、輸入、渲染與 UI，
 * 並管理「ready → playing → over」狀態機與固定步長遊戲迴圈。
 */
export class Game {
  constructor({ canvas, assets, effects, hud, overlay, scoreStore }) {
    this.canvas = canvas;
    this.assets = assets;
    this.effects = effects;
    this.hud = hud;
    this.overlay = overlay;
    this.scoreStore = scoreStore;

    this.physics = new PhysicsWorld();
    this.renderer = new Renderer(canvas, assets);

    this.mergeSystem = new MergeSystem({
      physics: this.physics,
      onMerge: ({ merged }) => this.#onMerge(merged),
    });
    this.physics.onCollisionStart((pairs) => this.mergeSystem.handlePairs(pairs));

    this.gameOverDetector = new GameOverDetector();

    this.input = new InputController(canvas, {
      onMove: (x) => this.#onMove(x),
      onDrop: () => this.#drop(),
      canDrop: () => this.state === 'playing',
    });

    this.idols = [];
    this.score = 0;
    this.best = scoreStore.best;
    this.startBest = this.best;
    this.heldLevel = randomSpawnLevel();
    this.nextLevel = randomSpawnLevel();
    this.heldX = WORLD.width / 2;
    this.lastDropAt = -Infinity;
    this.dangerPressure = 0;
    this.state = 'ready';

    this._last = 0;
    this._acc = 0;
    this._raf = 0;

    this.input.setEnabled(false);
    this.hud.setScore(0, { bump: false });
    this.hud.setBest(this.best);
    this.hud.setNext(idolByLevel(this.nextLevel));

    // 開始畫面也要持續繪製，否則視窗尺寸變化時畫布會變成空白
    this._last = now();
    this._raf = requestAnimationFrame((t) => this.#tick(t));
    this.overlay.showStart();
  }

  /** 開始一局（也作為重新開始） */
  start() {
    this.physics.clearIdols();
    this.idols = [];
    this.effects.clear();
    this.mergeSystem.reset();
    this.gameOverDetector.reset();

    this.score = 0;
    this.startBest = this.scoreStore.best;
    this.best = this.startBest;
    this.heldLevel = randomSpawnLevel();
    this.nextLevel = randomSpawnLevel();
    this.heldX = WORLD.width / 2;
    this.lastDropAt = -Infinity;
    this.dangerPressure = 0;

    this.state = 'playing';
    this.input.setEnabled(true);

    this.hud.setScore(0, { bump: false });
    this.hud.setBest(this.best);
    this.hud.setNext(idolByLevel(this.nextLevel));
    this.overlay.hide();

    this._last = now();
    this._acc = 0;
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame((t) => this.#tick(t));
  }

  #onMove(x) {
    if (this.state !== 'playing') return;
    const r = idolByLevel(this.heldLevel).radius;
    this.heldX = clamp(x, r + DROP.edgePadding, WORLD.width - r - DROP.edgePadding);
  }

  #drop() {
    if (this.state !== 'playing') return;
    const t = now();
    if (t - this.lastDropAt < DROP.cooldownMs) return;
    this.lastDropAt = t;

    const r = idolByLevel(this.heldLevel).radius;
    const x = clamp(this.heldX, r + DROP.edgePadding, WORLD.width - r - DROP.edgePadding);
    this.heldX = x;

    const idol = new Idol(this.heldLevel, x, DROP.y);
    this.physics.add(idol.body);
    this.idols.push(idol);

    this.heldLevel = this.nextLevel;
    this.nextLevel = randomSpawnLevel();
    this.hud.setNext(idolByLevel(this.nextLevel));
  }

  #onMerge(merged) {
    // 新的角色一定要進到 Game 的角色陣列，否則不會被繪製、也不參與結束判定
    this.idols.push(merged);

    this.score += merged.def.mergePoints;
    this.hud.setScore(this.score);

    if (this.score > this.best) {
      this.best = this.score;
      this.hud.setBest(this.best);
    }

    const { x, y } = merged.position;
    this.effects.burst(x, y, merged.def.color, merged.displayRadius);
    this.effects.popup(x, y - merged.displayRadius - 10, `+${merged.def.mergePoints}`, '#ffd166');
  }

  #tick(t) {
    this._raf = requestAnimationFrame((tt) => this.#tick(tt));

    const dt = Math.min(50, t - this._last);
    this._last = t;

    if (this.state === 'playing') {
      this._acc += dt;

      let steps = 0;
      while (this._acc >= PHYSICS.fixedStep && steps < PHYSICS.maxStepsPerFrame) {
        this.physics.step(PHYSICS.fixedStep);
        this.mergeSystem.process();
        this._acc -= PHYSICS.fixedStep;
        steps += 1;
      }
      // 若跟不上幀率就丟棄積累，避免「螺旋式死亡」
      if (steps === PHYSICS.maxStepsPerFrame) this._acc = 0;

      // 清除已被合成掉的角色，避免陣列無限增長
      this.idols = this.idols.filter((idol) => idol.isActive());

      if (this.gameOverDetector.update(this.idols, dt, t)) {
        this.#endGame();
      } else {
        this.#updateDangerPressure();
      }
    }

    this.effects.update(dt);
    this.#render(t);
  }

  #updateDangerPressure() {
    let max = 0;
    for (const idol of this.idols) {
      const p = idol.overLineMs / this.gameOverDetector.graceMs;
      if (p > max) max = p;
    }
    this.dangerPressure = clamp(max, 0, 1);
  }

  #endGame() {
    if (this.state !== 'playing') return;
    this.state = 'over';
    this.input.setEnabled(false);
    this.scoreStore.save(this.best);
    const isNewBest = this.best > this.startBest && this.best > 0;
    this.hud.setBest(this.scoreStore.best);
    this.overlay.showGameOver({
      score: this.score,
      best: this.scoreStore.best,
      isNewBest,
    });
  }

  #render(t) {
    this.renderer.render({
      now: t,
      idols: this.idols,
      held: this.state === 'playing' ? idolByLevel(this.heldLevel) : null,
      heldX: this.heldX,
      dangerPressure: this.dangerPressure,
      effects: this.effects,
    });
  }
}
