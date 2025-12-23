import { Game } from './Game';
import { preloadLightCycleModel } from './entities/LightCycle';

// Preload assets
preloadLightCycleModel();

// Initialize game when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('game-container');
  if (!container) {
    console.error('Game container not found');
    return;
  }

  const game = new Game(container);
  game.init();

  // Handle window resize
  window.addEventListener('resize', () => {
    game.resize();
  });

  // Prevent context menu on right click
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // Debug info
  console.log('%c TRON Light Cycle ', 'background: #00ffff; color: #000; font-size: 20px; padding: 10px;');
  console.log('Controls: Arrow keys or WASD to turn');
});
