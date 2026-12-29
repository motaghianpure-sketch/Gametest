import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { GameSimulation } from './src/shared/simulation.ts';
import type {
  ClientMessage,
  HeroStyle,
  LobbyPlayer,
  RealmId,
  RoomState,
  ServerMessage,
  TeamId,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface MultiplayerRoom {
  code: string;
  status: 'lobby' | 'playing';
  realm: RealmId;
  hostId: string;
  players: Map<string, LobbyPlayer>;
  clients: Map<string, ConnectedClient>;
  simulation: GameSimulation | null;
  interval: ReturnType<typeof setInterval> | null;
  lastStepTime: number;
}

const rooms = new Map<string, MultiplayerRoom>();
let nextClientNum = 1;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `R${Math.floor(100 + Math.random() * 899)}`;
}

function sendMsg(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function getRoomState(room: MultiplayerRoom): RoomState {
  return {
    code: room.code,
    status: room.status,
    realm: room.realm,
    hostId: room.hostId,
    players: Array.from(room.players.values()),
  };
}

function broadcastRoomState(room: MultiplayerRoom): void {
  const payload: ServerMessage = { type: 'room_state', room: getRoomState(room) };
  for (const client of room.clients.values()) {
    sendMsg(client.ws, payload);
  }
}

function cleanupRoomIfEmpty(room: MultiplayerRoom): void {
  if (room.clients.size === 0) {
    if (room.interval) {
      clearInterval(room.interval);
      room.interval = null;
    }
    rooms.delete(room.code);
  }
}

function removeClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.clients.delete(client.id);
  room.players.delete(client.id);

  if (room.clients.size === 0) {
    cleanupRoomIfEmpty(room);
    return;
  }

  // Reassign host if needed
  if (room.hostId === client.id) {
    const first = room.players.values().next().value as LobbyPlayer | undefined;
    if (first) {
      room.hostId = first.id;
      first.isHost = true;
    }
  }

  // If in-game and a human leaves, mark their fighter as AI bot so the match continues seamlessly!
  if (room.simulation) {
    const fighter = room.simulation.fighters.find((f) => f.id === client.id);
    if (fighter) {
      fighter.isBot = true;
    }
  }

  broadcastRoomState(room);
}

function startRoomMatch(room: MultiplayerRoom): void {
  if (room.interval) {
    clearInterval(room.interval);
    room.interval = null;
  }
  room.status = 'playing';
  const sim = new GameSimulation('normal');
  sim.initMatch(Array.from(room.players.values()), room.realm);
  room.simulation = sim;
  room.lastStepTime = Date.now();

  const initialSnap = sim.getSnapshot(true);
  for (const client of room.clients.values()) {
    sendMsg(client.ws, {
      type: 'match_started',
      playerId: client.id,
      snapshot: initialSnap,
    });
  }
  broadcastRoomState(room);

  // Authoritative 20Hz simulation loop
  room.interval = setInterval(() => {
    if (!room.simulation || room.clients.size === 0) {
      cleanupRoomIfEmpty(room);
      return;
    }
    const now = Date.now();
    const dt = Math.min(0.05, Math.max(0.01, (now - room.lastStepTime) / 1000));
    room.lastStepTime = now;

    const snap = room.simulation.step(dt);
    const msg: ServerMessage = { type: 'snapshot', snapshot: snap };
    for (const client of room.clients.values()) {
      sendMsg(client.ws, msg);
    }

    if (snap.winner) {
      if (room.interval) {
        clearInterval(room.interval);
        room.interval = null;
      }
      room.status = 'lobby';
      broadcastRoomState(room);
    }
  }, 50);
}

async function bootstrap(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const client: ConnectedClient = {
      id: `p_${nextClientNum++}_${Math.random().toString(36).slice(2, 6)}`,
      ws,
      roomCode: null,
    };
    sendMsg(ws, { type: 'welcome', playerId: client.id });

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'create_room') {
        removeClientFromRoom(client);
        const code = generateRoomCode();
        const safeName = (msg.name || 'پهلوان یخی').trim().slice(0, 18) || 'پهلوان یخی';
        const style: HeroStyle = msg.style || 'viking';
        const room: MultiplayerRoom = {
          code,
          status: 'lobby',
          realm: msg.realm || 'glacier',
          hostId: client.id,
          players: new Map([
            [
              client.id,
              { id: client.id, name: safeName, team: 'blue', style, isHost: true },
            ],
          ]),
          clients: new Map([[client.id, client]]),
          simulation: null,
          interval: null,
          lastStepTime: Date.now(),
        };
        rooms.set(code, room);
        client.roomCode = code;
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'join_room') {
        const code = (msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'error', message: 'اتاقی با این کد پیدا نشد!' });
          return;
        }
        if (room.status === 'playing') {
          sendMsg(ws, { type: 'error', message: 'مسابقه در این اتاق شروع شده است!' });
          return;
        }
        if (room.players.size >= 4) {
          sendMsg(ws, { type: 'error', message: 'ظرفیت اتاق (۴ نفر) تکمیل است!' });
          return;
        }

        removeClientFromRoom(client);
        const blueCount = Array.from(room.players.values()).filter((p) => p.team === 'blue').length;
        const redCount = Array.from(room.players.values()).filter((p) => p.team === 'red').length;
        const assignedTeam: TeamId = blueCount <= redCount ? 'blue' : 'red';
        const safeName = (msg.name || 'پهلوان مهمان').trim().slice(0, 18) || 'پهلوان مهمان';

        room.players.set(client.id, {
          id: client.id,
          name: safeName,
          team: assignedTeam,
          style: msg.style || 'ushanka',
          isHost: false,
        });
        room.clients.set(client.id, client);
        client.roomCode = code;
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'switch_team') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room || room.status !== 'lobby') return;
        const player = room.players.get(client.id);
        if (!player || player.team === msg.team) return;
        const targetCount = Array.from(room.players.values()).filter(
          (p) => p.team === msg.team
        ).length;
        if (targetCount >= 2) {
          sendMsg(ws, { type: 'error', message: 'این تیم دو نفره تکمیل است!' });
          return;
        }
        player.team = msg.team;
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'change_style') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room) return;
        const player = room.players.get(client.id);
        if (!player) return;
        player.style = msg.style;
        if (room.simulation) {
          room.simulation.switchFighterStyle(client.id, msg.style);
        }
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'change_realm') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room || room.status !== 'lobby' || room.hostId !== client.id) return;
        room.realm = msg.realm;
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'start_match') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room || room.hostId !== client.id) return;
        startRoomMatch(room);
        return;
      }

      if (msg.type === 'leave_room') {
        removeClientFromRoom(client);
        return;
      }

      if (msg.type === 'input') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room || !room.simulation) return;
        room.simulation.setInput(client.id, msg.input);
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(client);
    });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const hasDistBuild = fs.existsSync(path.join(distDir, 'index.html'));
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (Boolean(process.env.K_SERVICE) && hasDistBuild);
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      '/src/assets/images',
      express.static(path.resolve(__dirname, 'src', 'assets', 'images'))
    );
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Chogan-e Yakhi server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
