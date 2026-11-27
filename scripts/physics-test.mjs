/**
 * 物理 / 合成機制測試（不需要瀏覽器）
 *
 * 這份測試模擬 Game 的固定步長迴圈：
 *   Engine.update → MergeSystem.process → PhysicsWorld.contain → 清除已合成角色
 *
 * 涵蓋：
 *   1.  自然重力與落地
 *   2.  基本合成（只生成一個、只觸發一次）
 *   3.  三個同級接觸：不得重複合成
 *   4.  連鎖合成
 *   5.  最高等級不再合成
 *   6.  合成位置夾在容器內（貼牆 / 貼地板）
 *   7.  高速穿地防護
 *   8.  大量投放壓力測試（不穿牆、不飛出、無 NaN）
 *   9.  堆疊穩定度（靜置不抖動）
 *   10. 遊戲結束判定（短暫碰撞不誤判）
 *   11. 半徑設定合理性
 *   12. 不重複生成角色
 *   13. 效能取樣
 *
 * 用法：npm run test:physics
 */
import { PhysicsWorld } from '../src/core/PhysicsWorld.js';
import { MergeSystem } from '../src/core/MergeSystem.js';
import { GameOverDetector } from '../src/core/GameOverDetector.js';
import { Idol } from '../src/entities/Idol.js';
import { PHYSICS, WORLD, DANGER, MERGE } from '../src/config/gameConfig.js';
import { IDOLS, MAX_LEVEL, randomSpawnLevel } from '../src/config/idols.js';

// ---------------------------------------------------------------- 測試框架

let passed = 0;
let failed = 0;

function ok(cond, msg, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`PASS  ${msg}`);
  } else {
    failed += 1;
    console.error(`FAIL  ${msg}${detail ? `  (${detail})` : ''}`);
  }
}

function section(title) {
  console.log(`\n── ${title} ${'─'.repeat(Math.max(0, 52 - title.length))}`);
}

// ---------------------------------------------------------------- 模擬器

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 與 Game 的物理步驟完全一致的模擬器 */
function makeSim() {
  const physics = new PhysicsWorld();
  const idols = [];
  const merges = [];
  const created = [];
  const spawnSpeeds = [];

  const system = new MergeSystem({
    physics,
    onMerge: ({ merged }) => {
      // 在合成「當下」記錄速度，才能驗證新角色不是被父物件動量彈出的
      spawnSpeeds.push(Math.hypot(merged.body.velocity.x, merged.body.velocity.y));
      merges.push(merged);
      idols.push(merged);
      created.push(merged);
    },
  });
  physics.onCollisionStart((pairs) => system.handlePairs(pairs));

  const sim = {
    physics,
    idols,
    merges,
    created,
    spawnSpeeds,
    system,

    add(level, x, y) {
      const idol = new Idol(level, x, y);
      physics.add(idol.body);
      idols.push(idol);
      created.push(idol);
      return idol;
    },

    step(n = 1) {
      for (let i = 0; i < n; i += 1) {
        physics.step(PHYSICS.fixedStep);
        system.process();
        physics.contain(idols);
        let w = 0;
        for (let r = 0; r < idols.length; r += 1) {
          if (idols[r].isActive()) {
            idols[w] = idols[r];
            w += 1;
          }
        }
        idols.length = w;
      }
      return sim;
    },

    countOf(level) {
      return idols.filter((i) => i.level === level).length;
    },

    /** 回傳第一個越界的角色（含容許誤差），沒有則回傳 null */
    findOutOfBounds(margin = PHYSICS.containmentTolerance + 0.5) {
      for (const idol of idols) {
        const b = idol.body;
        const r = b.circleRadius;
        const { x, y } = b.position;
        if (!Number.isFinite(x) || !Number.isFinite(y)) return idol;
        if (x - r < -margin || x + r > WORLD.width + margin) return idol;
        if (y - r < -margin || y + r > physics.floorY + margin) return idol;
      }
      return null;
    },

    maxSpeed() {
      let m = 0;
      for (const idol of idols) {
        m = Math.max(m, Math.hypot(idol.body.velocity.x, idol.body.velocity.y));
      }
      return m;
    },
  };

  return sim;
}

