import { Server } from 'socket.io';
import { GameConfig } from './config/GameConfig';

type Direction = 'north' | 'east' | 'south' | 'west';

interface Vector3 {
  x: number;
  y: number;
  z: number;
}

interface TrailSegment {
  start: Vector3;
  end: Vector3;
  playerId: string;
}

interface PlayerState {
  id: string;
  name: string;
  position: Vector3;
  direction: Direction;
  color: number;
  isAlive: boolean;
  score: number;
  ready: boolean;
  trail: TrailSegment[];
  lastTurnPosition: Vector3;
  isHost: boolean;
}

const GAME_CONSTANTS = {
  ARENA_SIZE: 100,
  CYCLE_SPEED: 20,
  SPAWN_MARGIN: 10,
  TICK_RATE: 20, // 20 Hz
  MIN_PLAYERS: 2,
  COUNTDOWN_SECONDS: 3,
};

const PLAYER_COLORS = [
  0x00ffff, 0xff6600, 0xff00ff, 0x00ff00,
  0xffff00, 0xff0000, 0x0066ff, 0xffffff,
];

const DIRECTIONS: Record<Direction, { x: number; z: number }> = {
  north: { x: 0, z: 1 },
  east: { x: 1, z: 0 },
  south: { x: 0, z: -1 },
  west: { x: -1, z: 0 },
};

const TURN_MAP: Record<Direction, { left: Direction; right: Direction }> = {
  north: { left: 'west', right: 'east' },
  east: { left: 'north', right: 'south' },
  south: { left: 'east', right: 'west' },
  west: { left: 'south', right: 'north' },
};

export class GameRoom {
  public id: string;
  public name: string;
  public maxPlayers: number;

  private io: Server;
  private players: Map<string, PlayerState> = new Map();
  private hostId: string | null = null;
  private gameInProgress = false;
  private tickInterval: NodeJS.Timeout | null = null;
  private countdownTimer: NodeJS.Timeout | null = null;

  constructor(io: Server, id: string, name: string, maxPlayers: number) {
    this.io = io;
    this.id = id;
    this.name = name;
    this.maxPlayers = maxPlayers;
  }

  public addPlayer(playerId: string, playerName: string, isHost: boolean = false): void {
    const playerIndex = this.players.size;
    const spawnPos = this.getSpawnPosition(playerIndex);
    const spawnDir = this.getSpawnDirection(playerIndex);

    // First player or explicit host becomes the host
    if (isHost || this.players.size === 0) {
      this.hostId = playerId;
    }

    this.players.set(playerId, {
      id: playerId,
      name: playerName,
      position: spawnPos,
      direction: spawnDir,
      color: PLAYER_COLORS[playerIndex % PLAYER_COLORS.length],
      isAlive: true,
      score: 0,
      ready: false,
      trail: [],
      lastTurnPosition: { ...spawnPos },
      isHost: playerId === this.hostId,
    });
  }

  public removePlayer(playerId: string): boolean {
    const wasHost = this.isHost(playerId);
    this.players.delete(playerId);

    // End game if only one player left during game
    if (this.gameInProgress && this.getAlivePlayers().length <= 1) {
      this.endGame();
    }

    // Return true if host left (room should be deleted)
    return wasHost;
  }

  // Host management methods
  public getHostId(): string | null {
    return this.hostId;
  }

  public isHost(playerId: string): boolean {
    return this.hostId === playerId;
  }

  public setHost(playerId: string): void {
    this.hostId = playerId;
    // Update player's isHost flag
    for (const player of this.players.values()) {
      player.isHost = player.id === playerId;
    }
  }

  public getPlayer(playerId: string): PlayerState | undefined {
    return this.players.get(playerId);
  }

  public getPlayers(): PlayerState[] {
    return Array.from(this.players.values()).map(p => ({
      ...p,
      isHost: p.id === this.hostId,
    }));
  }

  public getPlayerCount(): number {
    return this.players.size;
  }

  public isEmpty(): boolean {
    return this.players.size === 0;
  }

