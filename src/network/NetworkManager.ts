import { io, Socket } from 'socket.io-client';
import type { ClientMessages, ServerMessages, PlayerInput, RoomInfo, Player } from '../types';

type EventCallback = (...args: any[]) => void;

export class NetworkManager {
  private socket: Socket | null = null;
  private listeners: Map<string, Set<EventCallback>> = new Map();
  private connected = false;
  private playerId: string | null = null;
  private playerName: string = '';
  private inputSequence = 0;
  private isHost: boolean = false;

  public connect(): void {
    // Connect to server (use tunnel URL for remote access, localhost for local dev)
    const serverUrl = 'https://4389bbdk-3000.inc1.devtunnels.ms';

    this.socket = io(serverUrl, {
      transports: ['websocket'],
      autoConnect: true,
    });

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      this.connected = true;
      this.playerId = this.socket!.id!;
      console.log('Connected to server with ID:', this.playerId);
      this.emit('connected', {});
    });

    this.socket.on('disconnect', () => {
      this.connected = false;
      this.isHost = false;
      console.log('Disconnected from server');
      this.emit('disconnected', {});
    });

    // Game events
    this.socket.on('lobby-state', (data: ServerMessages['lobby-state']) => {
      this.emit('lobby-state', data);
    });

    this.socket.on('room-joined', (data: ServerMessages['room-joined']) => {
      this.isHost = data.isHost;
      this.emit('room-joined', data);
    });

    this.socket.on('player-joined', (data: ServerMessages['player-joined']) => {
      this.emit('player-joined', data);
    });

    this.socket.on('player-left', (data: ServerMessages['player-left']) => {
      this.emit('player-left', data);
    });

    this.socket.on('player-ready', (data: ServerMessages['player-ready']) => {
      this.emit('player-ready', data);
    });

    this.socket.on('room-deleted', (data: ServerMessages['room-deleted']) => {
      this.isHost = false;
      this.emit('room-deleted', data);
    });

    this.socket.on('countdown', (data: ServerMessages['countdown']) => {
      this.emit('countdown', data);
    });

    this.socket.on('game-start', (data: ServerMessages['game-start']) => {
      this.emit('game-start', data);
    });

    this.socket.on('game-state', (data: ServerMessages['game-state']) => {
      this.emit('game-state', data);
    });

    this.socket.on('player-died', (data: ServerMessages['player-died']) => {
      this.emit('player-died', data);
    });

    this.socket.on('game-over', (data: ServerMessages['game-over']) => {
      this.emit('game-over', data);
    });

    this.socket.on('input-ack', (data: ServerMessages['input-ack']) => {
      this.emit('input-ack', data);
    });

    this.socket.on('error', (data: ServerMessages['error']) => {
      console.error('Server error:', data.message);
      this.emit('error', data);
    });

    this.socket.on('config-update', (data: any) => {
      console.log('Received config update from server:', data);
      this.emit('config-update', data);
    });
  }

  // Event emitter pattern
  public on(event: string, callback: EventCallback): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
  }

  public off(event: string, callback: EventCallback): void {
    this.listeners.get(event)?.delete(callback);
  }

  private emit(event: string, data: any): void {
    this.listeners.get(event)?.forEach(callback => callback(data));
  }

  // Client actions
  public joinLobby(playerName: string): void {
    this.playerName = playerName;
    this.socket?.emit('join-lobby', { playerName } as ClientMessages['join-lobby']);
  }

  public createRoom(roomName: string, maxPlayers: number = 8): void {
    this.socket?.emit('create-room', { roomName, maxPlayers } as ClientMessages['create-room']);
  }

  public joinRoom(roomId: string): void {
    this.socket?.emit('join-room', { roomId } as ClientMessages['join-room']);
  }

  public leaveRoom(): void {
    this.isHost = false;
    this.socket?.emit('leave-room', {});
  }

  public deleteRoom(): void {
    this.isHost = false;
    this.socket?.emit('delete-room', {});
  }

  public ready(): void {
    this.socket?.emit('ready', {});
  }

  public sendInput(input: PlayerInput): void {
    const sequencedInput: PlayerInput = {
      ...input,
      sequence: this.inputSequence++,
    };
    this.socket?.emit('input', sequencedInput);
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public getPlayerName(): string {
    return this.playerName;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public getIsHost(): boolean {
    return this.isHost;
  }

  public disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.connected = false;
    this.isHost = false;
  }
}
