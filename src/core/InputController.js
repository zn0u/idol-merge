import { WORLD } from '../config/gameConfig.js';
import { clamp } from '../utils/math.js';

/**
 * 觸控 / 滑鼠輸入
 *  - 移動：即時更新待投放角色的水平位置（滑鼠不必按住）
 *  - 放開：投放
 * 使用 pointer capture，手指滑出畫布外也能正確結束。
 */
export class InputController {
  constructor(element, { onMove, onDrop, canDrop }) {
    this.el = element;
    this.onMove = onMove;
    this.onDrop = onDrop;
    this.canDrop = canDrop;
    this.activePointerId = null;
    this.enabled = true;

    this.handleDown = this.handleDown.bind(this);
    this.handleMove = this.handleMove.bind(this);
    this.handleUp = this.handleUp.bind(this);
    this.handleCancel = this.handleCancel.bind(this);
    this.handleContextMenu = (e) => e.preventDefault();

    element.addEventListener('pointerdown', this.handleDown, { passive: false });
    element.addEventListener('pointermove', this.handleMove, { passive: false });
    element.addEventListener('pointerup', this.handleUp, { passive: false });
    element.addEventListener('pointercancel', this.handleCancel, { passive: false });
    element.addEventListener('contextmenu', this.handleContextMenu);
  }

  toWorldX(clientX) {
    const rect = this.el.getBoundingClientRect();
    if (rect.width === 0) return WORLD.width / 2;
    return clamp(((clientX - rect.left) / rect.width) * WORLD.width, 0, WORLD.width);
  }

  handleDown(event) {
    if (!this.enabled || !event.isPrimary) return;
    event.preventDefault();
    this.activePointerId = event.pointerId;
    try {
      this.el.setPointerCapture(event.pointerId);
    } catch {
      /* 某些瀏覽器不支援，忽略 */
    }
    this.onMove?.(this.toWorldX(event.clientX));
  }

  handleMove(event) {
    if (!this.enabled) return;
    // 滑鼠：不需要按住也能瞄準；觸控：只有按下時才移動
    if (event.pointerType !== 'mouse' && this.activePointerId !== event.pointerId) return;
    event.preventDefault();
    this.onMove?.(this.toWorldX(event.clientX));
  }

  handleUp(event) {
    if (!this.enabled || this.activePointerId !== event.pointerId) return;
    event.preventDefault();
    this.activePointerId = null;
    try {
      this.el.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    this.onMove?.(this.toWorldX(event.clientX));
    if (this.canDrop?.()) {
      this.onDrop?.();
    }
  }

  handleCancel(event) {
    if (this.activePointerId !== event.pointerId) return;
    this.activePointerId = null;
  }

  setEnabled(value) {
    this.enabled = value;
  }
}
