export interface VisualConfig {
  // Bike
  bikeScale: number;

  // Trail
  trailHeight: number;
  trailWidth: number;

  // Effects
  bloomStrength: number;
  bloomRadius: number;

  // Gameplay
  cycleSpeed: number;
  arenaSize: number;

  // Camera
  cameraDistance: number;
  cameraHeight: number;

  // Style
  playerColor: number;
}

export const DEFAULT_CONFIG: VisualConfig = {
  bikeScale: 0.3,
  trailHeight: 0.8,
  trailWidth: 0.15,
  bloomStrength: 0.4,
  bloomRadius: 0.4,
  cycleSpeed: 20,
  arenaSize: 100,
  cameraDistance: 10,
  cameraHeight: 5,
  playerColor: 0x00ffff,
};

const STORAGE_KEY = 'tron-visual-config';

export function loadConfig(): VisualConfig {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return { ...DEFAULT_CONFIG, ...parsed };
    }
  } catch (e) {
    console.warn('Failed to load config from localStorage:', e);
  }
  return { ...DEFAULT_CONFIG };
}

export function saveConfig(config: VisualConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.warn('Failed to save config to localStorage:', e);
  }
}

export function resetConfig(): VisualConfig {
  localStorage.removeItem(STORAGE_KEY);
  return { ...DEFAULT_CONFIG };
}

// Global mutable config that can be imported anywhere
export const visualConfig: VisualConfig = loadConfig();

export function updateVisualConfig(updates: Partial<VisualConfig>): void {
  Object.assign(visualConfig, updates);
}
