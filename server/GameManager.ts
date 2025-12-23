import { Server, Socket } from 'socket.io';
import { GameRoom } from './GameRoom';

interface PlayerInfo {
  id: string;
  name: string;
  roomId: string | null;
}

interface RoomInfo {
  id: string;
  name: string;
  hostId: string | null;
  playerCount: number;
  maxPlayers: number;
  inProgress: boolean;
}

export class GameManager {
  private io: Server;
  private players: Map<string, PlayerInfo> = new Map();
  private rooms: Map<string, GameRoom> = new Map();

  constructor(io: Server) {
    this.io = io;
  }

  // Generate unique room ID
  private generateRoomId(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let id = '';
    for (let i = 0; i < 6; i++) {
      id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    // Ensure unique
    if (this.rooms.has(id)) {
      return this.generateRoomId();
    }
    return id;
  }

  public handleJoinLobby(socket: Socket, playerName: string): void {
    // Register player
    this.players.set(socket.id, {
      id: socket.id,
      name: playerName.substring(0, 15) || 'Player',
      roomId: null,
    });

    // Send current room list
    this.sendLobbyState(socket);
  }

  public handleCreateRoom(socket: Socket, roomName: string, maxPlayers: number): void {
    const player = this.players.get(socket.id);
    if (!player) return;

    // Leave current room if any
    if (player.roomId) {
      this.leaveRoom(socket, player);
    }

    // Create room with unique ID
    const roomId = this.generateRoomId();
    const room = new GameRoom(this.io, roomId, roomName, Math.min(maxPlayers, 8));
    this.rooms.set(roomId, room);

    // Join the room as host
    this.joinRoom(socket, player, room, true);

    console.log(`Room created: ${roomId} by ${player.name} (${socket.id})`);
  }

  public handleJoinRoom(socket: Socket, roomId: string): void {
    const player = this.players.get(socket.id);
    const room = this.rooms.get(roomId);

    if (!player || !room) {
      socket.emit('error', { message: 'Room not found' });
      return;
    }

    if (room.isFull()) {
      socket.emit('error', { message: 'Room is full' });
      return;
    }

    if (room.isInProgress()) {
      socket.emit('error', { message: 'Game already in progress' });
      return;
    }

    // Leave current room if any
    if (player.roomId) {
      this.leaveRoom(socket, player);
    }

    this.joinRoom(socket, player, room, false);
  }

  private joinRoom(socket: Socket, player: PlayerInfo, room: GameRoom, isHost: boolean): void {
    // Join socket room
    socket.join(room.id);
    player.roomId = room.id;

    // Add to game room
    room.addPlayer(socket.id, player.name, isHost);

    // Notify player
    socket.emit('room-joined', {
      roomId: room.id,
      hostId: room.getHostId(),
      players: room.getPlayers(),
      isHost: room.isHost(socket.id),
    });

    // Notify others in room
    socket.to(room.id).emit('player-joined', {
      player: room.getPlayer(socket.id),
    });

    // Broadcast updated lobby state to everyone
    this.broadcastLobbyState();
  }

  public handleLeaveRoom(socket: Socket): void {
    const player = this.players.get(socket.id);
    if (!player || !player.roomId) return;

    this.leaveRoom(socket, player);
    this.sendLobbyState(socket);
  }

  private leaveRoom(socket: Socket, player: PlayerInfo): void {
    const room = this.rooms.get(player.roomId!);
    if (!room) {
      player.roomId = null;
      return;
    }

    const roomId = room.id;
    socket.leave(roomId);

    // Check if this player is the host
    const wasHost = room.isHost(socket.id);

    // Remove player from room
    room.removePlayer(socket.id);
    player.roomId = null;

    // If host left OR room is empty, delete the room
    if (wasHost || room.isEmpty()) {
      // Notify all remaining players that room is deleted
      this.io.to(roomId).emit('room-deleted', {
        reason: wasHost ? 'Host left the room' : 'Room is empty',
      });

      // Make all remaining players leave the socket room
      const remainingPlayers = room.getPlayers();
      for (const p of remainingPlayers) {
        const playerInfo = this.players.get(p.id);
        if (playerInfo) {
          playerInfo.roomId = null;
        }
        // Get socket and make it leave the room
        const playerSocket = this.io.sockets.sockets.get(p.id);
        if (playerSocket) {
          playerSocket.leave(roomId);
        }
      }

      // Clean up room
      room.stop();
      this.rooms.delete(roomId);
      console.log(`Room deleted: ${roomId} (${wasHost ? 'host left' : 'empty'})`);
    } else {
      // Notify remaining players that someone left
      this.io.to(roomId).emit('player-left', { playerId: socket.id });
    }

    this.broadcastLobbyState();
  }

  // Host can manually delete room
  public handleDeleteRoom(socket: Socket): void {
    const player = this.players.get(socket.id);
    if (!player || !player.roomId) return;

    const room = this.rooms.get(player.roomId);
    if (!room) return;

    // Only host can delete room
    if (!room.isHost(socket.id)) {
      socket.emit('error', { message: 'Only host can delete the room' });
      return;
    }

    const roomId = room.id;

    // Notify all players that room is deleted
    this.io.to(roomId).emit('room-deleted', {
      reason: 'Host deleted the room',
    });

    // Remove all players from room
    const allPlayers = room.getPlayers();
    for (const p of allPlayers) {
      const playerInfo = this.players.get(p.id);
      if (playerInfo) {
        playerInfo.roomId = null;
      }
      const playerSocket = this.io.sockets.sockets.get(p.id);
      if (playerSocket) {
        playerSocket.leave(roomId);
      }
    }

    // Clean up room
    room.stop();
    this.rooms.delete(roomId);
    console.log(`Room deleted by host: ${roomId}`);

    this.broadcastLobbyState();
  }

  public handleReady(socket: Socket): void {
    const player = this.players.get(socket.id);
    if (!player || !player.roomId) return;

    const room = this.rooms.get(player.roomId);
    if (!room) return;

    room.setPlayerReady(socket.id);

    // Notify room of ready status
    this.io.to(room.id).emit('player-ready', {
      playerId: socket.id,
    });

    // Check if all players ready and enough players
    if (room.canStart()) {
      room.startCountdown();
    }
  }

  public handleInput(socket: Socket, data: { turn: 'left' | 'right'; timestamp: number; sequence?: number }): void {
    const player = this.players.get(socket.id);
    if (!player || !player.roomId) return;

    const room = this.rooms.get(player.roomId);
    if (!room) return;

    room.handleInput(socket.id, data);
  }

  public handleDisconnect(socket: Socket): void {
    const player = this.players.get(socket.id);
    if (player && player.roomId) {
      this.leaveRoom(socket, player);
    }
    this.players.delete(socket.id);
    console.log(`Player disconnected: ${socket.id}`);
  }

  private sendLobbyState(socket: Socket): void {
    socket.emit('lobby-state', { rooms: this.getRoomList() });
  }

  private broadcastLobbyState(): void {
    this.io.emit('lobby-state', { rooms: this.getRoomList() });
  }

  private getRoomList(): RoomInfo[] {
    return Array.from(this.rooms.values()).map(room => ({
      id: room.id,
      name: room.name,
      hostId: room.getHostId(),
      playerCount: room.getPlayerCount(),
      maxPlayers: room.maxPlayers,
      inProgress: room.isInProgress(),
    }));
  }

  // Debug: get room count
  public getRoomCount(): number {
    return this.rooms.size;
  }
}
