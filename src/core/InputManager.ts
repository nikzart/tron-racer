import { GAME_CONSTANTS } from '../constants';
import type { TurnDirection } from '../types';

type InputEvent = 'turn';
type InputCallback = (direction: TurnDirection) => void;

export class InputManager {
  private listeners: Map<InputEvent, Set<InputCallback>> = new Map();
  private lastTurnTime = 0;

  constructor() {
    this.setupKeyboardListeners();
    this.setupTouchListeners();
  }

  public on(event: InputEvent, callback: InputCallback): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
  }

  public off(event: InputEvent, callback: InputCallback): void {
    this.listeners.get(event)?.delete(callback);
  }

  private emit(event: InputEvent, direction: TurnDirection): void {
    // Enforce turn cooldown
    const now = Date.now();
    if (now - this.lastTurnTime < GAME_CONSTANTS.TURN_COOLDOWN) {
      return;
    }
    this.lastTurnTime = now;

    this.listeners.get(event)?.forEach(callback => callback(direction));
  }

  private setupKeyboardListeners(): void {
    document.addEventListener('keydown', (e) => {
      // Ignore key repeat events (when key is held down)
      if (e.repeat) return;

      // Don't intercept keys when typing in input fields
      const activeElement = document.activeElement;
      if (activeElement?.tagName === 'INPUT' || activeElement?.tagName === 'TEXTAREA') {
        return;
      }

      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          this.emit('turn', 'right');  // Swapped to match visual
          break;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          this.emit('turn', 'left');   // Swapped to match visual
          break;
      }
    });
  }

  private setupTouchListeners(): void {
    let touchStartX = 0;
    const swipeThreshold = 50;

    document.addEventListener('touchstart', (e) => {
      touchStartX = e.touches[0].clientX;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      const touchEndX = e.changedTouches[0].clientX;
      const deltaX = touchEndX - touchStartX;

      if (Math.abs(deltaX) > swipeThreshold) {
        this.emit('turn', deltaX > 0 ? 'left' : 'right');  // Swapped
      }
    }, { passive: true });

    // Also support tap on left/right side of screen
    document.addEventListener('touchstart', (e) => {
      const screenWidth = window.innerWidth;
      const touchX = e.touches[0].clientX;

      if (touchX < screenWidth * 0.3) {
        this.emit('turn', 'right');  // Swapped
      } else if (touchX > screenWidth * 0.7) {
        this.emit('turn', 'left');   // Swapped
      }
    }, { passive: true });
  }
}
