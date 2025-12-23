import * as THREE from 'three';
import { SceneManager } from './rendering/SceneManager';
import { PostProcessing } from './rendering/PostProcessing';
import { CameraController } from './rendering/CameraController';
import { GameLoop } from './core/GameLoop';
import { InputManager } from './core/InputManager';
import { Arena } from './entities/Arena';
import { LightCycle } from './entities/LightCycle';
import { Trail } from './entities/Trail';
import { Explosion } from './entities/Explosion';
import { NetworkManager } from './network/NetworkManager';
import { UIManager } from './ui/UIManager';
import { GAME_CONSTANTS, PLAYER_COLORS, updateGameConstants, GameConfigUpdate } from './constants';
import type { GameState, Player, PlayerInput } from './types';

export class Game {
  private container: HTMLElement;
  private sceneManager: SceneManager;
  private postProcessing: PostProcessing;
  private cameraController: CameraController;
  private gameLoop: GameLoop;
  private inputManager: InputManager;
  private networkManager: NetworkManager;
  private uiManager: UIManager;
  private arena: Arena;

  private players: Map<string, {
    cycle: LightCycle;
    trail: Trail;
  }> = new Map();

  private explosions: Explosion[] = [];
  private localPlayerId: string | null = null;
  private gameState: GameState = 'lobby';

  constructor(container: HTMLElement) {
    this.container = container;

    // Initialize core systems
    this.sceneManager = new SceneManager(container);
    this.postProcessing = new PostProcessing(
      this.sceneManager.renderer,
      this.sceneManager.scene,
      this.sceneManager.camera
    );
    this.cameraController = new CameraController(this.sceneManager.camera);
    this.gameLoop = new GameLoop(this.update.bind(this), this.render.bind(this));
    this.inputManager = new InputManager();
    this.networkManager = new NetworkManager();
    this.uiManager = new UIManager(this.networkManager);
    this.arena = new Arena(this.sceneManager.scene);
  }

  public init(): void {
    // Setup network event handlers
    this.setupNetworkHandlers();

    // Connect to server
    this.networkManager.connect();

    // Start game loop
    this.gameLoop.start();

    // Setup input handlers
    this.inputManager.on('turn', (direction: 'left' | 'right') => {
      if (this.gameState === 'playing' && this.localPlayerId) {
        const input: PlayerInput = {
          turn: direction,
          timestamp: Date.now(),
        };
        this.networkManager.sendInput(input);

        // Apply locally for immediate feedback (client-side prediction)
        const playerData = this.players.get(this.localPlayerId);
        if (playerData) {
          playerData.cycle.turn(direction);
          playerData.trail.addTurnPoint(playerData.cycle.getPosition());
          // Update camera direction
          this.cameraController.setDirection(playerData.cycle.getDirection());
        }
      }
    });
  }

  private setupNetworkHandlers(): void {
    this.networkManager.on('connected', () => {
      console.log('Connected to server');
      this.uiManager.showLobby();
    });

    this.networkManager.on('game-start', (data: { players: Player[]; yourId: string }) => {
      this.localPlayerId = data.yourId;
      this.startGame(data.players);
    });

    this.networkManager.on('game-state', (state: { players: Player[] }) => {
      this.syncGameState(state.players);
    });

    this.networkManager.on('player-died', (data: { playerId: string; position: THREE.Vector3 }) => {
      this.handlePlayerDeath(data.playerId, new THREE.Vector3(data.position.x, data.position.y, data.position.z));
    });

    this.networkManager.on('game-over', (data: { winnerId: string; winnerName: string }) => {
      this.handleGameOver(data.winnerId, data.winnerName);
    });

    this.networkManager.on('config-update', (config: GameConfigUpdate) => {
      this.handleConfigUpdate(config);
    });
  }

