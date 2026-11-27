/**
 * 人物（偶像）素材與等級設定
 * ---------------------------------------------------------------
 * 要替換素材，只需要：
 *   1. 把圖片放進  public/assets/images/
 *   2. 檔名遵守 idol-01.png ~ idol-11.png（PNG，透明背景；JPG 也照樣能讀）
 *   3. 照片不必是正方形：用 faceX / faceY / faceZoom 對準臉部，
 *      球體就會以臉為中心裁切，不會切到胸口或背景
 *   4. 需要調整大小 / 碰撞半徑 / 分數，改下面這張表就好
 *
 * 遊戲邏輯不會直接寫死任何圖片路徑，全部由這個檔案產生。
 */

const BASE_URL = import.meta.env?.BASE_URL || '/';
const normalizedBase = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;

/** 素材資料夾（相對於網站根目錄） */
export const IMAGE_DIR = `${normalizedBase}assets/images/`;

/**
 * 每個等級的定義：
 *  level         等級（從 1 開始）
 *  name          顯示名稱
 *  file          圖片檔名（PNG，透明背景）
 *  color         主色：圖片載入失敗時的替代外觀，也用於合成特效
 *  accent        副色：替代外觀的漸層色
 *  radius        物理碰撞半徑（世界座標，設計尺寸 400 x 720）
 *  displayScale  顯示大小倍率（1 = 與碰撞半徑相同；可獨立於碰撞半徑調整）
 *  mergePoints   合成出「這個等級」時獲得的分数
 *
 *  faceX / faceY 圖片裁切的「臉部中心」（0~1，0.5 = 正中間）。
 *                照片類素材常把臉放在上半部，若只用置中會切到胸口，
 *                所以圓形球體會以這個點為中心去裁切，確保球上是臉。
 *  faceZoom      裁切放大倍率（>= 1）：臉在照片裡比較小時調大，
 *                讓球體更集中於臉部。
 */
export const IDOLS = [
  { level: 1,  name: '練習生',   file: 'idol-01.png', color: '#5eead4', accent: '#22d3ee', radius: 16,  displayScale: 1, mergePoints: 1,   faceX: 0.50, faceY: 0.34, faceZoom: 1.30 },
  { level: 2,  name: '新星',     file: 'idol-02.png', color: '#38bdf8', accent: '#818cf8', radius: 20,  displayScale: 1, mergePoints: 3,   faceX: 0.50, faceY: 0.44, faceZoom: 1.45 },
  { level: 3,  name: '隊員',     file: 'idol-03.png', color: '#818cf8', accent: '#a78bfa', radius: 25,  displayScale: 1, mergePoints: 6,   faceX: 0.48, faceY: 0.46, faceZoom: 1.35 },
  { level: 4,  name: '主唱',     file: 'idol-04.png', color: '#a78bfa', accent: '#e879f9', radius: 31,  displayScale: 1, mergePoints: 10,  faceX: 0.53, faceY: 0.38, faceZoom: 1.10 },
  { level: 5,  name: '門面',     file: 'idol-05.png', color: '#e879f9', accent: '#f472b6', radius: 38,  displayScale: 1, mergePoints: 15,  faceX: 0.48, faceY: 0.42, faceZoom: 1.40 },
  { level: 6,  name: '中心位',   file: 'idol-06.png', color: '#f472b6', accent: '#fb7185', radius: 46,  displayScale: 1, mergePoints: 21,  faceX: 0.55, faceY: 0.35, faceZoom: 1.05 },
  { level: 7,  name: '人氣偶像', file: 'idol-07.png', color: '#fb7185', accent: '#fb923c', radius: 55, displayScale: 1, mergePoints: 28, faceX: 0.54, faceY: 0.38, faceZoom: 1.30 },
  { level: 8,  name: '大勢',     file: 'idol-08.png', color: '#fb923c', accent: '#fbbf24', radius: 65,  displayScale: 1, mergePoints: 36,  faceX: 0.58, faceY: 0.40, faceZoom: 1.05 },
  { level: 9,  name: '頂流',     file: 'idol-09.png', color: '#fbbf24', accent: '#4ade80', radius: 76,  displayScale: 1, mergePoints: 45,  faceX: 0.50, faceY: 0.50, faceZoom: 1.00 },
  { level: 10, name: '天后',     file: 'idol-10.png', color: '#4ade80', accent: '#38bdf8', radius: 88,  displayScale: 1, mergePoints: 60,  faceX: 0.50, faceY: 0.36, faceZoom: 1.45 },
  { level: 11, name: '傳奇',     file: 'idol-11.png', color: '#ffd166', accent: '#f472b6', radius: 102, displayScale: 1, mergePoints: 100, faceX: 0.50, faceY: 0.40, faceZoom: 1.15 },
];

export const MAX_LEVEL = IDOLS.length;

/** 可投放的等級與出現權重（只會掉落低等級角色，和《合成大西瓜》一樣） */
export const SPAWN_TABLE = [
  { level: 1, weight: 45 },
  { level: 2, weight: 30 },
  { level: 3, weight: 18 },
  { level: 4, weight: 7 },
];

const SPAWN_TOTAL = SPAWN_TABLE.reduce((sum, item) => sum + item.weight, 0);

export function idolByLevel(level) {
  return IDOLS[Math.min(Math.max(level, 1), MAX_LEVEL) - 1];
}

export function imageUrlFor(def) {
  return `${IMAGE_DIR}${def.file}`;
}

export function randomSpawnLevel(rng = Math.random) {
  let roll = rng() * SPAWN_TOTAL;
  for (const item of SPAWN_TABLE) {
    roll -= item.weight;
    if (roll <= 0) return item.level;
  }
  return SPAWN_TABLE[0].level;
}
