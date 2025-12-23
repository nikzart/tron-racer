import { NetworkManager } from '../network/NetworkManager';
import { PLAYER_COLORS } from '../constants';
import type { Player, RoomInfo } from '../types';

export class UIManager {
  private network: NetworkManager;

  // DOM elements
  private lobby: HTMLElement;
  private hud: HTMLElement;
  private countdown: HTMLElement;
  private gameOver: HTMLElement;
  private playerNameInput: HTMLInputElement;
  private roomList: HTMLElement;
  private playerList: HTMLElement;
  private aliveCount: HTMLElement;
  private winnerText: HTMLElement;

  // State
  private currentRoomId: string | null = null;
  private roomPlayers: Player[] = [];
  private isHost: boolean = false;
  private hostId: string | null = null;

  constructor(network: NetworkManager) {
    this.network = network;

    // Get DOM elements
    this.lobby = document.getElementById('lobby')!;
    this.hud = document.getElementById('hud')!;
    this.countdown = document.getElementById('countdown')!;
    this.gameOver = document.getElementById('game-over')!;
    this.playerNameInput = document.getElementById('player-name') as HTMLInputElement;
    this.roomList = document.getElementById('room-list')!;
    this.playerList = document.getElementById('player-list')!;
    this.aliveCount = document.getElementById('alive-count')!;
    this.winnerText = document.getElementById('winner-text')!;

    this.setupEventListeners();
    this.setupNetworkListeners();
  }

