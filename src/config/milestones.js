/**
 * 里程碑（特殊 CG）設定
 * ---------------------------------------------------------------
 * 門檻本身定義在 gameConfig.js 的 MILESTONES（特殊數字 + 每 1000 分），
 * 這裡只負責「畫面上要長怎樣」：標題、副標、配色、要用哪一級角色、CG 檔名。
 *
 * 要換圖：把圖片放到 public/assets/cg/，檔名對應下面每個里程碑的 cg 欄位。
 * 沒有放圖也完全沒問題——會自動用該等級的角色圖做成發光的大頭貼 CG。
 */
import { buildMilestones } from './gameConfig.js';
import { idolByLevel } from './idols.js';

const BASE_URL = import.meta.env?.BASE_URL || '/';
const normalizedBase = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;

/** 自訂 CG 圖片的資料夾 */
export const CG_DIR = `${normalizedBase}assets/cg/`;

/** 特殊數字（4/13 是 JIWOO 生日）的專屬呈現 */
const SPECIALS = {
  413: {
    kicker: 'JIWOO DAY',
    title: 'JIWOO 生日 ♡',
    subtitle: '4/13，今天是她之日，也是你的第一個里程碑。',
    level: 5,
    accent: '#ff7ac6',
    label: '413',
    cg: 'cg-413.png',
  },
  4130: {
    kicker: 'JIWOO DAY ×10',
    title: '413 的十倍',
    subtitle: '生日快樂，乘以十。你已經玩了很久了。',
    level: 8,
    accent: '#fb7185',
    label: '4130',
    cg: 'cg-4130.png',
  },
  41300: {
    kicker: 'JIWOO DAY ×100',
    title: '41300',
    subtitle: '這個數字本身就是一場慶典。',
    level: 10,
    accent: '#ffd166',
    label: '41300',
    cg: 'cg-41300.png',
  },
  413000: {
    kicker: 'JIWOO DAY ×1000',
    title: '難以置信',
    subtitle: '看到這裡，你已經不是普通玩家了。',
    level: 11,
    accent: '#ffe28a',
    label: '413000',
    cg: 'cg-413000.png',
  },
};

/** 整數里程碑的標題（沒列到的用預設句） */
const ROUND_TITLES = {
  1000: '四位數的開始',
  2000: '全場都在看',
  3000: '人氣爆發',
  4000: '應援聲越來越大',
  5000: '五千分',
  10000: '五位數',
  20000: '沒有極限',
  50000: '殿堂級',
  100000: '六位數的傳說',
};

const ROUND_SUBTITLES = {
  1000: '四位數了，舞台的燈光開始為妳轉動。',
  2000: '節奏抓到了，繼續往上疊。',
  3000: '這已經不是運氣，是實力。',
  10000: '五位數。可以截圖了。',
  20000: '這種分數，已經可以拿去炫耀。',
};

const ACCENTS = ['#38bdf8', '#a78bfa', '#e879f9', '#fb7185', '#fb923c', '#ffd166', '#4ade80'];

/** 分數越高，CG 上出來的角色越大咖 */
function levelFor(value) {
  if (value < 2000) return 5;
  if (value < 5000) return 6;
  if (value < 10000) return 7;
  if (value < 20000) return 8;
  if (value < 50000) return 9;
  if (value < 100000) return 10;
  return 11;
}

/**
 * 完整里程碑清單（依分數排序）
 * @type {Array<{score:number,label:string,kicker?:string,title:string,subtitle:string,level:number,accent:string,cg?:string}>}
 */
export const MILESTONES = buildMilestones().map((entry, index, all) => {
  const special = SPECIALS[entry.value];
  if (special) {
    return { score: entry.value, ...special };
  }
  const accent = ACCENTS[Math.floor(entry.value / 1000) % ACCENTS.length];
  return {
    score: entry.value,
    label: entry.value.toLocaleString('en-US'),
    kicker: 'MILESTONE',
    title: ROUND_TITLES[entry.value] ?? `達成 ${entry.value.toLocaleString('en-US')} 分`,
    subtitle:
      ROUND_SUBTITLES[entry.value] ??
      (entry.value === all[all.length - 1].value
        ? '全部里程碑達成。'
        : '繼續往上，下一個里程碑就在不遠處。'),
    level: levelFor(entry.value),
    accent,
    cg: `cg-${entry.value}.png`,
  };
});

const SORTED = MILESTONES; // buildMilestones() 已排序

export function milestoneArtwork(m) {
  return m?.level ? idolByLevel(m.level) : null;
}

export function cgUrlFor(m) {
  return m?.cg ? `${CG_DIR}${m.cg}` : null;
}

/** 回傳 (from, to] 之間的所有里程碑（依分數排序） */
export function milestonesInRange(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return [];
  const out = [];
  for (let i = 0; i < SORTED.length; i += 1) {
    const m = SORTED[i];
    if (m.score > to) break;
    if (m.score > from) out.push(m);
  }
  return out;
}

/** 下一個還沒到的里程碑（超過全部分數時回傳 null） */
export function nextMilestone(score) {
  for (let i = 0; i < SORTED.length; i += 1) {
    if (SORTED[i].score > score) return SORTED[i];
  }
  return null;
}

/** 目前已經達成的最後一個里程碑（沒有則 null） */
export function lastMilestone(score) {
  let found = null;
  for (let i = 0; i < SORTED.length; i += 1) {
    if (SORTED[i].score <= score) found = SORTED[i];
    else break;
  }
  return found;
}

/**
 * 進度條資料：目前分數在「上一個里程碑 → 下一個里程碑」之間的位置。
 * ratio 0~1；全部達成時 ratio = 1。
 */
export function milestoneProgress(score) {
  const prev = lastMilestone(score);
  const next = nextMilestone(score);
  const from = prev ? prev.score : 0;
  if (!next) return { from, to: null, ratio: 1, next: null, prev };
  const span = next.score - from;
  const ratio = span > 0 ? Math.min(1, Math.max(0, (score - from) / span)) : 1;
  return { from, to: next.score, ratio, next, prev };
}