function describeBody(idol) {
  const b = idol.body;
  return `L${idol.level} (${b.position.x.toFixed(1)}, ${b.position.y.toFixed(1)}) r=${b.circleRadius}`;
}

// ================================================================ 1. 重力

section('1. 自然重力與落地');
{
  const sim = makeSim();
  const idol = sim.add(1, 200, 80);
  const startY = idol.body.position.y;
  let steps = 0;
  let velocityGrew = false;
  let prevV = 0;

  // 一直跑到角色底部碰到地板為止
  while (steps < 400 && idol.body.position.y + idol.radius < WORLD.height - 1) {
    sim.step(1);
    steps += 1;
    const v = idol.body.velocity.y;
    if (v > prevV + 1e-6) velocityGrew = true;
    prevV = v;
  }
  const landedY = idol.body.position.y;

  ok(velocityGrew, '角色下落時速度持續增加（受重力影響）');
  ok(landedY > startY + 200, `角色確實往下落（移動 ${(landedY - startY).toFixed(0)}px）`);
  ok(steps > 10 && steps < 240, `下落時間合理（${steps} 步 ≈ ${(steps / 60).toFixed(2)} 秒）`);

  // 落地後應在幾步內靜止（有摩擦、不亂彈）
  sim.step(90);
  ok(
    Math.hypot(idol.body.velocity.x, idol.body.velocity.y) < 0.2,
    '落地後會自然靜止（不會一直彈跳）',
  );
}

// ================================================================ 2. 基本合成

section('2. 基本合成');
{
  const sim = makeSim();
  const a = sim.add(1, 200, 500);
  const b = sim.add(1, 224, 500); // 半徑 16，距離 24 < 32 → 重疊

  sim.step(10);

  ok(sim.merges.length === 1, `兩個同級合成只觸發一次（實際 ${sim.merges.length}）`);
  ok(sim.merges[0]?.level === 2, `合成結果為下一級（實際 L${sim.merges[0]?.level}）`);
  ok(sim.idols.length === 1, `場上只剩一個角色（實際 ${sim.idols.length}）`);
  ok(sim.physics.idolBodyCount === 1, `物理世界只剩一個角色剛體（實際 ${sim.physics.idolBodyCount}）`);
  ok(!a.isActive() && !b.isActive(), '被合成的兩個角色都已停用');

  const merged = sim.idols[0];
  const midX = (200 + 224) / 2;
  ok(Math.abs(merged.body.position.x - midX) < 2, `合成位置接近兩者中點（實際 ${merged.body.position.x.toFixed(1)}）`);
  ok(sim.spawnSpeeds[0] < 0.001, `合成當下新角色速度為 0（實際 ${sim.spawnSpeeds[0].toFixed(4)}）`);
}

// ================================================================ 3. 重複觸發

section('3. 三個同級接觸：不得重複合成');
{
  const sim = makeSim();
  sim.add(1, 180, 600);
  sim.add(1, 206, 600);
  sim.add(1, 232, 600); // 兩兩相距 26 < 32，全部互相接觸

  sim.step(20);

  ok(sim.merges.length === 1, `三個同級只合成一次（實際 ${sim.merges.length}）`);
  ok(sim.countOf(2) === 1, `產生一個 2 級角色（實際 ${sim.countOf(2)}）`);
  ok(sim.countOf(1) === 1, `剩下一個 1 級角色（實際 ${sim.countOf(1)}）`);
  ok(sim.idols.length === 2, `場上角色數正確（實際 ${sim.idols.length}）`);
}

// ================================================================ 4. 連鎖合成

