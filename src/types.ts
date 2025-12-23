import * as THREE from 'three';

export type Direction = 'north' | 'east' | 'south' | 'west';
export type GameState = 'lobby' | 'countdown' | 'playing' | 'gameOver';
export type TurnDirection = 'left' | 'right';

export interface Vector3Data {
  x: number;
  y: number;
  z: number;
}

export interface Player {
  id: string;
  name: string;
  position: Vector3Data;
  direction: Direction;
  color: number;
  isAlive: boolean;
  score: number;
  isHost?: boolean;
  trail?: Array<{ start: Vector3Data; end: Vector3Data }>;
}

export interface TrailSegment {
  start: THREE.Vector3;
  end: THREE.Vector3;
  playerId: string;
}

export interface PlayerInput {
  turn: TurnDirection;
  timestamp: number;
  sequence?: number;
}

export interface RoomInfo {
  id: string;
  name: string;
  hostId: string | null;
  playerCount: number;
  maxPlayers: number;
  inProgress: boolean;
}

// Config update interface (matches server GameConfigData)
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
  collisionRadius?: number;
  bloomStrength?: number;
  bloomRadius?: number;
  bloomThreshold?: number;
}

// Network message types
export interface ServerMessages {
  'lobby-state': { rooms: RoomInfo[] };
  'room-joined': { roomId: string; hostId: string | null; players: Player[]; isHost: boolean };
  'player-joined': { player: Player };
  'player-left': { playerId: string };
  'player-ready': { playerId: string };
  'room-deleted': { reason: string };
  'game-start': { players: Player[]; yourId: string };
  'game-state': { players: Player[]; serverTime: number };
  'player-died': { playerId: string; position: Vector3Data };
  'game-over': { winnerId: string; winnerName: string };
  'countdown': { count: number };
  'input-ack': { sequence: number; serverTime: number };
  'config-update': GameConfigUpdate;
  'error': { message: string };
}

export interface ClientMessages {
  'join-lobby': { playerName: string };
  'create-room': { roomName: string; maxPlayers: number };
  'join-room': { roomId: string };
  'leave-room': {};
  'delete-room': {};
  'ready': {};
  'input': PlayerInput;
}
