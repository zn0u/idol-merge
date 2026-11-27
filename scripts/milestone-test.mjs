/**
 * 里程碑邏輯測試（不需要瀏覽器）
 *
 * 涵蓋門檻清單、跨越判定、進度條、資料完整性。
 * 用法：npm run test:milestones
 */
import {
  MILESTONES,
  milestonesInRange,
  nextMilestone,
  lastMilestone,
  milestoneProgress,
  cgUrlFor,
  milestoneArtwork,
} from '../src/config/milestones.js';
import { MILESTONES as CONFIG } from '../src/config/gameConfig.js';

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
  console.log(`\n── ${title} ${'─'.repeat(Math.max(0, 50 - title.length))}`);
}

// ---------------------------------------------------------------- 1. 清單

section('1. 里程碑清單');
{
  const values = MILESTONES.map((m) => m.score);
  ok(values.length > 0, `清單非空（${values.length} 個）`);

  let sorted = true;
  let unique = true;
  const seen = new Set();
  for (let i = 0; i < values.length; i += 1) {
    if (i > 0 && values[i] <= values[i - 1]) sorted = false;
    if (seen.has(values[i])) unique = false;
    seen.add(values[i]);
  }
  ok(sorted, '依分數嚴格遞增排序');
  ok(unique, '沒有重複門檻');

  // 使用者指定的數字
  for (const v of [413, 1000, 2000, 4130, 41300]) {
    ok(seen.has(v), `包含 ${v}`);
  }
  ok(seen.has(3000) && seen.has(4000) && seen.has(5000), '每 1000 分都有里程碑');

  // 特殊數字使用專屬標題
  const birthday = MILESTONES.find((m) => m.score === 413);
  ok(birthday?.title.includes('生日'), `413 顯示生日標題（${birthday?.title}）`);
  ok(birthday?.kicker === 'JIWOO DAY', '413 使用 JIWOO DAY 小標');
  ok(birthday?.label === '413', '413 的大字標籤正確');

  const tenTimes = MILESTONES.find((m) => m.score === 4130);
  ok(tenTimes?.label === '4130', '4130 的大字標籤正確');

  const hundred = MILESTONES.find((m) => m.score === 41300);
  ok(hundred?.label === '41300', '41300 的大字標籤正確');
}

// ---------------------------------------------------------------- 2. 資料完整

section('2. 每筆資料都完整');
{
  let complete = true;
  let levelsOk = true;
  let accentsOk = true;
  let cgOk = true;

  for (const m of MILESTONES) {
    if (!m.label || !m.title || !m.subtitle || !m.accent) complete = false;
    if (!Number.isInteger(m.level) || m.level < 1 || m.level > 11) levelsOk = false;
    if (!/^#[0-9a-f]{6}$/i.test(m.accent)) accentsOk = false;
    if (!/^cg-\d+\.png$/.test(m.cg)) cgOk = false;
  }

  ok(complete, '標籤 / 標題 / 副標 / 配色都有值');
  ok(levelsOk, '引用的角色等級都在 1..11');
  ok(accentsOk, '配色都是合法色碼');
  ok(cgOk, '都有對應的 CG 檔名（沒放圖時會自動用角色圖）');

  const art = milestoneArtwork(MILESTONES[0]);
  ok(!!art && art.level === MILESTONES[0].level, '能取得對應的角色素材');
  ok(cgUrlFor(MILESTONES[0]).endsWith(MILESTONES[0].cg), 'CG 路徑正確串接');
}

// ---------------------------------------------------------------- 3. 跨越判定

section('3. 跨越判定');
{
  const hit = (from, to) => milestonesInRange(from, to).map((m) => m.score);

  ok(hit(0, 413).join() === '413', '0 → 413 觸發一次');
  ok(hit(412, 413).join() === '413', '412 → 413 觸發');
  ok(hit(413, 1000).join() === '1000', '413 → 1000 只觸發 1000（413 不重複）');
  ok(hit(0, 0).length === 0, '沒有分數變化不觸發');
  ok(hit(500, 400).length === 0, '分數下降不觸發');
  ok(
    hit(0, 2500).join() === '413,1000,2000',
    `0 → 2500 依序觸發 413 / 1000 / 2000（${hit(0, 2500).join(',')}）`,
  );
  ok(hit(412, 4131).join() === '413,1000,2000,3000,4000,4130', '一次大幅加分會依序補發');
  ok(hit(999, 1000).join() === '1000', '999 → 1000 邊界正確');
  ok(hit(1000, 1000).length === 0, '剛好到 1000 不重複觸發');

  // 同一局每個里程碑只會播一次（用 Set 模擬 Game 的行為）
  const fired = new Set();
  const collected = [];
  for (const [from, to] of [
    [0, 500],
    [500, 1200],
    [1200, 2100],
  ]) {
    for (const m of milestonesInRange(from, to)) {
      if (fired.has(m.score)) continue;
      fired.add(m.score);
      collected.push(m.score);
    }
  }
  ok(collected.join() === '413,1000,2000', `多次加分不重複播放（${collected.join(',')}）`);
}

// ---------------------------------------------------------------- 4. 下一個 / 進度

section('4. 下一個里程碑與進度條');
{
  ok(nextMilestone(0)?.score === 413, '0 分的下一個是 413');
  ok(nextMilestone(413)?.score === 1000, '413 分的下一個是 1000');
  ok(nextMilestone(412)?.score === 413, '412 分的下一個是 413');
  ok(nextMilestone(10_000_000) === null, '超過全部里程碑時回傳 null');

  ok(lastMilestone(0) === null, '0 分尚未達成任何里程碑');
  ok(lastMilestone(412) === null, '412 分尚未達成');
  ok(lastMilestone(413)?.score === 413, '413 分已達成 413');
  ok(lastMilestone(999)?.score === 413, '999 分仍停在 413');

  const p0 = milestoneProgress(0);
  ok(p0.from === 0 && p0.to === 413 && p0.ratio === 0, '0 分：0 → 413，進度 0');

  const pHalf = milestoneProgress(206.5);
  ok(Math.abs(pHalf.ratio - 0.5) < 0.01, `一半分數 → 進度 50%（${(pHalf.ratio * 100).toFixed(1)}%）`);

  const p413 = milestoneProgress(413);
  ok(p413.from === 413 && p413.to === 1000 && p413.ratio === 0, '剛達成 413 時進度歸零、指向 1000');

  const pMax = milestoneProgress(9_999_999);
  ok(pMax.ratio === 1 && pMax.next === null, '全部達成後進度條滿格');
}

// ---------------------------------------------------------------- 5. 設定一致性

section('5. 與 gameConfig 設定一致');
{
  const specials = CONFIG.special.map((s) => s.value).sort((a, b) => a - b);
  for (const v of specials) {
    ok(MILESTONES.some((m) => m.score === v), `特殊數字 ${v} 出現在清單中`);
  }
  ok(CONFIG.roundStep === 1000, '整數里程碑間隔為 1000');
  ok(
    MILESTONES.length >=
      (CONFIG.roundEnd - CONFIG.roundStart) / CONFIG.roundStep + specials.length - 1,
    '整數里程碑數量符合設定範圍',
  );
}

console.log(`\n${'='.repeat(60)}`);
console.log(`通過 ${passed} 項，失敗 ${failed} 項`);
console.log(failed === 0 ? 'ALL MILESTONE TESTS PASSED' : 'MILESTONE TESTS FAILED');
process.exit(failed === 0 ? 0 : 1);