  private setupEventListeners(): void {
    // Create room button
    document.getElementById('create-room')?.addEventListener('click', () => {
      const name = this.playerNameInput.value.trim() || 'Player';
      this.network.joinLobby(name);
      this.network.createRoom(`${name}'s Room`);
    });

    // Quick play button
    document.getElementById('quick-play')?.addEventListener('click', () => {
      const name = this.playerNameInput.value.trim() || 'Player';
      this.network.joinLobby(name);
      // Create a new room (acts as quick play)
      this.network.createRoom('Quick Game');
    });

    // Play again button
    document.getElementById('play-again')?.addEventListener('click', () => {
      this.showLobby();
      this.network.leaveRoom();
    });

    // Enter key to join
    this.playerNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        document.getElementById('quick-play')?.click();
      }
    });
  }

  private setupNetworkListeners(): void {
    this.network.on('lobby-state', (data: { rooms: RoomInfo[] }) => {
      // Only update room list if we're in the lobby (not in a room)
      if (!this.currentRoomId) {
        this.updateRoomList(data.rooms);
      }
    });

    this.network.on('room-joined', (data: { roomId: string; hostId: string | null; players: Player[]; isHost: boolean }) => {
      this.currentRoomId = data.roomId;
      this.roomPlayers = data.players;
      this.isHost = data.isHost;
      this.hostId = data.hostId;
      this.showWaitingRoom();
    });

    this.network.on('player-joined', (data: { player: Player }) => {
      // Avoid duplicates
      if (!this.roomPlayers.find(p => p.id === data.player.id)) {
        this.roomPlayers.push(data.player);
      }
      this.updateWaitingRoom();
    });

    this.network.on('player-left', (data: { playerId: string }) => {
      this.roomPlayers = this.roomPlayers.filter(p => p.id !== data.playerId);
      this.updateWaitingRoom();
    });

    this.network.on('room-deleted', (data: { reason: string }) => {
      // Room was deleted, go back to lobby
      alert(`Room closed: ${data.reason}`);
      this.showLobby();
    });

    this.network.on('countdown', (data: { count: number }) => {
      this.showCountdown(data.count);
    });

    this.network.on('game-start', () => {
      this.hideCountdown();
    });

    this.network.on('error', (data: { message: string }) => {
      alert(`Error: ${data.message}`);
    });
  }

  public showLobby(): void {
    this.lobby.style.display = 'block';
    this.hud.style.display = 'none';
    this.gameOver.style.display = 'none';
    this.countdown.style.display = 'none';
    this.currentRoomId = null;
    this.roomPlayers = [];
    this.isHost = false;
    this.hostId = null;

    // Reset lobby title
    this.lobby.querySelector('h1')!.textContent = 'TRON';

    // Reset lobby content
    this.roomList.innerHTML = '<div class="loading">Finding games...</div>';

    // Show create/quick play buttons
    const createBtn = document.getElementById('create-room');
    const quickBtn = document.getElementById('quick-play');
    if (createBtn) createBtn.style.display = 'block';
    if (quickBtn) quickBtn.style.display = 'block';
  }

  private updateRoomList(rooms: RoomInfo[]): void {
    if (rooms.length === 0) {
      this.roomList.innerHTML = '<div style="text-align: center; opacity: 0.5;">No rooms available - Create one!</div>';
      return;
    }

    this.roomList.innerHTML = rooms.map(room => `
      <div class="room ${room.inProgress ? 'in-progress' : ''}" data-room-id="${room.id}" style="${room.inProgress ? 'opacity: 0.5; pointer-events: none;' : ''}">
        <span>${room.name} (${room.id})</span>
        <span>${room.playerCount}/${room.maxPlayers} ${room.inProgress ? '- In Progress' : ''}</span>
      </div>
    `).join('');

    // Add click handlers
    this.roomList.querySelectorAll('.room:not(.in-progress)').forEach(el => {
      el.addEventListener('click', () => {
        const roomId = el.getAttribute('data-room-id');
        if (roomId) {
          const name = this.playerNameInput.value.trim() || 'Player';
          this.network.joinLobby(name);
          this.network.joinRoom(roomId);
        }
      });
    });
  }

  private showWaitingRoom(): void {
    this.lobby.querySelector('h1')!.textContent = this.isHost ? 'YOUR ROOM' : 'WAITING ROOM';

    // Hide create/quick play buttons
    const createBtn = document.getElementById('create-room');
    const quickBtn = document.getElementById('quick-play');
    if (createBtn) createBtn.style.display = 'none';
    if (quickBtn) quickBtn.style.display = 'none';

    this.updateWaitingRoom();
  }

  private updateWaitingRoom(): void {
    const playerId = this.network.getPlayerId();

    this.roomList.innerHTML = `
      <div style="margin-bottom: 15px; padding: 10px; background: rgba(0,255,255,0.1); border: 1px solid rgba(0,255,255,0.3);">
        <div style="font-size: 12px; opacity: 0.7;">ROOM CODE</div>
        <div style="font-size: 18px; letter-spacing: 3px;">${this.currentRoomId}</div>
      </div>

      <div style="margin-bottom: 15px;">Players (${this.roomPlayers.length}/8):</div>

      ${this.roomPlayers.map((player, index) => {
        const color = PLAYER_COLORS[index % PLAYER_COLORS.length];
        const isPlayerHost = player.isHost || player.id === this.hostId;
        const isYou = player.id === playerId;
        return `
          <div class="player" style="margin: 8px 0; display: flex; align-items: center; gap: 10px;">
            <span class="player-color" style="background: #${color.toString(16).padStart(6, '0')}; width: 12px; height: 12px; display: inline-block;"></span>
            <span>${player.name}${isYou ? ' (You)' : ''}${isPlayerHost ? ' [HOST]' : ''}</span>
          </div>
        `;
      }).join('')}

      <div style="margin-top: 20px; opacity: 0.7; font-size: 12px;">
        ${this.roomPlayers.length >= 2 ? 'Click READY when everyone is here...' : 'Waiting for more players to join...'}
      </div>

      <button id="ready-btn" style="width: 100%; margin-top: 15px; padding: 12px; ${this.roomPlayers.length < 2 ? 'opacity: 0.5;' : ''}">
        READY
      </button>

      ${this.isHost ? `
        <button id="delete-room-btn" style="width: 100%; margin-top: 10px; padding: 12px; background: rgba(255,0,0,0.2); border-color: #ff4444; color: #ff4444;">
          DELETE ROOM
        </button>
      ` : `
        <button id="leave-room-btn" style="width: 100%; margin-top: 10px; padding: 12px; background: rgba(255,100,0,0.2); border-color: #ff6600; color: #ff6600;">
          LEAVE ROOM
        </button>
      `}
    `;

    // Ready button handler
    document.getElementById('ready-btn')?.addEventListener('click', () => {
      if (this.roomPlayers.length >= 2) {
        this.network.ready();
        const btn = document.getElementById('ready-btn');
        if (btn) {
          btn.textContent = 'WAITING...';
          btn.style.opacity = '0.5';
          (btn as HTMLButtonElement).disabled = true;
        }
      }
    });

    // Delete room button (host only)
    document.getElementById('delete-room-btn')?.addEventListener('click', () => {
      if (confirm('Delete this room? All players will be kicked.')) {
        this.network.deleteRoom();
      }
    });

    // Leave room button (non-host)
    document.getElementById('leave-room-btn')?.addEventListener('click', () => {
      this.network.leaveRoom();
      this.showLobby();
    });
  }

  private showCountdown(count: number): void {
    this.lobby.style.display = 'none';
    this.countdown.style.display = 'block';
    this.countdown.textContent = count.toString();
  }

  private hideCountdown(): void {
    this.countdown.style.display = 'none';
  }

  public showHUD(players: Player[]): void {
    this.lobby.style.display = 'none';
    this.hud.style.display = 'block';
    this.gameOver.style.display = 'none';
    this.updatePlayerList(players);
  }

  public updateAlivePlayers(count: number): void {
    this.aliveCount.textContent = count.toString();
  }

  public updatePlayerList(players: Player[]): void {
    this.playerList.innerHTML = players.map((player, index) => {
      const color = PLAYER_COLORS[index % PLAYER_COLORS.length];
      const deadClass = player.isAlive ? '' : 'dead';
      const isHost = player.isHost ? ' [HOST]' : '';
      return `
        <div class="player ${deadClass}">
          <span class="player-color" style="background: #${color.toString(16).padStart(6, '0')};"></span>
          <span>${player.name}${isHost}</span>
        </div>
      `;
    }).join('');
  }

  public showGameOver(winnerName: string): void {
    this.hud.style.display = 'none';
    this.gameOver.style.display = 'block';
    this.winnerText.textContent = `${winnerName} WINS!`;
  }
}
