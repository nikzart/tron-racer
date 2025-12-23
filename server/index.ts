import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { GameManager } from './GameManager';
import { GameConfig } from './config/GameConfig';
import adminRoutes from './routes/admin';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

// Serve static files from public directory
app.use(express.static(path.join(__dirname, '../public')));

// Also serve src/assets for the lightcycle model
app.use('/src/assets', express.static(path.join(__dirname, '../src/assets')));

// Mount admin routes
app.use('/admin', adminRoutes);

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',  // Allow all origins for dev tunnels
    methods: ['GET', 'POST'],
  },
});

// Initialize game config with Socket.io for broadcasting
GameConfig.getInstance().setIO(io);

const gameManager = new GameManager(io);

io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  // Send current config to newly connected client
  const currentConfig = GameConfig.getInstance().getConfig();
  socket.emit('config-update', currentConfig);
  console.log('Sent config to new client:', socket.id);

  socket.on('join-lobby', (data: { playerName: string }) => {
    gameManager.handleJoinLobby(socket, data.playerName);
  });

  socket.on('create-room', (data: { roomName: string; maxPlayers?: number }) => {
    gameManager.handleCreateRoom(socket, data.roomName, data.maxPlayers || 8);
  });

  socket.on('join-room', (data: { roomId: string }) => {
    gameManager.handleJoinRoom(socket, data.roomId);
  });

  socket.on('leave-room', () => {
    gameManager.handleLeaveRoom(socket);
  });

  socket.on('delete-room', () => {
    gameManager.handleDeleteRoom(socket);
  });

  socket.on('ready', () => {
    gameManager.handleReady(socket);
  });

  socket.on('input', (data: { turn: 'left' | 'right'; timestamp: number; sequence?: number }) => {
    gameManager.handleInput(socket, data);
  });

  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
    gameManager.handleDisconnect(socket);
  });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`WebSocket server ready`);
});
