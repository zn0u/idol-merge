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
  fixedStep: 1000 / 60, // 固定物理步長（毫秒）
  maxStepsPerFrame: 5,
  gravityY: 1.15,
  wallThickness: 80,
  restitution: 0.06,
  friction: 0.5,
  frictionStatic: 0.7,
  frictionAir: 0.01,
  density: 0.0011,
};

export const DROP = {
  y: 76, // 待投放角色的中心高度
  cooldownMs: 340, // 兩次投放之間的最短間隔
  edgePadding: 2, // 距離左右牆面的額外留白
};

export const DANGER = {
  y: 138, // 警戒線高度（超過並停留過久 → 遊戲結束）
  graceMs: 1500, // 超過警戒線並持續多久才判定結束
  minAgeMs: 900, // 剛投放的角色不計入判定
  maxSpeed: 1.2, // 速度低於此值視為「停住」
  decayRate: 1.6, // 離開警戒區時計時器回落速度
};

export const MERGE = {
  /** 合成後新角色保留的父物件速度比例，避免新角色被彈飛 */
  velocityRetain: 0.35,
};

export const SCORE = {
  /** 是否在同一次連鎖合成中累加（目前為直接加總） */
  combo: true,
};

export const STORAGE_KEY = 'idol-merge:best';