section('4. 連鎖合成');
{
  const sim = makeSim();
  // 2x2 方塊：水平 / 垂直相鄰都接觸 → 兩組合成後，兩個新 2 級互相接觸 → 連鎖成 3 級
  sim.add(1, 186, 700);
  sim.add(1, 214, 700);
  sim.add(1, 186, 672);
  sim.add(1, 214, 672);

  sim.step(40);

  ok(sim.merges.length === 3, `連鎖合成共 3 次（實際 ${sim.merges.length}）`);
  ok(sim.countOf(3) === 1, `最終得到一個 3 級角色（實際 ${sim.countOf(3)}）`);
  ok(sim.idols.length === 1, `最終只剩一個角色（實際 ${sim.idols.length}）`);
  ok(sim.physics.idolBodyCount === 1, `物理世界也只有一個剛體（實際 ${sim.physics.idolBodyCount}）`);
  ok(sim.system.totalMerges === 3, `合成計數器為 3（實際 ${sim.system.totalMerges}）`);
}

// ================================================================ 5. 最高級

section('5. 最高等級不再合成');
{
  const sim = makeSim();
  sim.add(MAX_LEVEL, 170, 500);
  sim.add(MAX_LEVEL, 230, 500);
  sim.step(30);

  ok(sim.merges.length === 0, `最高級角色不會合成（實際 ${sim.merges.length}）`);
  ok(sim.idols.length === 2, `兩個最高級角色都保留（實際 ${sim.idols.length}）`);
}

// ================================================================ 6. 合成位置

section('6. 合成位置夾在容器內');
{
  // 貼左牆：L10 半徑 88，合成 L11 半徑 102
  const sim = makeSim();
  sim.add(10, 90, 400);
  sim.add(10, 110, 400);
  sim.step(8);

  const merged = sim.merges[0];
  ok(!!merged, '貼牆的兩個同級角色成功合成');
  if (merged) {
    const r = merged.body.circleRadius;
    const { x, y } = merged.body.position;
    ok(x - r >= -0.01, `新角色不卡進左牆（x=${x.toFixed(2)}, r=${r}）`);
    ok(x + r <= WORLD.width + 0.01, '新角色不超出右牆');
    ok(y + r <= WORLD.height + 0.01, '新角色不穿過地板');
    ok(sim.findOutOfBounds() === null, '合成後所有角色都在容器內');
  }

  // 貼地板：兩個小角色在地板附近合成
  const sim2 = makeSim();
  sim2.add(1, 200, WORLD.height - 16);
  sim2.add(1, 220, WORLD.height - 16);
  sim2.step(8);
  const m2 = sim2.merges[0];
  ok(!!m2, '貼地板的兩個同級角色成功合成');
  if (m2) {
    ok(
      m2.body.position.y + m2.body.circleRadius <= WORLD.height + PHYSICS.containmentTolerance,
      `新角色不穿過地板（bottom=${(m2.body.position.y + m2.body.circleRadius).toFixed(2)}）`,
    );
  }
}

// ================================================================ 7. 穿地防護

section('7. 高速穿地 / 穿牆防護');
{
  const sim = makeSim();
  const idol = sim.add(1, 200, 700);
  // 給一個遠超正常下落的速度，模擬碰撞求解異常
  idleSetVelocity(idol, 0, 120);

  sim.step(1);

  const { y } = idol.body.position;
  const expectedTop = WORLD.height - idol.radius;
  ok(y <= expectedTop + PHYSICS.containmentTolerance, `穿地後被拉回地板上方（y=${y.toFixed(1)}）`);
  ok(sim.findOutOfBounds() === null, '角色沒有留在地板下');

  // 水平高速撞牆
  const sim2 = makeSim();
  const b = sim2.add(1, 200, 400);
  idleSetVelocity(b, 90, 0);
  sim2.step(1);
  ok(sim2.findOutOfBounds() === null, `高速撞牆後仍在容器內（x=${b.body.position.x.toFixed(1)}）`);
  ok(sim2.maxSpeed() <= PHYSICS.maxSpeed + 0.01, `速度被限制在上限內（${sim2.maxSpeed().toFixed(2)}）`);
}

