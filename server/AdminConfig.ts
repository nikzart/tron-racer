// Server-wide game configuration that can be adjusted by admin
export interface GameConfig {
  // Cycle settings
  cycleScale: number;
  cycleSpeed: number;

  // Trail settings
  trailHeight: number;
  trailWidth: number;
  trailGlowIntensity: number;

  // Visual settings
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;

  // Light settings
  headlightIntensity: number;
  headlightRange: number;
  engineGlowIntensity: number;
  engineGlowRange: number;
  trailLightIntensity: number;
  trailLightRange: number;

  // Arena settings
  arenaSize: number;

  // Collision
  collisionRadius: number;
}

// Default configuration
const DEFAULT_CONFIG: GameConfig = {
  cycleScale: 0.3,
  cycleSpeed: 20,
  trailHeight: 0.8,
  trailWidth: 0.15,
  trailGlowIntensity: 0.3,
  bloomStrength: 0.4,
  bloomRadius: 0.4,
  bloomThreshold: 0.2,
  headlightIntensity: 1.5,
  headlightRange: 10,
  engineGlowIntensity: 1,
  engineGlowRange: 6,
  trailLightIntensity: 0.8,
  trailLightRange: 4,
  arenaSize: 100,
  collisionRadius: 0.4,
};

// Admin password (in production, use environment variable)
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'tron-admin-2024';

class AdminConfigManager {
  private config: GameConfig = { ...DEFAULT_CONFIG };
  private configListeners: Set<(config: GameConfig) => void> = new Set();

  public getConfig(): GameConfig {
    return { ...this.config };
  }

  public updateConfig(updates: Partial<GameConfig>): GameConfig {
    this.config = { ...this.config, ...updates };
    this.notifyListeners();
    return this.config;
  }

  public resetConfig(): GameConfig {
    this.config = { ...DEFAULT_CONFIG };
    this.notifyListeners();
    return this.config;
  }

  public validatePassword(password: string): boolean {
    return password === ADMIN_PASSWORD;
  }

  public onConfigChange(listener: (config: GameConfig) => void): () => void {
    this.configListeners.add(listener);
    return () => this.configListeners.delete(listener);
  }

  private notifyListeners(): void {
    for (const listener of this.configListeners) {
      listener(this.config);
    }
  }

  public getDefaultConfig(): GameConfig {
    return { ...DEFAULT_CONFIG };
  }
}

export const adminConfig = new AdminConfigManager();
