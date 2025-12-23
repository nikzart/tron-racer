import { Server } from 'socket.io';
import { database } from '../db/database';

const CONFIG_KEY = 'game_config';

export interface GameConfigData {
  // Light Cycle
  cycleScale: number;
  cycleSpeed: number;
  headlightIntensity: number;
  headlightDistance: number;
  engineGlowIntensity: number;
  trailLightIntensity: number;

  // Trail
  trailHeight: number;
  trailWidth: number;
  trailGlowIntensity: number;

  // Collision
  collisionRadius: number;

  // Rendering
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
}

const DEFAULT_CONFIG: GameConfigData = {
  // Light Cycle
  cycleScale: 0.3,
  cycleSpeed: 20,
  headlightIntensity: 1.5,
  headlightDistance: 10,
  engineGlowIntensity: 1.0,
  trailLightIntensity: 0.8,

  // Trail
  trailHeight: 0.8,
  trailWidth: 0.15,
  trailGlowIntensity: 0.3,

  // Collision
  collisionRadius: 0.5,

  // Rendering
  bloomStrength: 0.4,
  bloomRadius: 0.4,
  bloomThreshold: 0.1,
};

export class GameConfig {
  private static instance: GameConfig;
  private config: GameConfigData;
  private io: Server | null = null;

  private constructor() {
    // Load config from SQLite, falling back to defaults
    const savedConfig = database.getSetting<Partial<GameConfigData>>(CONFIG_KEY, {});
    this.config = { ...DEFAULT_CONFIG, ...savedConfig };
    console.log('GameConfig loaded from database:', this.config);
  }

  public static getInstance(): GameConfig {
    if (!GameConfig.instance) {
      GameConfig.instance = new GameConfig();
    }
    return GameConfig.instance;
  }

  public setIO(io: Server): void {
    this.io = io;
  }

  public getConfig(): GameConfigData {
    return { ...this.config };
  }

  public getDefaults(): GameConfigData {
    return { ...DEFAULT_CONFIG };
  }

  public updateConfig(updates: Partial<GameConfigData>): GameConfigData {
    // Validate and clamp values
    const validated: Partial<GameConfigData> = {};

    if (updates.cycleScale !== undefined) {
      validated.cycleScale = Math.max(0.1, Math.min(1.0, updates.cycleScale));
    }
    if (updates.cycleSpeed !== undefined) {
      validated.cycleSpeed = Math.max(5, Math.min(50, updates.cycleSpeed));
    }
    if (updates.headlightIntensity !== undefined) {
      validated.headlightIntensity = Math.max(0, Math.min(5, updates.headlightIntensity));
    }
    if (updates.headlightDistance !== undefined) {
      validated.headlightDistance = Math.max(1, Math.min(30, updates.headlightDistance));
    }
    if (updates.engineGlowIntensity !== undefined) {
      validated.engineGlowIntensity = Math.max(0, Math.min(3, updates.engineGlowIntensity));
    }
    if (updates.trailLightIntensity !== undefined) {
      validated.trailLightIntensity = Math.max(0, Math.min(3, updates.trailLightIntensity));
    }
    if (updates.trailHeight !== undefined) {
      validated.trailHeight = Math.max(0.2, Math.min(5, updates.trailHeight));
    }
    if (updates.trailWidth !== undefined) {
      validated.trailWidth = Math.max(0.05, Math.min(1, updates.trailWidth));
    }
    if (updates.trailGlowIntensity !== undefined) {
      validated.trailGlowIntensity = Math.max(0.1, Math.min(3, updates.trailGlowIntensity));
    }
    if (updates.collisionRadius !== undefined) {
      validated.collisionRadius = Math.max(0.1, Math.min(2, updates.collisionRadius));
    }
    if (updates.bloomStrength !== undefined) {
      validated.bloomStrength = Math.max(0, Math.min(3, updates.bloomStrength));
    }
    if (updates.bloomRadius !== undefined) {
      validated.bloomRadius = Math.max(0, Math.min(2, updates.bloomRadius));
    }
    if (updates.bloomThreshold !== undefined) {
      validated.bloomThreshold = Math.max(0, Math.min(1, updates.bloomThreshold));
    }

    this.config = { ...this.config, ...validated };
    this.saveToDatabase();
    this.broadcastConfig();
    return this.config;
  }

  public resetToDefaults(): GameConfigData {
    this.config = { ...DEFAULT_CONFIG };
    this.saveToDatabase();
    this.broadcastConfig();
    return this.config;
  }

  private saveToDatabase(): void {
    database.setSetting(CONFIG_KEY, this.config);
    console.log('GameConfig saved to database');
  }

  private broadcastConfig(): void {
    if (this.io) {
      console.log('Broadcasting config update to all clients:', this.config);
      this.io.emit('config-update', this.config);
    } else {
      console.warn('Cannot broadcast config: Socket.io not initialized');
    }
  }
}
