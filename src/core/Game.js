import { PhysicsWorld } from './PhysicsWorld.js';
import { MergeSystem } from './MergeSystem.js';
import { InputController } from './InputController.js';
import { GameOverDetector } from './GameOverDetector.js';
import { Renderer } from '../render/Renderer.js';
import { Idol } from '../entities/Idol.js';
import { WORLD, PHYSICS, DROP } from '../config/gameConfig.js';
import { idolByLevel, randomSpawnLevel } from '../config/idols.js';
import { milestoneProgress, milestonesInRange } from '../config/milestones.js';
import { clamp, now } from '../utils/math.js';

/**
 * 遊戲主控制器：串接物理、合成、輸入、渲染與 UI，
 * 並管理「ready → playing → over」狀態機與固定步長遊戲迴圈。
 *
 * 效能重點：
 *   - 固定步長 + 最多 3 步 / 幀，手機掉幀時不會雪崩
 *   - 每步只做 O(n) 的 contain 校正，不做全場掃描
 *   - 分數 / HUD 每幀最多更新一次（不在每個合成事件裡寫 DOM）
 */
export class Game {
  constructor({ canvas, assets, effects, hud, overlay, milestone, scoreStore }) {
    this.canvas = canvas;
    this.assets = assets;
    this.effects = effects;
    this.hud = hud;
    this.overlay = overlay;
    this.milestone = milestone;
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
      canDrop: () => this.state === 'playing' && !this.paused,
    });

    this.idols = [];
    this.score = 0;
    this.shownScore = 0;
    this.best = scoreStore.best;
    this.startBest = this.best;
    this.heldLevel = randomSpawnLevel();
    this.nextLevel = randomSpawnLevel();
    this.heldX = WORLD.width / 2;
    this.lastDropAt = -Infinity;
    this.dangerPressure = 0;
    this.state = 'ready';

    /** 播放里程碑 CG 時暫停物理與輸入 */
    this.paused = false;
    this.milestoneQueue = [];
    this.firedMilestones = new Set();
    this.combo = 0;
    this.lastMergeAt = -Infinity;

    this._last = 0;
    this._acc = 0;
    this._raf = 0;

    // 打破紀錄當下就會 save；頁面被切到背景 / 關閉前再存一次，
    // 避免手機瀏覽器在遊戲中把頁面殺掉造成最高分遺失
    this._saveBestNow = () => {
      if (this.best > 0) this.scoreStore.save(this.best);
    };
    window.addEventListener('pagehide', this._saveBestNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this._saveBestNow();
    });

    this.input.setEnabled(false);
    this.hud.setScore(0, { bump: false });
    this.hud.setBest(this.best);
    this.hud.setNext(idolByLevel(this.nextLevel));
    this.hud.setCombo(0);
    this.hud.setMilestoneProgress(milestoneProgress(0));

    // 開始畫面也要持續繪製，否則視窗尺寸變化時畫布會變成空白
    this._last = now();
    this._raf = requestAnimationFrame((t) => this.#tick(t));
    this.overlay.showStart();
  }

  /** 開始一局（也作為重新開始） */
  start() {
    this.physics.clearIdols();
    this.idols.length = 0;
    this.effects.clear();
    this.mergeSystem.reset();
    this.gameOverDetector.reset();

    this.score = 0;
    this.shownScore = 0;
    this.startBest = this.scoreStore.best;
    this.best = this.startBest;
    this.heldLevel = randomSpawnLevel();
    this.nextLevel = randomSpawnLevel();
    this.heldX = WORLD.width / 2;
    this.lastDropAt = -Infinity;
    this.dangerPressure = 0;

    // 清掉上一局的里程碑狀態
    this.paused = false;
    this.milestoneQueue.length = 0;
    this.firedMilestones.clear();
    this.combo = 0;
    this.lastMergeAt = -Infinity;
    this.milestone?.hide();

    this.state = 'playing';
    this.input.setEnabled(true);

    this.hud.setScore(0, { bump: false });
    this.hud.setBest(this.best);
    this.hud.setNext(idolByLevel(this.nextLevel));
    this.hud.setCombo(0);
    this.hud.setMilestoneProgress(milestoneProgress(0));
    this.overlay.hide();

    this._last = now();
    this._acc = 0;
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame((t) => this.#tick(t));
  }

  #onMove(x) {
    if (this.state !== 'playing' || this.paused) return;
    const r = idolByLevel(this.heldLevel).radius;
    this.heldX = clamp(x, r + DROP.edgePadding, WORLD.width - r - DROP.edgePadding);
  }

  #drop() {
    if (this.state !== 'playing' || this.paused) return;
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

    // 連擊：短時間內連續合成會累加
    const t = now();
    this.combo = t - this.lastMergeAt < 900 ? this.combo + 1 : 1;
    this.lastMergeAt = t;
    this.hud.setCombo(this.combo);

    // 特效可以有，但 HUD 分數留到幀尾統一更新，避免連鎖合成時連續觸發 DOM 重排
    const { x, y } = merged.position;
    this.effects.burst(x, y, merged.def.color, merged.displayRadius);
    this.effects.popup(x, y - merged.displayRadius - 10, `+${merged.def.mergePoints}`, '#ffd166');
  }

  /** 把這次分數變化跨過的里程碑排進佇列（同一局每個只播放一次） */
  #queueMilestones(from, to) {
    const hits = milestonesInRange(from, to);
    for (let i = 0; i < hits.length; i += 1) {
      const m = hits[i];
      if (this.firedMilestones.has(m.score)) continue;
      this.firedMilestones.add(m.score);
      this.milestoneQueue.push(m);
    }
  }

  #showNextMilestone() {
    if (!this.milestone || this.milestoneQueue.length === 0) return;
    const m = this.milestoneQueue.shift();

    this.paused = true;
    this.input.setEnabled(false);
    this.combo = 0;
    this.hud.setCombo(0);
    this.milestone.show(m, { score: this.score, best: this.best });
  }

  /** 由 MilestoneOverlay 在關閉動畫結束後呼叫 */
  resumeFromMilestone() {
    if (this.state !== 'playing') return;
    this.paused = false;
    this.input.setEnabled(true);
    // 避免暫停期間累積的 dt 在恢復瞬間一次補上
    this._last = now();
    this._acc = 0;
    if (this.milestoneQueue.length > 0) this.#showNextMilestone();
  }

  /** 就地移除已合成的角色，避免每幀配置新陣列 */
  #compact() {
    let write = 0;
    for (let read = 0; read < this.idols.length; read += 1) {
      const idol = this.idols[read];
      if (idol.isActive()) {
        this.idols[write] = idol;
        write += 1;
      }
    }
    this.idols.length = write;
  }

  #tick(t) {
    this._raf = requestAnimationFrame((tt) => this.#tick(tt));

    const dt = Math.min(50, Math.max(0, t - this._last));
    this._last = t;

    if (this.state === 'playing' && !this.paused) {
      this._acc += dt;

      let steps = 0;
      while (this._acc >= PHYSICS.fixedStep && steps < PHYSICS.maxStepsPerFrame) {
        this.physics.step(PHYSICS.fixedStep);
        this.mergeSystem.process();
        this.physics.contain(this.idols);
        this._acc -= PHYSICS.fixedStep;
        steps += 1;
      }
      // 若跟不上幀率就丟棄積累，避免「螺旋式死亡」
      if (steps === PHYSICS.maxStepsPerFrame) this._acc = 0;

      this.#compact();

      // 連擊計時器：超過 1.2 秒沒有新合成就收起
      if (this.combo > 0 && t - this.lastMergeAt > 1200) {
        this.combo = 0;
        this.hud.setCombo(0);
      }

      if (this.score !== this.shownScore) {
        const prev = this.shownScore;
        this.shownScore = this.score;
        this.hud.setScore(this.score);
        this.hud.setMilestoneProgress(milestoneProgress(this.score));
        if (this.score > this.best) {
          this.best = this.score;
          this.hud.setBest(this.best);
          // 立刻寫進 storage，而不是等遊戲結束才存
          this.scoreStore.save(this.best);
        }
        this.#queueMilestones(prev, this.score);
      }

      if (this.gameOverDetector.update(this.idols, dt, t)) {
        this.#endGame();
      } else {
        this.#updateDangerPressure();
      }

      // 遊戲仍在進行才播放里程碑（同一幀結束遊戲時以結束為優先）
      if (this.state === 'playing' && !this.paused && this.milestoneQueue.length > 0) {
        this.#showNextMilestone();
      }
    }

    this.effects.update(dt);

    // 只有「畫面真的會變」時才重繪：
    // 開始 / 結束畫面、CG 播放期間都是靜止的，沒必要每幀重畫整張畫布
    const animating = (this.state === 'playing' && !this.paused) || this.effects.isActive();
    if (animating || this.renderer.dirty) {
      this.#render(t);
    }
  }

  #updateDangerPressure() {
    let max = 0;
    for (let i = 0; i < this.idols.length; i += 1) {
      const idol = this.idols[i];
      if (idol.overLineMs > 0) {
        const p = idol.overLineMs / this.gameOverDetector.graceMs;
        if (p > max) max = p;
      }
    }
    this.dangerPressure = clamp(max, 0, 1);
  }

  #endGame() {
    if (this.state !== 'playing') return;
    this.state = 'over';
    this.input.setEnabled(false);

    // 確保最終分數有寫進 HUD
    if (this.score !== this.shownScore) {
      this.shownScore = this.score;
      this.hud.setScore(this.score);
    }
    if (this.score > this.best) {
      this.best = this.score;
      this.hud.setBest(this.best);
    }

    // 保證結束時畫面會再描繪一次（之後沒有動畫就會停止重繪）
    this.renderer.dirty = true;

    this.scoreStore.save(this.best);
    const isNewBest = this.best > this.startBest && this.best > 0;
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
