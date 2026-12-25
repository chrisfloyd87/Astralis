import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// --- Authoritative Multiplayer Room State (Zero External API Cost) ---
interface ServerPilot {
  id: string;
  callsign: string;
  systemId: string;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  chassis: string;
  hullColor: string;
  thrusterColor: string;
  boosting: boolean;
  lastUpdated: number;
}

interface RoomStation {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  systemId: string;
  position: [number, number, number];
  modules: string[];
  factionId: string;
  tradeVolume: number;
}

interface RoomChat {
  id: string;
  sender: string;
  text: string;
  systemName?: string;
  timestamp: number;
}

interface RoomState {
  code: string;
  universeSeed: string;
  pilots: Map<string, { state: ServerPilot; ws: WebSocket }>;
  stations: Map<string, RoomStation>;
  chat: RoomChat[];
}

const rooms = new Map<string, RoomState>();

function sanitizeRoomCode(raw: unknown): string {
  const clean = String(raw || 'FRONTIER-01')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  return clean || 'FRONTIER-01';
}

function getOrCreateRoom(code: string, seed?: string): RoomState {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code,
      universeSeed: seed && seed.length <= 48 ? seed : `ASTRALIS-${code}`,
      pilots: new Map(),
      stations: new Map(),
      chat: [],
    };
    rooms.set(code, room);
  }
  return room;
}

function broadcastToRoom(room: RoomState, payload: unknown, excludeId?: string) {
  const serialized = JSON.stringify(payload);
  for (const [pilotId, entry] of room.pilots.entries()) {
    if (excludeId && pilotId === excludeId) continue;
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(serialized);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/multiplayer/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => r.pilots.size > 0)
      .slice(0, 20)
      .map((r) => ({
        code: r.code,
        universeSeed: r.universeSeed,
        pilotCount: r.pilots.size,
      }));
    res.json({ rooms: list });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/multiplayer' });

  wss.on('connection', (ws) => {
    let currentRoom: RoomState | null = null;
    let currentPilotId: string | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:join') {
        const roomCode = sanitizeRoomCode(msg.roomCode);
        const pilotId = String(msg.pilotId || `pilot_${Math.random().toString(36).slice(2, 10)}`).slice(0, 64);
        const callsign = String(msg.callsign || 'Commander').trim().slice(0, 24) || 'Commander';
        const requestedSeed = typeof msg.universeSeed === 'string' ? msg.universeSeed.slice(0, 48) : undefined;

        if (currentRoom && currentPilotId) {
          currentRoom.pilots.delete(currentPilotId);
          broadcastToRoom(currentRoom, { type: 'pilot:left', pilotId: currentPilotId });
          if (currentRoom.pilots.size === 0 && currentRoom.stations.size === 0) {
            rooms.delete(currentRoom.code);
          }
        }

        const room = getOrCreateRoom(roomCode, requestedSeed);
        currentRoom = room;
        currentPilotId = pilotId;

        const initialPilot: ServerPilot = {
          id: pilotId,
          callsign,
          systemId: String(msg.systemId || 'sys-0').slice(0, 32),
          position: Array.isArray(msg.position) && msg.position.length === 3
            ? [Number(msg.position[0]) || 0, Number(msg.position[1]) || 0, Number(msg.position[2]) || 0]
            : [0, 0, 280],
          quaternion: [0, 0, 0, 1],
          chassis: String(msg.chassis || 'interceptor').slice(0, 24),
          hullColor: String(msg.hullColor || '#38bdf8').slice(0, 16),
          thrusterColor: String(msg.thrusterColor || '#06b6d4').slice(0, 16),
          boosting: false,
          lastUpdated: Date.now(),
        };

        room.pilots.set(pilotId, { state: initialPilot, ws });

        const peers = Array.from(room.pilots.values())
          .filter((p) => p.state.id !== pilotId)
          .map((p) => p.state);

        ws.send(
          JSON.stringify({
            type: 'room:init',
            roomCode: room.code,
            universeSeed: room.universeSeed,
            pilotId,
            pilots: peers,
            stations: Array.from(room.stations.values()),
            chat: room.chat,
          }),
        );

        broadcastToRoom(room, { type: 'pilot:joined', pilot: initialPilot }, pilotId);
        return;
      }

      if (!currentRoom || !currentPilotId) return;

      if (type === 'pilot:update') {
        const entry = currentRoom.pilots.get(currentPilotId);
        if (!entry) return;
        const p = entry.state;
        if (typeof msg.systemId === 'string') p.systemId = msg.systemId.slice(0, 32);
        if (Array.isArray(msg.position) && msg.position.length === 3) {
          p.position = [Number(msg.position[0]) || 0, Number(msg.position[1]) || 0, Number(msg.position[2]) || 0];
        }
        if (Array.isArray(msg.quaternion) && msg.quaternion.length === 4) {
          p.quaternion = [
            Number(msg.quaternion[0]) || 0,
            Number(msg.quaternion[1]) || 0,
            Number(msg.quaternion[2]) || 0,
            Number(msg.quaternion[3]) || 1,
          ];
        }
        if (typeof msg.chassis === 'string') p.chassis = msg.chassis.slice(0, 24);
        if (typeof msg.hullColor === 'string') p.hullColor = msg.hullColor.slice(0, 16);
        if (typeof msg.thrusterColor === 'string') p.thrusterColor = msg.thrusterColor.slice(0, 16);
        if (typeof msg.callsign === 'string') p.callsign = msg.callsign.slice(0, 24);
        p.boosting = Boolean(msg.boosting);
        p.lastUpdated = Date.now();

        broadcastToRoom(currentRoom, { type: 'pilot:state', pilot: p }, currentPilotId);
      } else if (type === 'pilot:fire') {
        broadcastToRoom(
          currentRoom,
          {
            type: 'pilot:fired',
            pilotId: currentPilotId,
            systemId: String(msg.systemId || ''),
            origin: msg.origin,
            direction: msg.direction,
            color: String(msg.color || '#06b6d4').slice(0, 16),
          },
          currentPilotId,
        );
      } else if (type === 'station:built' && msg.station && typeof msg.station === 'object') {
        const st = msg.station as RoomStation;
        if (typeof st.id === 'string' && st.id.length <= 64) {
          currentRoom.stations.set(st.id, st);
          broadcastToRoom(currentRoom, { type: 'station:sync', station: st }, currentPilotId);
        }
      } else if (type === 'chat:send') {
        const text = String(msg.text || '').trim().slice(0, 240);
        if (!text) return;
        const entry = currentRoom.pilots.get(currentPilotId);
        const chatMsg: RoomChat = {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sender: entry?.state.callsign || 'Pilot',
          text,
          systemName: typeof msg.systemName === 'string' ? msg.systemName.slice(0, 32) : undefined,
          timestamp: Date.now(),
        };
        currentRoom.chat.push(chatMsg);
        if (currentRoom.chat.length > 40) currentRoom.chat.shift();
        broadcastToRoom(currentRoom, { type: 'chat:message', message: chatMsg });
      }
    });

    ws.on('close', () => {
      if (currentRoom && currentPilotId) {
        currentRoom.pilots.delete(currentPilotId);
        broadcastToRoom(currentRoom, { type: 'pilot:left', pilotId: currentPilotId });
        if (currentRoom.pilots.size === 0 && currentRoom.stations.size === 0) {
          rooms.delete(currentRoom.code);
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Astralis server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
