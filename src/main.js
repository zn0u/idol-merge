import './styles/main.css';
import { IDOLS } from './config/idols.js';
import { AssetLoader } from './core/AssetLoader.js';
import { ScoreStore } from './core/ScoreStore.js';
import { Effects } from './render/Effects.js';
import { HUD } from './ui/HUD.js';
import { Overlay } from './ui/Overlay.js';
import { MilestoneOverlay } from './ui/MilestoneOverlay.js';
import { Game } from './core/Game.js';

const $ = (id) => document.getElementById(id);

async function bootstrap() {
  // Overlay 先建立，啟動過程若有錯誤才能顯示錯誤畫面
  const overlay = new Overlay($('overlay'), {});

  try {
    const canvas = $('gameCanvas');
    const assets = new AssetLoader(IDOLS);
    await assets.load();

    const scoreStore = new ScoreStore();
    const effects = new Effects();
    const hud = new HUD({
      scoreEl: $('scoreValue'),
      bestEl: $('bestValue'),
      nextAvatar: $('nextAvatar'),
      nextImg: $('nextImg'),
      milestoneBar: $('milestoneBar'),
      milestoneEl: $('milestoneTrack'),
      milestoneNext: $('milestoneNext'),
      comboBadge: $('comboBadge'),
      comboValue: $('comboValue'),
    });

    let game;
    const milestone = new MilestoneOverlay($('milestone'), {
      onDismiss: () => game?.resumeFromMilestone(),
    });

    game = new Game({ canvas, assets, effects, hud, overlay, milestone, scoreStore });

    overlay.onStart = () => game.start();
    overlay.onRestart = () => game.start();
    $('restartBtn').addEventListener('click', () => game.start());

    // 開發用：方便在 console 檢查狀態
    window.__jiwoo = { game, assets, milestone };
  } catch (err) {
    console.error('[JIWOO] 啟動失敗', err);
    overlay.showError(err?.message ?? String(err));
  }
}

bootstrap();