// ================================================================ 8. 壓力測試

section('8. 大量投放壓力測試');
{
  const sim = makeSim();
  const rng = makeRng(20261127);
  let outOfBoundsDuringRun = 0;

  for (let i = 0; i < 70; i += 1) {
    const level = 1 + Math.floor(rng() * 4);
    const def = IDOLS[level - 1];
    const x = def.radius + rng() * (WORLD.width - def.radius * 2);
    sim.add(level, x, 90);

    for (let s = 0; s < 8; s += 1) {
      sim.step(1);
      if (sim.findOutOfBounds() !== null) outOfBoundsDuringRun += 1;
    }
  }
  sim.step(900);

  const bad = sim.findOutOfBounds();
  ok(outOfBoundsDuringRun === 0, `投放過程中沒有任何角色越界（違規影格 ${outOfBoundsDuringRun}）`);
  ok(bad === null, bad ? `最終仍有角色越界：${describeBody(bad)}` : '最終所有角色都在容器內');
  ok(sim.maxSpeed() <= PHYSICS.maxSpeed + 0.01, `所有角色速度都在上限內（max=${sim.maxSpeed().toFixed(2)}）`);

  let allFinite = true;
  for (const idol of sim.idols) {
    const b = idol.body;
    if (!Number.isFinite(b.position.x) || !Number.isFinite(b.position.y)) allFinite = false;
    if (!Number.isFinite(b.angle)) allFinite = false;
  }
  ok(allFinite, '沒有 NaN / Infinity 的座標');

  ok(sim.physics.idolBodyCount === sim.idols.length, `物理剛體數與角色數一致（${sim.physics.idolBodyCount} / ${sim.idols.length}）`);
  ok(sim.merges.length > 0, `壓力測試中確實發生過合成（${sim.merges.length} 次）`);
}

// ================================================================ 9. 堆疊穩定

section('9. 堆疊穩定度（靜置不抖動）');
{
  const sim = makeSim();
  const rng = makeRng(5150);
  // 隨機倒入 18 顆，模擬一局中段的擁擠狀態
  for (let i = 0; i < 18; i += 1) {
    const level = 1 + Math.floor(rng() * 3);
    const radius = IDOLS[level - 1].radius;
    sim.add(level, radius + rng() * (WORLD.width - radius * 2), 90);
    sim.step(10);
  }

  // 讓它自然靜止：必須「連續 3 秒」都幾乎不動才算穩定，
  // 避免某一顆球剛好停在滾動的瞬間被誤判
  let settleSteps = 0;
  let stillFor = 0;
  while (settleSteps < 9000 && stillFor < 180) {
    sim.step(10);
    settleSteps += 10;
    if (sim.maxSpeed() < 0.08) stillFor += 10;
    else stillFor = 0;
  }
  ok(settleSteps < 9000, `系統在 ${settleSteps} 步（${(settleSteps / 60).toFixed(1)} 秒）內完全靜止`);
  console.log(`      靜止時最大速度 ${sim.maxSpeed().toFixed(4)}`);

  const before = sim.idols.map((i) => ({ id: i.id, x: i.body.position.x, y: i.body.position.y }));
  sim.step(120); // 再跑 2 秒
  const after = new Map(sim.idols.map((i) => [i.id, i.body.position]));

  let maxDrift = 0;
  for (const b of before) {
    const p = after.get(b.id);
    if (!p) continue;
    maxDrift = Math.max(maxDrift, Math.hypot(p.x - b.x, p.y - b.y));
  }
  ok(maxDrift < 2, `靜置 2 秒後位移極小（最大 ${maxDrift.toFixed(3)}px）`);
  ok(sim.findOutOfBounds() === null, '堆疊過程中沒有角色越界');
}

