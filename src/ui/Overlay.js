/**
 * 開始畫面 / 遊戲結束畫面的 DOM 層
 */
export class Overlay {
  constructor(root, { onStart, onRestart }) {
    this.root = root;
    this.onStart = onStart;
    this.onRestart = onRestart;

    this.root.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const action = button.dataset.action;
      if (action === 'start') this.onStart?.();
      if (action === 'restart') this.onRestart?.();
      if (action === 'reload') window.location.reload();
    });
  }

  hide() {
    this.root.hidden = true;
    this.root.classList.remove('overlay--visible');
    this.root.innerHTML = '';
  }

  #show(html) {
    this.root.innerHTML = html;
    this.root.hidden = false;
    // 下一幀加上 class，讓 CSS 進場動畫有作用
    requestAnimationFrame(() => this.root.classList.add('overlay--visible'));
  }

  showStart() {
    this.#show(`
      <div class="panel panel--start" role="dialog" aria-label="開始遊戲">
        <p class="panel__kicker">STAGE 01</p>
        <h1 class="panel__brand">合成大<em>JIWOO</em></h1>
        <p class="panel__desc">把相同的角色疊在一起，<br />合成更大、更閃耀的 JIWOO。</p>
        <ul class="rules">
          <li><span>1</span>左右移動，放開投放</li>
          <li><span>2</span>相同角色相撞即合成</li>
          <li><span>3</span>別讓角色越過紅色警戒線</li>
        </ul>
        <button class="btn btn--primary" type="button" data-action="start">開始遊戲</button>
      </div>
    `);
  }

  showGameOver({ score, best, isNewBest }) {
    this.#show(`
      <div class="panel panel--over" role="dialog" aria-label="遊戲結束">
        <p class="panel__kicker">GAME OVER</p>
        <h2 class="panel__title">舞台落幕</h2>
        <div class="result">
          <div class="result__item">
            <span>SCORE</span>
            <strong>${Number(score).toLocaleString('en-US')}</strong>
          </div>
          <div class="result__item">
            <span>BEST</span>
            <strong>${Number(best).toLocaleString('en-US')}</strong>
          </div>
        </div>
        ${isNewBest ? '<p class="badge">✦ 新紀錄 ✦</p>' : '<p class="panel__hint">再挑戰一次，合成更高等級的 JIWOO。</p>'}
        <button class="btn btn--primary" type="button" data-action="restart">再玩一次</button>
      </div>
    `);
  }

  showError(message) {
    this.#show(`
      <div class="panel panel--over" role="alert">
        <p class="panel__kicker">ERROR</p>
        <h2 class="panel__title">無法啟動遊戲</h2>
        <p class="panel__desc">${String(message)}</p>
        <button class="btn btn--primary" type="button" data-action="reload">重新載入</button>
      </div>
    `);
  }
}
