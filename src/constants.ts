// Mutable game constants - can be updated via admin panel
export const GAME_CONSTANTS = {
  // Arena
  ARENA_SIZE: 100,
  ARENA_WALL_HEIGHT: 5,
  GRID_DIVISIONS: 50,

  // Light Cycle
  CYCLE_SPEED: 20,
  CYCLE_SCALE: 0.3,
  CYCLE_HEIGHT: 1,
  TURN_COOLDOWN: 100, // ms between turns
  HEADLIGHT_INTENSITY: 1.5,
  HEADLIGHT_DISTANCE: 10,
  ENGINE_GLOW_INTENSITY: 1.0,
  TRAIL_LIGHT_INTENSITY: 0.8,

  // Trail
  TRAIL_HEIGHT: 0.8,
  TRAIL_WIDTH: 0.15,
  TRAIL_GLOW_INTENSITY: 0.3,

  // Game
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 8,
  COUNTDOWN_SECONDS: 3,
  SPAWN_MARGIN: 10,

  // Network
  SERVER_TICK_RATE: 20, // Hz
  CLIENT_TICK_RATE: 60, // Hz
  INTERPOLATION_DELAY: 100, // ms

  // Rendering
  BLOOM_STRENGTH: 0.4,
  BLOOM_RADIUS: 0.4,
  BLOOM_THRESHOLD: 0.1,
};

// Config update interface
export interface GameConfigUpdate {
  cycleScale?: number;
  cycleSpeed?: number;
  headlightIntensity?: number;
  headlightDistance?: number;
  engineGlowIntensity?: number;
  trailLightIntensity?: number;
  trailHeight?: number;
  trailWidth?: number;
  trailGlowIntensity?: number;
  bloomStrength?: number;
  bloomRadius?: number;
  bloomThreshold?: number;
}

// Update constants from server config
export function updateGameConstants(config: GameConfigUpdate): void {
  if (config.cycleScale !== undefined) GAME_CONSTANTS.CYCLE_SCALE = config.cycleScale;
  if (config.cycleSpeed !== undefined) GAME_CONSTANTS.CYCLE_SPEED = config.cycleSpeed;
  if (config.headlightIntensity !== undefined) GAME_CONSTANTS.HEADLIGHT_INTENSITY = config.headlightIntensity;
  if (config.headlightDistance !== undefined) GAME_CONSTANTS.HEADLIGHT_DISTANCE = config.headlightDistance;
  if (config.engineGlowIntensity !== undefined) GAME_CONSTANTS.ENGINE_GLOW_INTENSITY = config.engineGlowIntensity;
  if (config.trailLightIntensity !== undefined) GAME_CONSTANTS.TRAIL_LIGHT_INTENSITY = config.trailLightIntensity;
  if (config.trailHeight !== undefined) GAME_CONSTANTS.TRAIL_HEIGHT = config.trailHeight;
  if (config.trailWidth !== undefined) GAME_CONSTANTS.TRAIL_WIDTH = config.trailWidth;
  if (config.trailGlowIntensity !== undefined) GAME_CONSTANTS.TRAIL_GLOW_INTENSITY = config.trailGlowIntensity;
  if (config.bloomStrength !== undefined) GAME_CONSTANTS.BLOOM_STRENGTH = config.bloomStrength;
  if (config.bloomRadius !== undefined) GAME_CONSTANTS.BLOOM_RADIUS = config.bloomRadius;
  if (config.bloomThreshold !== undefined) GAME_CONSTANTS.BLOOM_THRESHOLD = config.bloomThreshold;
}

// Neon color palette
export const PLAYER_COLORS = [
  0x00ffff, // Cyan
  0xff6600, // Orange
  0xff00ff, // Magenta
  0x00ff00, // Green
  0xffff00, // Yellow
  0xff0000, // Red
  0x0066ff, // Blue
  0xffffff, // White
];

export const DIRECTIONS = {
  north: { x: 0, z: 1 },
  east: { x: 1, z: 0 },
  south: { x: 0, z: -1 },
  west: { x: -1, z: 0 },
};

export const TURN_MAP = {
  north: { left: 'west', right: 'east' },
  east: { left: 'north', right: 'south' },
  south: { left: 'east', right: 'west' },
  west: { left: 'south', right: 'north' },
} as const;