// ================================================================ 10. 結束判定

section('10. 遊戲結束判定');
{
  const detector = new GameOverDetector();

  // a. 短暫經過警戒線（正在快速下墜）→ 不判定
  {
    const idol = new Idol(1, 200, 60);
    idol.createdAt -= 5000; // 假裝已存在很久
    let over = false;
    for (let i = 0; i < 30; i += 1) {
      over = detector.update([idol], 16, idol.createdAt + 5000 + i * 16) || over;
    }
    ok(!over, '角色快速經過警戒線時不會誤判結束');
  }

  // b. 停在警戒線上方 0.5 秒 → 還不判定
  {
    const idol = new Idol(1, 200, 40);
    idol.createdAt -= 5000;
    const over = detector.update([idol], 500, idol.createdAt + 5500);
    ok(!over, '停在警戒線上方 0.5 秒還不算結束');
  }

  // c. 持續停留超過 grace → 判定結束
  {
    const idol = new Idol(1, 200, 40);
    idol.createdAt -= 5000;
    let over = false;
    for (let t = 0; t <= DANGER.graceMs + 200; t += 50) {
      over = detector.update([idol], 50, idol.createdAt + 5000 + t) || over;
    }
    ok(over, `持續停留超過 ${DANGER.graceMs}ms 才判定結束`);
  }

  // d. 剛投放的角色（尚未成熟）不會立刻判負
  {
    const idol = new Idol(1, 200, 40);
    const over = detector.update([idol], 1000, idol.createdAt + 100);
    ok(!over, '剛投放的角色不計入結束判定');
  }

  // e. 離開警戒區後計時器會回落
  {
    const idol = new Idol(1, 200, 40);
    idol.createdAt -= 5000;
    detector.update([idol], 900, idol.createdAt + 6000);
    const before = idol.overLineMs;
    idol.body.position.y = 400; // 掉到線下（直接改位置，僅測試計時器）
    idol.body.bounds.min.y = 400 - 16;
    detector.update([idol], 400, idol.createdAt + 6500);
    ok(idol.overLineMs < before, `離開警戒線後計時器回落（${before.toFixed(0)} → ${idol.overLineMs.toFixed(0)}）`);
  }
}

// ================================================================ 11. 半徑

section('11. 角色尺寸與碰撞半徑');
{
  let monotonic = true;
  let fits = true;
  let radiusMatches = true;
  let displayMatches = true;

  for (let i = 0; i < IDOLS.length; i += 1) {
    const def = IDOLS[i];
    if (i > 0 && def.radius <= IDOLS[i - 1].radius) monotonic = false;
    if (def.radius * 2 >= WORLD.width) fits = false;

    const idol = new Idol(def.level, WORLD.width / 2, 300);
    if (Math.abs(idol.body.circleRadius - def.radius) > 0.001) radiusMatches = false;
    if (Math.abs(idol.displayRadius - def.radius * (def.displayScale ?? 1)) > 0.001) displayMatches = false;
  }

  ok(monotonic, '等級越高、碰撞半徑越大（單調遞增）');
  ok(fits, '最大角色直徑仍小於容器寬度');
  ok(radiusMatches, '物理碰撞半徑與設定一致');
  ok(displayMatches, '顯示半徑與設定一致（看到的 = 撞到的）');
}

// ================================================================ 12. 不重複生成

