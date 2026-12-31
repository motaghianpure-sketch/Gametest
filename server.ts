import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { GameSimulation } from './src/shared/simulation.ts';
import { MAX_PLAYERS_PER_TEAM, getSudoPackPreset } from './src/shared/types.ts';
import type {
  ClientMessage,
  HeroStyle,
  LobbyPlayer,
  MatchRuleMode,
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
  ruleMode: MatchRuleMode;
  teamSize: number; // 1..5 players per team
  hostId: string;
  players: Map<string, LobbyPlayer>;
  clients: Map<string, ConnectedClient>;
  simulation: GameSimulation | null;
  interval: ReturnType<typeof setInterval> | null;
  lastStepTime: number;
}

const rooms = new Map<string, MultiplayerRoom>();
const consumedBazaarTokens = new Set<string>();
const MAX_TRACKED_TOKENS = 5000;
let nextClientNum = 1;

function rememberConsumedToken(token: string): void {
  if (consumedBazaarTokens.size >= MAX_TRACKED_TOKENS) {
    const oldest = consumedBazaarTokens.values().next().value;
    if (oldest) consumedBazaarTokens.delete(oldest);
  }
  consumedBazaarTokens.add(token);
}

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
    ruleMode: room.ruleMode,
    teamSize: room.teamSize,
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
  sim.initMatch(Array.from(room.players.values()), room.realm, room.teamSize, room.ruleMode);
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

  // Server-side Cafe Bazaar (Iran) In-App Purchase Verification
  app.post('/api/bazaar/verify', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
    const purchaseToken =
      typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
    const sandbox = body.sandbox === true;

    const pack = getSudoPackPreset(sku);
    if (!pack) {
      res.status(400).json({ ok: false, error: 'شناسه بسته سودو نامعتبر است.' });
      return;
    }

    if (!/^[a-zA-Z0-9._-]{8,256}$/.test(purchaseToken)) {
      res.status(400).json({ ok: false, error: 'فرمت توکن خرید نامعتبر است.' });
      return;
    }

    if (consumedBazaarTokens.has(purchaseToken)) {
      res.status(409).json({ ok: false, error: 'این رسید خرید قبلاً استفاده شده است.' });
      return;
    }

    const bazaarSecret = (process.env.CAFEBAZAAR_ACCESS_TOKEN || '').trim();
    const pkgName = (
      process.env.CAFEBAZAAR_PACKAGE_NAME || 'com.choganjahanami.arena'
    ).trim();

    if (bazaarSecret) {
      if (sandbox) {
        res.status(403).json({
          ok: false,
          error: 'در حالت انتشار رسمی، خرید فقط از طریق اپلیکیشن کافه‌بازار مجاز است.',
        });
        return;
      }

      try {
        const validateUrl = `https://pardakht.cafebazaar.ir/devapi/v2/api/validate/${encodeURIComponent(pkgName)}/inapp/${encodeURIComponent(pack.sku)}/purchases/${encodeURIComponent(purchaseToken)}/`;
        const bazaarRes = await fetch(validateUrl, {
          method: 'GET',
          headers: {
            'CAFEBAZAAR-PISHKHAN-API-SECRET': bazaarSecret,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(10000),
        });

        if (!bazaarRes.ok) {
          res.status(400).json({
            ok: false,
            error: 'رسید خرید توسط سرور کافه‌بازار تأیید نشد.',
          });
          return;
        }

        const data = (await bazaarRes.json()) as { purchaseState?: number };
        if (data.purchaseState !== 0) {
          res.status(400).json({
            ok: false,
            error: 'وضعیت این تراکنش در کافه‌بازار تکمیل‌شده نیست.',
          });
          return;
        }

        rememberConsumedToken(purchaseToken);
        res.json({
          ok: true,
          mode: 'cafebazaar',
          sku: pack.sku,
          sudoAmount: pack.sudoAmount,
          priceToman: pack.priceToman,
        });
        return;
      } catch {
        res.status(502).json({
          ok: false,
          error: 'خطا در برقراری ارتباط با سرور کافه‌بازار. لطفاً دوباره تلاش کنید.',
        });
        return;
      }
    }

    // Preview / Development mode (before CAFEBAZAAR_ACCESS_TOKEN is configured in Pishkhan)
    if (sandbox && !purchaseToken.startsWith('sandbox_')) {
      res.status(400).json({ ok: false, error: 'توکن آزمایشی نامعتبر است.' });
      return;
    }

    rememberConsumedToken(purchaseToken);
    res.json({
      ok: true,
      mode: sandbox ? 'sandbox' : 'cafebazaar',
      sku: pack.sku,
      sudoAmount: pack.sudoAmount,
      priceToman: pack.priceToman,
    });
  });

  app.get('/api/lan-info', (_req, res) => {
    const port = Number(process.env.PORT) || 3000;
    const allIps: string[] = [];
    const nets = os.networkInterfaces();
    for (const ifaces of Object.values(nets)) {
      if (!ifaces) continue;
      for (const addr of ifaces) {
        if (addr.family === 'IPv4' && !addr.internal) {
          allIps.push(addr.address);
        }
      }
    }
    const isLanPrivate = (ip: string) =>
      ip.startsWith('192.168.') ||
      ip.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip);
    const preferred = allIps.filter(isLanPrivate);
    const nonLinkLocal = allIps.filter((ip) => !ip.startsWith('169.254.'));
    const ips =
      preferred.length > 0 ? preferred : nonLinkLocal.length > 0 ? nonLinkLocal : allIps;
    res.json({
      port,
      ips,
      addresses: ips,
      urls: ips.map((ip) => `http://${ip}:${port}`),
    });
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
        const requestedSize = Math.max(
          1,
          Math.min(MAX_PLAYERS_PER_TEAM, Math.round(msg.teamSize ?? 2))
        );
        const room: MultiplayerRoom = {
          code,
          status: 'lobby',
          realm: msg.realm || 'glacier',
          ruleMode: msg.ruleMode || 'classic',
          teamSize: requestedSize,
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
        const maxRoomCap = room.teamSize * 2;
        if (room.players.size >= maxRoomCap) {
          sendMsg(ws, {
            type: 'error',
            message: `ظرفیت اتاق (${maxRoomCap} نفر) تکمیل است!`,
          });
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
        if (targetCount >= room.teamSize) {
          sendMsg(ws, {
            type: 'error',
            message: `ظرفیت این تیم (${room.teamSize} نفر) تکمیل است!`,
          });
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

      if (msg.type === 'change_rule_mode') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room || room.status !== 'lobby' || room.hostId !== client.id) return;
        if (
          msg.ruleMode === 'classic' ||
          msg.ruleMode === 'gol_koochik' ||
          msg.ruleMode === 'capture_flag'
        ) {
          room.ruleMode = msg.ruleMode;
          broadcastRoomState(room);
        }
        return;
      }

      if (msg.type === 'change_team_size') {
        if (!client.roomCode) return;
        const room = rooms.get(client.roomCode);
        if (!room || room.status !== 'lobby' || room.hostId !== client.id) return;
        const nextSize = Math.max(
          1,
          Math.min(MAX_PLAYERS_PER_TEAM, Math.round(msg.teamSize))
        );
        const blueCount = Array.from(room.players.values()).filter((p) => p.team === 'blue').length;
        const redCount = Array.from(room.players.values()).filter((p) => p.team === 'red').length;
        if (nextSize < Math.max(blueCount, redCount)) {
          sendMsg(ws, { type: 'error', message: 'تعداد نفرات حاضر در تیم بیشتر از این ظرفیت است!' });
          return;
        }
        room.teamSize = nextSize;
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

  app.use(
    '/src/assets/images',
    express.static(path.resolve(__dirname, 'src', 'assets', 'images'), {
      maxAge: '7d',
      immutable: true,
    })
  );

  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const serveBuiltDist =
    process.env.NODE_ENV !== 'development' && fs.existsSync(distIndex);
  if (!serveBuiltDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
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