  private handleConfigUpdate(config: GameConfigUpdate): void {
    // Update global constants
    updateGameConstants(config);

    // Update post-processing
    this.postProcessing.updateBloom(
      GAME_CONSTANTS.BLOOM_STRENGTH,
      GAME_CONSTANTS.BLOOM_RADIUS,
      GAME_CONSTANTS.BLOOM_THRESHOLD
    );

    // Update all existing players
    this.players.forEach(({ cycle, trail }) => {
      cycle.updateConfig();
      trail.updateConfig();
    });

    console.log('Game config updated:', config);
  }

  private startGame(players: Player[]): void {
    this.gameState = 'playing';
    this.clearPlayers();

    // Create players
    players.forEach((player, index) => {
      const color = PLAYER_COLORS[index % PLAYER_COLORS.length];
      const cycle = new LightCycle(
        this.sceneManager.scene,
        new THREE.Vector3(player.position.x, player.position.y, player.position.z),
        player.direction,
        color
      );
      const trail = new Trail(this.sceneManager.scene, color);
      trail.start(cycle.getPosition());

      this.players.set(player.id, { cycle, trail });

      // Set camera to follow local player
      if (player.id === this.localPlayerId) {
        this.cameraController.setTarget(cycle.getMesh());
        this.cameraController.setDirection(player.direction);
      }
    });

    this.uiManager.showHUD(players);
    this.uiManager.updateAlivePlayers(players.filter(p => p.isAlive).length);
  }

  private syncGameState(players: Player[]): void {
    players.forEach(player => {
      const playerData = this.players.get(player.id);
      if (playerData) {
        // Only sync position/direction/trail for OTHER players
        // Local player uses client-side prediction to avoid jitter and flickering
        if (player.id !== this.localPlayerId) {
          playerData.cycle.setPosition(
            new THREE.Vector3(player.position.x, player.position.y, player.position.z)
          );
          playerData.cycle.setDirection(player.direction);

          // Sync trail only for other players (local player uses local trail)
          if (player.trail && player.trail.length > 0) {
            playerData.trail.setSegments(player.trail);
          }
        }
      }
    });

    // Update UI
    this.uiManager.updateAlivePlayers(players.filter(p => p.isAlive).length);
    this.uiManager.updatePlayerList(players);
  }

  private handlePlayerDeath(playerId: string, position: THREE.Vector3): void {
    const playerData = this.players.get(playerId);
    if (playerData) {
      // Create explosion
      const color = playerData.cycle.getColor();
      const explosion = new Explosion(this.sceneManager.scene, position, color);
      this.explosions.push(explosion);

      // Hide cycle
      playerData.cycle.setAlive(false);
    }

    // Update UI
    const alivePlayers = Array.from(this.players.values()).filter(p =>
      p.cycle.isAliveState()
    ).length;
    this.uiManager.updateAlivePlayers(alivePlayers);
  }

  private handleGameOver(winnerId: string, winnerName: string): void {
    this.gameState = 'gameOver';
    this.uiManager.showGameOver(winnerName);
  }

  private clearPlayers(): void {
    this.players.forEach(({ cycle, trail }) => {
      cycle.dispose();
      trail.dispose();
    });
    this.players.clear();
    this.explosions.forEach(e => e.dispose());
    this.explosions = [];
  }

  private update(deltaTime: number): void {
    if (this.gameState !== 'playing') return;

    // Update all cycles and trails
    this.players.forEach(({ cycle, trail }) => {
      if (cycle.isAliveState()) {
        cycle.update(deltaTime);
        trail.updateHead(cycle.getPosition());
      }
    });

    // Update explosions
    this.explosions = this.explosions.filter(explosion => {
      const alive = explosion.update(deltaTime);
      if (!alive) {
        explosion.dispose();
      }
      return alive;
    });

    // Update camera
    this.cameraController.update(deltaTime);
  }

  private render(alpha: number): void {
    // Update trail animations
    this.players.forEach(({ trail }) => {
      trail.updateAnimation(performance.now() / 1000);
    });

    // Update arena animation
    this.arena.update(performance.now() / 1000);

    // Render with post-processing
    this.postProcessing.render();
  }

  public resize(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    this.sceneManager.resize(width, height);
    this.postProcessing.resize(width, height);
  }
}
