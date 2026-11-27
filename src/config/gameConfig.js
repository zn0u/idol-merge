/**
 * 遊戲規則與物理參數
 * 世界座標固定為 400 x 720（直向），實際畫面依螢幕等比縮放，
 * 因此物理行為不會因裝置尺寸而改變。
 */

export const WORLD = {
  width: 400,
  height: 720,
};

export const PHYSICS = {
  /** 固定物理步長（毫秒）。一律用固定步長推進，物理結果才不會隨幀率改變。 */
  fixedStep: 1000 / 60,
  /** 每個畫面最多推進幾個物理步（避免手機掉幀時「追趕」造成卡頓） */
  maxStepsPerFrame: 3,

  gravityY: 1.25, // 比預設稍重，接近《合成大西瓜》的下墜手感

  wallThickness: 200, // 牆壁做得非常厚，從根本上避免穿牆
  restitution: 0.12, // 角色之間的彈性（低但可察覺）
  wallRestitution: 0.04, // 牆壁幾乎不反彈，避免貼牆亂跳
  friction: 0.45,
  frictionStatic: 0.6,
  frictionAir: 0.008, // 空氣阻力：讓自由落體自然，且不會無限加速
  density: 0.001,
  slop: 0.05, // 使用引擎預設值，減少堆疊抖動

  positionIterations: 10,
  velocityIterations: 8,
  constraintIterations: 2,

  /** 速度上限（世界單位 / 物理步）：防止碰撞求解異常把角色彈飛 */
  maxSpeed: 26,
  /** 角速度上限（弧度 / 步）：防止角色高速旋轉 */
  maxAngularSpeed: 0.5,
  /** 位置安全校正的容許穿透量：小於此值代表正常接觸，不強制修正 */
  containmentTolerance: 2,
};

export const DROP = {
  y: 76, // 待投放角色的中心高度
  cooldownMs: 300, // 兩次投放之間的最短間隔
  edgePadding: 2, // 距離左右牆面的額外留白
};

export const DANGER = {
  y: 146, // 警戒線高度（超過並持續停留過久 → 遊戲結束）
  graceMs: 1400, // 超過警戒線並持續多久才判定結束
  minAgeMs: 1100, // 剛投放 / 剛合成的角色不計入判定
  maxSpeed: 1.0, // 速度低於此值視為「停住」
  decayRate: 2.2, // 離開警戒區（或開始移動）時計時器回落速度
};

export const MERGE = {
  /**
   * 合成後新角色保留的父物件速度比例。
   * 0 = 完全靜止生成（《合成大西瓜》的做法），新角色不會被父物件動量彈飛。
   */
  velocityRetain: 0,
  /** 合成位置離牆邊 / 地板的最小距離，避免新角色生成時卡進牆裡 */
  edgeInset: 0.5,
  /** 單一物理步最多處理幾組合成（防止大量碰撞時單幀卡死） */
  maxPerStep: 32,
};

export const SCORE = {
  /** 連鎖合成時分數直接累加 */
  combo: true,
};

export const STORAGE_KEY = 'jiwoo-merge:best';
/** 舊名稱的最高分紀錄，讀取時一併參考 */
export const LEGACY_STORAGE_KEYS = ['idol-merge:best'];

/**
 * 里程碑 CG：分數到達這些數字時，畫面會出現慶祝特效。
 *  - special：特殊數字（4/13 是 JIWOO 生日）
 *  - roundStep / roundStart / roundEnd：每 1000 分慶祝一次
 */
export const MILESTONES = {
  special: [
    { value: 413, label: 'JIWOO 生日 ♡' },
    { value: 4130, label: 'JIWOO DAY ×10' },
    { value: 41300, label: 'JIWOO DAY ×100' },
    { value: 413000, label: 'JIWOO DAY ×1000' },
  ],
  roundStep: 1000,
  roundStart: 1000,
  roundEnd: 1000000,
};

/**
 * 建立排序好的里程碑清單（特殊數字優先，其他補上每 1000 的整數）
 * @returns {{value:number, label:string, color:string}[]}
 */
export function buildMilestones() {
  const byValue = new Map();
  for (const s of MILESTONES.special) {
    byValue.set(s.value, { value: s.value, label: s.label, color: '#ff7ac6' });
  }
  for (let v = MILESTONES.roundStart; v <= MILESTONES.roundEnd; v += MILESTONES.roundStep) {
    if (!byValue.has(v)) {
      byValue.set(v, { value: v, label: '達成里程碑！', color: '#ffd166' });
    }
  }
  return [...byValue.values()].sort((a, b) => a.value - b.value);
}