section('12. 不重複生成角色');
{
  const sim = makeSim();
  const rng = makeRng(777);

  for (let i = 0; i < 25; i += 1) {
    sim.add(1 + Math.floor(rng() * 3), 80 + rng() * 240, 90);
    sim.step(10);
  }
  sim.step(600);

  const ids = sim.created.map((i) => i.id);
  const unique = new Set(ids);
  ok(ids.length === unique.size, `所有角色 ID 唯一（${ids.length} 個）`);

  // 每個合成出來的角色，都必須剛好對應兩個被消耗的角色
  const consumed = sim.created.filter((i) => !i.isActive());
  ok(
    consumed.length === sim.merges.length * 2,
    `消耗的角色數 = 合成次數 x2（${consumed.length} = ${sim.merges.length} x 2）`,
  );

  const activeCreated = sim.created.filter((i) => i.isActive());
  ok(
    activeCreated.length === sim.idols.length,
    `場上角色數與建立紀錄一致（${activeCreated.length} / ${sim.idols.length}）`,
  );

  const activeIds = new Set(sim.idols.map((i) => i.id));
  ok(activeIds.size === sim.idols.length, '場上沒有重複角色');

  const worldBodies = new Set(sim.physics.engine.world.bodies);
  const allInWorld = sim.idols.every((idol) => worldBodies.has(idol.body));
  ok(allInWorld, '場上每個角色都確實在物理世界中');
}

// ================================================================ 13. 效能

section('13. 效能取樣');
{
  const sim = makeSim();
  const rng = makeRng(4242);
  for (let i = 0; i < 45; i += 1) {
    const level = 1 + Math.floor(rng() * 4);
    const def = IDOLS[level - 1];
    sim.add(level, def.radius + rng() * (WORLD.width - def.radius * 2), 90);
    sim.step(3);
  }

  const t0 = performance.now();
  sim.step(600); // 10 秒的模擬
  const elapsed = performance.now() - t0;

  ok(elapsed < 4000, `45 顆角色模擬 600 步耗時 ${elapsed.toFixed(0)}ms（門檻 4000ms）`);
  ok(
    sim.findOutOfBounds() === null,
    '滿載情況下所有角色仍在容器內',
  );
  console.log(`      平均每步 ${(elapsed / 600).toFixed(3)}ms`);
}

// ================================================================ 14. 設定合理性

section('14. 物理設定合理性');
{
  ok(PHYSICS.maxStepsPerFrame <= 3, `每幀最多 ${PHYSICS.maxStepsPerFrame} 個物理步（避免卡頓）`);
  ok(Math.abs(PHYSICS.fixedStep - 1000 / 60) < 0.01, '使用固定 60Hz 物理步長');
  ok(PHYSICS.maxSpeed > 5 && PHYSICS.maxSpeed < 60, `速度上限合理（${PHYSICS.maxSpeed}）`);
  ok(MERGE.velocityRetain === 0, '合成後速度歸零（Suika 式）');
  ok(PHYSICS.wallThickness >= 80, `牆壁足夠厚（${PHYSICS.wallThickness}）`);
  ok(DANGER.graceMs >= 1000, `結束判定有足夠寬限（${DANGER.graceMs}ms）`);
  ok(DANGER.minAgeMs >= 800, `剛生成的角色不會立即判負（${DANGER.minAgeMs}ms）`);

  let spawnOk = true;
  for (let i = 0; i < 500; i += 1) {
    const lv = randomSpawnLevel();
    if (lv < 1 || lv > 4) spawnOk = false;
  }
  ok(spawnOk, '隨機投放等級都在 1..4');
}

// ---------------------------------------------------------------- 收尾

function idleSetVelocity(idol, x, y) {
  // 直接設定速度（不經過 Matter 的 Body 模組也可用 positionPrev 模擬）
  idol.body.velocity.x = x;
  idol.body.velocity.y = y;
  idol.body.positionPrev.x = idol.body.position.x - x;
  idol.body.positionPrev.y = idol.body.position.y - y;
}

console.log(`\n${'='.repeat(60)}`);
console.log(`通過 ${passed} 項，失敗 ${failed} 項`);
console.log(failed === 0 ? 'ALL PHYSICS TESTS PASSED' : 'PHYSICS TESTS FAILED');
process.exit(failed === 0 ? 0 : 1);