  public isFull(): boolean {
    return this.players.size >= this.maxPlayers;
  }

  public isInProgress(): boolean {
    return this.gameInProgress;
  }

  public setPlayerReady(playerId: string): void {
    const player = this.players.get(playerId);
    if (player) {
      player.ready = true;
    }
  }

  public canStart(): boolean {
    if (this.gameInProgress) return false;
    if (this.players.size < GAME_CONSTANTS.MIN_PLAYERS) return false;
    return Array.from(this.players.values()).every(p => p.ready);
  }

  public startCountdown(): void {
    let count = GAME_CONSTANTS.COUNTDOWN_SECONDS;

    const tick = () => {
      this.io.to(this.id).emit('countdown', { count });
      count--;

      if (count >= 0) {
        this.countdownTimer = setTimeout(tick, 1000);
      } else {
        this.startGame();
      }
    };

    tick();
  }

  private startGame(): void {
    this.gameInProgress = true;

    // Reset all players
    let index = 0;
    for (const player of this.players.values()) {
      const spawnPos = this.getSpawnPosition(index);
      const spawnDir = this.getSpawnDirection(index);
      player.position = spawnPos;
      player.direction = spawnDir;
      player.isAlive = true;
      player.lastTurnPosition = { ...spawnPos };

      // Create initial trail segment from spawn
      player.trail = [{
        start: { ...spawnPos },
        end: { ...spawnPos },
        playerId: player.id,
      }];

      index++;
    }

    // Notify clients
    const players = this.getPlayers();
    for (const player of this.players.values()) {
      this.io.to(player.id).emit('game-start', {
        players,
        yourId: player.id,
      });
    }

    // Start game loop
    const tickDuration = 1000 / GAME_CONSTANTS.TICK_RATE;
    this.tickInterval = setInterval(() => this.tick(tickDuration / 1000), tickDuration);
  }

  private tick(deltaTime: number): void {
    if (!this.gameInProgress) return;

    // Get dynamic config values
    const config = GameConfig.getInstance().getConfig();

    // Update all alive players
    for (const player of this.players.values()) {
      if (!player.isAlive) continue;

      // Move player using dynamic speed from config
      const dir = DIRECTIONS[player.direction];
      player.position.x += dir.x * config.cycleSpeed * deltaTime;
      player.position.z += dir.z * config.cycleSpeed * deltaTime;

      // Update current trail segment
      if (player.trail.length > 0) {
        player.trail[player.trail.length - 1].end = { ...player.position };
      }
    }

    // Check collisions
    for (const player of this.players.values()) {
      if (!player.isAlive) continue;

      const collision = this.checkCollision(player, config.collisionRadius);
      if (collision) {
        this.handlePlayerDeath(player);
      }
    }

    // Broadcast state
    this.broadcastState();

    // Check win condition
    const alivePlayers = this.getAlivePlayers();
    if (alivePlayers.length <= 1) {
      this.endGame();
    }
  }

  private checkCollision(player: PlayerState, collisionRadius: number): boolean {
    const pos = player.position;
    const halfSize = GAME_CONSTANTS.ARENA_SIZE / 2;

    // Check arena boundaries
    if (pos.x < -halfSize || pos.x > halfSize ||
        pos.z < -halfSize || pos.z > halfSize) {
      return true;
    }

    // Check trail collisions
    for (const otherPlayer of this.players.values()) {
      const isOwnTrail = otherPlayer.id === player.id;
      const trailLength = otherPlayer.trail.length;

      for (let i = 0; i < trailLength; i++) {
        const segment = otherPlayer.trail[i];

        // Self-collision prevention
        if (isOwnTrail) {
          // Always skip the current segment (the one being actively drawn)
          if (i === trailLength - 1) {
            continue;
          }

          // For all other own segments, check distance from segment END to current position
          // Only collide if we're far enough from where that segment ended
          const segmentEndDist = this.distance(pos, segment.end);
          if (segmentEndDist < 2) {
            continue; // Too close to where this segment ends, skip it
          }
        }

        if (this.lineIntersectsPoint(segment, pos, collisionRadius)) {
          return true;
        }
      }
    }

    return false;
  }

