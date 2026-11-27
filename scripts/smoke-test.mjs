/**
 * 邏輯冒煙測試（不需要瀏覽器）：
 *   1. 合成系統：兩個同級角色碰撞 → 只生成一個下一級角色，onMerge 只觸發一次
 *   2. 遊戲結束判定：角色停在警戒線上方過久 → 判負
 *   3. 隨機投放等級：只會落在可投放範圍（1..4）
 *
 * 用法：npm run test:physics
 */
import { PhysicsWorld } from '../src/core/PhysicsWorld.js';
import { MergeSystem } from '../src/core/MergeSystem.js';
import { GameOverDetector } from '../src/core/GameOverDetector.js';
import { Idol } from '../src/entities/Idol.js';
import { PHYSICS } from '../src/config/gameConfig.js';
import { randomSpawnLevel } from '../src/config/idols.js';

let failed = false;
const assert = (cond, msg) => {
  if (cond) console.log('PASS:', msg);
  else {
    console.error('FAIL:', msg);
    failed = true;
  }
};

// 1) 合成邏輯
{
  const physics = new PhysicsWorld();
  const merges = [];
  const merge = new MergeSystem({ physics, onMerge: ({ merged }) => merges.push(merged) });
  physics.onCollisionStart((pairs) => merge.handlePairs(pairs));

  const a = new Idol(1, 200, 400);
  const b = new Idol(1, 224, 400); // 半徑 16，兩者距離 24 < 32 → 重疊
  physics.add(a.body);
  physics.add(b.body);

  for (let i = 0; i < 8; i += 1) {
    physics.step(PHYSICS.fixedStep);
    merge.process();
  }

  const alive = [a, b, ...merges].filter((idol) => idol.isActive());
  assert(alive.length === 1, `兩個 1 級合成後應只剩 1 個（實際 ${alive.length}）`);
  assert(alive[0]?.level === 2, `合成結果應為 2 級（實際 ${alive[0]?.level}）`);
  assert(merges.length === 1, `onMerge 應只觸發一次（實際 ${merges.length}）`);
}

// 2) 遊戲結束判定
{
  const detector = new GameOverDetector();
  const idol = new Idol(1, 200, 40); // 中心在警戒線上方，且靜止
  const over = detector.update([idol], 1600, idol.createdAt + 2000);
  assert(over === true, '角色停在警戒線上方超過 grace 應判負');
}

// 3) 隨機投放等級範圍
{
  let ok = true;
  for (let i = 0; i < 100; i += 1) {
    const lv = randomSpawnLevel();
    if (lv < 1 || lv > 4) {
      ok = false;
      assert(false, `隨機等級超出範圍：${lv}`);
      break;
    }
  }
  if (ok) assert(true, '隨機投放等級皆在 1..4');
}

console.log(failed ? 'SMOKE TEST FAILED' : 'SMOKE TEST PASSED');
process.exit(failed ? 1 : 0);