  private pointToSegmentDistance(segment: TrailSegment, point: Vector3): number {
    const { start, end } = segment;

    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const lengthSq = dx * dx + dz * dz;

    // Segment is a point
    if (lengthSq === 0) {
      return this.distance(start, point);
    }

    // Project point onto line, clamped to segment [0, 1]
    const t = Math.max(0, Math.min(1,
      ((point.x - start.x) * dx + (point.z - start.z) * dz) / lengthSq
    ));

    // Closest point on segment
    const closestX = start.x + t * dx;
    const closestZ = start.z + t * dz;

    // Return distance
    const distX = point.x - closestX;
    const distZ = point.z - closestZ;
    return Math.sqrt(distX * distX + distZ * distZ);
  }

  private lineIntersectsPoint(segment: TrailSegment, point: Vector3, radius: number): boolean {
    return this.pointToSegmentDistance(segment, point) < radius;
  }

  private distance(a: Vector3, b: Vector3): number {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dz * dz);
  }

  private handlePlayerDeath(player: PlayerState): void {
    player.isAlive = false;

    this.io.to(this.id).emit('player-died', {
      playerId: player.id,
      position: player.position,
    });
  }

  public handleInput(playerId: string, data: { turn: 'left' | 'right'; sequence?: number }): void {
    const player = this.players.get(playerId);
    if (!player || !player.isAlive || !this.gameInProgress) return;

    // Apply turn
    const newDirection = TURN_MAP[player.direction][data.turn];
    player.direction = newDirection;

    // Create new trail segment
    const currentSegment = player.trail[player.trail.length - 1];
    if (currentSegment) {
      currentSegment.end = { ...player.position };
    }

    player.trail.push({
      start: { ...player.position },
      end: { ...player.position },
      playerId: player.id,
    });

    player.lastTurnPosition = { ...player.position };

    // Acknowledge input
    if (data.sequence !== undefined) {
      this.io.to(playerId).emit('input-ack', {
        sequence: data.sequence,
        serverTime: Date.now(),
      });
    }
  }

  private broadcastState(): void {
    const players = this.getPlayers().map(p => ({
      id: p.id,
      name: p.name,
      position: p.position,
      direction: p.direction,
      color: p.color,
      isAlive: p.isAlive,
      score: p.score,
      isHost: p.id === this.hostId,
      trail: p.trail,  // Include trail segments for exact sync
    }));

    this.io.to(this.id).emit('game-state', {
      players,
      serverTime: Date.now(),
    });
  }

  private endGame(): void {
    this.gameInProgress = false;

    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }

    const alivePlayers = this.getAlivePlayers();
    const winner = alivePlayers[0];

    this.io.to(this.id).emit('game-over', {
      winnerId: winner?.id || '',
      winnerName: winner?.name || 'No one',
    });

    // Reset ready status
    for (const player of this.players.values()) {
      player.ready = false;
    }
  }

  private getAlivePlayers(): PlayerState[] {
    return Array.from(this.players.values()).filter(p => p.isAlive);
  }

  private getSpawnPosition(index: number): Vector3 {
    const positions = [
      { x: -30, y: 0, z: -30 },
      { x: 30, y: 0, z: 30 },
      { x: -30, y: 0, z: 30 },
      { x: 30, y: 0, z: -30 },
      { x: 0, y: 0, z: -35 },
      { x: 0, y: 0, z: 35 },
      { x: -35, y: 0, z: 0 },
      { x: 35, y: 0, z: 0 },
    ];
    return { ...positions[index % positions.length] };
  }

  private getSpawnDirection(index: number): Direction {
    const directions: Direction[] = [
      'north', 'south', 'east', 'west',
      'north', 'south', 'east', 'west',
    ];
    return directions[index % directions.length];
  }

  public stop(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    if (this.countdownTimer) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
  }
}
