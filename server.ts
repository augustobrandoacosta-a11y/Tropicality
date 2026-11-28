import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ChatMessage,
  NetworkVesselState,
  PlacedBuildPiece,
  RemotePlayerState,
  SinkingStyle,
  VesselId,
} from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const PLAYER_COLORS = [
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#fb7185',
  '#a78bfa',
  '#2dd4bf',
  '#f97316',
  '#f472b6',
];

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface ClientConnection {
  ws: WebSocket;
  playerId: string;
  roomCode: string | null;
}

interface GameRoom {
  code: string;
  hostId: string;
  players: Map<string, RemotePlayerState>;
  vessels: Map<string, NetworkVesselState>;
  builtPieces: Map<string, PlacedBuildPiece>;
  chatHistory: ChatMessage[];
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

const rooms = new Map<string, GameRoom>();
const clients = new Map<WebSocket, ClientConnection>();

function generateServerCode(): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `T${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 20);
  return cleaned || fallback;
}

function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 240);
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastToRoom(roomCode: string, payload: unknown, excludeWs?: WebSocket): void {
  const encoded = JSON.stringify(payload);
  for (const [ws, conn] of clients.entries()) {
    if (conn.roomCode === roomCode && ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

function addSystemChat(room: GameRoom, text: string): ChatMessage {
  const msg: ChatMessage = {
    id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: 'system',
    senderName: 'Harbor Radio',
    senderColor: '#fbbf24',
    text,
    timestamp: Date.now(),
    isSystem: true,
  };
  room.chatHistory.push(msg);
  if (room.chatHistory.length > 60) {
    room.chatHistory.splice(0, room.chatHistory.length - 60);
  }
  return msg;
}

function leaveCurrentRoom(conn: ClientConnection): void {
  const code = conn.roomCode;
  if (!code) return;
  conn.roomCode = null;

  const room = rooms.get(code);
  if (!room) return;

  const leavingPlayer = room.players.get(conn.playerId);
  room.players.delete(conn.playerId);

  if (leavingPlayer) {
    const sysMsg = addSystemChat(room, `${leavingPlayer.name} left the server.`);
    broadcastToRoom(code, {
      type: 'player:left',
      playerId: conn.playerId,
      systemMessage: sysMsg,
    });
  }

  if (room.players.size === 0) {
    room.cleanupTimer = setTimeout(() => {
      const current = rooms.get(code);
      if (current && current.players.size === 0) {
        rooms.delete(code);
      }
    }, 10 * 60 * 1000);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const conn: ClientConnection = { ws, playerId, roomCode: null };
    clients.set(ws, conn);

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;

      if (type === 'create_server') {
        leaveCurrentRoom(conn);

        const code = generateServerCode();
        const playerName = sanitizeName(msg.playerName, `Captain-${playerId.slice(-4).toUpperCase()}`);
        const color = PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];

        const initialPlayer: RemotePlayerState = {
          id: playerId,
          name: playerName,
          color,
          x: isFiniteNum(msg.x) ? msg.x : -4,
          y: isFiniteNum(msg.y) ? msg.y : 2,
          z: isFiniteNum(msg.z) ? msg.z : 14,
          yaw: isFiniteNum(msg.yaw) ? msg.yaw : Math.PI,
          activeVesselInstanceId: null,
          isSailing: false,
        };

        const room: GameRoom = {
          code,
          hostId: playerId,
          players: new Map([[playerId, initialPlayer]]),
          vessels: new Map(),
          builtPieces: new Map(),
          chatHistory: [],
          cleanupTimer: null,
        };

        if (Array.isArray(msg.initialVessels)) {
          for (const rawV of msg.initialVessels.slice(0, 12)) {
            if (rawV && typeof rawV === 'object') {
              const v = rawV as NetworkVesselState;
              if (typeof v.instanceId === 'string' && typeof v.specId === 'string') {
                room.vessels.set(v.instanceId, {
                  ...v,
                  ownerId: playerId,
                });
              }
            }
          }
        }

        if (Array.isArray(msg.initialBuiltPieces)) {
          for (const rawP of msg.initialBuiltPieces.slice(0, 200)) {
            if (rawP && typeof rawP === 'object') {
              const p = rawP as PlacedBuildPiece;
              if (typeof p.id === 'string' && isFiniteNum(p.x) && isFiniteNum(p.y) && isFiniteNum(p.z)) {
                room.builtPieces.set(p.id, p);
              }
            }
          }
        }

        addSystemChat(room, `Server ${code} created by ${playerName}. Share this code so friends can join!`);
        rooms.set(code, room);
        conn.roomCode = code;

        sendJson(ws, {
          type: 'server_joined',
          serverCode: code,
          playerId,
          playerName,
          players: Array.from(room.players.values()),
          vessels: Array.from(room.vessels.values()),
          builtPieces: Array.from(room.builtPieces.values()),
          chatHistory: room.chatHistory,
        });
        return;
      }

      if (type === 'join_server') {
        const rawCode = typeof msg.serverCode === 'string' ? msg.serverCode.trim().toUpperCase() : '';
        if (!rawCode) {
          sendJson(ws, { type: 'error', message: 'Please enter a server code.' });
          return;
        }
        const room = rooms.get(rawCode);
        if (!room) {
          sendJson(ws, {
            type: 'error',
            message: `Server "${rawCode}" was not found. Double-check the server code and try again.`,
          });
          return;
        }

        if (room.cleanupTimer) {
          clearTimeout(room.cleanupTimer);
          room.cleanupTimer = null;
        }

        leaveCurrentRoom(conn);

        const playerName = sanitizeName(msg.playerName, `Sailor-${playerId.slice(-4).toUpperCase()}`);
        const color = PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];

        const playerState: RemotePlayerState = {
          id: playerId,
          name: playerName,
          color,
          x: isFiniteNum(msg.x) ? msg.x : -4,
          y: isFiniteNum(msg.y) ? msg.y : 2,
          z: isFiniteNum(msg.z) ? msg.z : 14,
          yaw: isFiniteNum(msg.yaw) ? msg.yaw : Math.PI,
          activeVesselInstanceId: null,
          isSailing: false,
        };

        room.players.set(playerId, playerState);
        conn.roomCode = rawCode;

        const sysMsg = addSystemChat(room, `${playerName} joined the archipelago!`);

        sendJson(ws, {
          type: 'server_joined',
          serverCode: rawCode,
          playerId,
          playerName,
          players: Array.from(room.players.values()),
          vessels: Array.from(room.vessels.values()),
          builtPieces: Array.from(room.builtPieces.values()),
          chatHistory: room.chatHistory,
        });

        broadcastToRoom(
          rawCode,
          {
            type: 'player:joined',
            player: playerState,
            systemMessage: sysMsg,
          },
          ws
        );
        return;
      }

      if (type === 'leave_server') {
        leaveCurrentRoom(conn);
        sendJson(ws, { type: 'server_left' });
        return;
      }

      const roomCode = conn.roomCode;
      if (!roomCode) return;
      const room = rooms.get(roomCode);
      if (!room) return;

      if (type === 'player:state') {
        const player = room.players.get(playerId);
        if (!player) return;
        if (isFiniteNum(msg.x)) player.x = msg.x;
        if (isFiniteNum(msg.y)) player.y = msg.y;
        if (isFiniteNum(msg.z)) player.z = msg.z;
        if (isFiniteNum(msg.yaw)) player.yaw = msg.yaw;
        player.activeVesselInstanceId =
          typeof msg.activeVesselInstanceId === 'string' ? msg.activeVesselInstanceId : null;
        player.isSailing = Boolean(msg.isSailing);

        broadcastToRoom(
          roomCode,
          {
            type: 'player:moved',
            player,
          },
          ws
        );
        return;
      }

      if (type === 'chat:send') {
        const player = room.players.get(playerId);
        if (!player) return;
        const text = sanitizeChatText(msg.text);
        if (!text) return;

        const chatMsg: ChatMessage = {
          id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: playerId,
          senderName: player.name,
          senderColor: player.color,
          text,
          timestamp: Date.now(),
          isSystem: false,
        };
        room.chatHistory.push(chatMsg);
        if (room.chatHistory.length > 60) {
          room.chatHistory.splice(0, room.chatHistory.length - 60);
        }
        broadcastToRoom(roomCode, { type: 'chat:message', message: chatMsg });
        return;
      }

      if (type === 'vessel:spawn') {
        const rawV = msg.vessel as NetworkVesselState | undefined;
        if (!rawV || typeof rawV.instanceId !== 'string' || typeof rawV.specId !== 'string') return;
        if (room.vessels.has(rawV.instanceId)) return;

        if (room.vessels.size >= 14) {
          const oldest = room.vessels.values().next().value as NetworkVesselState | undefined;
          if (oldest) {
            room.vessels.delete(oldest.instanceId);
            broadcastToRoom(roomCode, { type: 'vessel:removed', instanceId: oldest.instanceId });
          }
        }

        const vessel: NetworkVesselState = {
          instanceId: rawV.instanceId,
          specId: rawV.specId as VesselId,
          ownerId: playerId,
          x: isFiniteNum(rawV.x) ? rawV.x : 0,
          z: isFiniteNum(rawV.z) ? rawV.z : -60,
          yaw: isFiniteNum(rawV.yaw) ? rawV.yaw : 0,
          speed: isFiniteNum(rawV.speed) ? rawV.speed : 0,
          hull: isFiniteNum(rawV.hull) ? rawV.hull : 100,
          sinking: Boolean(rawV.sinking),
          sinkingStyle: rawV.sinkingStyle ?? null,
          awaitingSinkChoice: Boolean(rawV.awaitingSinkChoice),
          sinkCause: typeof rawV.sinkCause === 'string' ? rawV.sinkCause.slice(0, 60) : '',
        };
        room.vessels.set(vessel.instanceId, vessel);
        broadcastToRoom(roomCode, { type: 'vessel:spawned', vessel }, ws);
        return;
      }

      if (type === 'vessel:update') {
        const instanceId = typeof msg.instanceId === 'string' ? msg.instanceId : '';
        const vessel = room.vessels.get(instanceId);
        if (!vessel) return;
        vessel.ownerId = playerId;
        if (isFiniteNum(msg.x)) vessel.x = msg.x;
        if (isFiniteNum(msg.z)) vessel.z = msg.z;
        if (isFiniteNum(msg.yaw)) vessel.yaw = msg.yaw;
        if (isFiniteNum(msg.speed)) vessel.speed = msg.speed;
        if (isFiniteNum(msg.hull)) vessel.hull = msg.hull;

        broadcastToRoom(
          roomCode,
          {
            type: 'vessel:updated',
            vessel,
          },
          ws
        );
        return;
      }

      if (type === 'vessel:sink_start') {
        const instanceId = typeof msg.instanceId === 'string' ? msg.instanceId : '';
        const vessel = room.vessels.get(instanceId);
        if (!vessel) return;
        vessel.sinking = true;
        vessel.speed = 0;
        vessel.awaitingSinkChoice = Boolean(msg.awaitingSinkChoice);
        vessel.sinkingStyle = (msg.sinkingStyle as SinkingStyle | null) ?? null;
        vessel.sinkCause = typeof msg.sinkCause === 'string' ? msg.sinkCause.slice(0, 60) : 'Hazard';

        broadcastToRoom(
          roomCode,
          {
            type: 'vessel:sink_started',
            instanceId,
            awaitingSinkChoice: vessel.awaitingSinkChoice,
            sinkingStyle: vessel.sinkingStyle,
            sinkCause: vessel.sinkCause,
          },
          ws
        );
        return;
      }

      if (type === 'vessel:sink_style') {
        const instanceId = typeof msg.instanceId === 'string' ? msg.instanceId : '';
        const vessel = room.vessels.get(instanceId);
        if (!vessel) return;
        vessel.sinking = true;
        vessel.awaitingSinkChoice = false;
        vessel.sinkingStyle = (msg.style as SinkingStyle) ?? 'port';

        broadcastToRoom(
          roomCode,
          {
            type: 'vessel:sink_styled',
            instanceId,
            style: vessel.sinkingStyle,
          },
          ws
        );
        return;
      }

      if (type === 'vessel:remove') {
        const instanceId = typeof msg.instanceId === 'string' ? msg.instanceId : '';
        if (room.vessels.delete(instanceId)) {
          broadcastToRoom(roomCode, { type: 'vessel:removed', instanceId }, ws);
        }
        return;
      }

      if (type === 'build:place') {
        const rawP = msg.piece as PlacedBuildPiece | undefined;
        if (!rawP || typeof rawP.id !== 'string' || !isFiniteNum(rawP.x) || !isFiniteNum(rawP.y) || !isFiniteNum(rawP.z)) {
          return;
        }
        if (room.builtPieces.has(rawP.id)) return;
        room.builtPieces.set(rawP.id, rawP);
        broadcastToRoom(roomCode, { type: 'build:placed', piece: rawP }, ws);
        return;
      }

      if (type === 'build:remove') {
        const pieceId = typeof msg.pieceId === 'string' ? msg.pieceId : '';
        if (room.builtPieces.delete(pieceId)) {
          broadcastToRoom(roomCode, { type: 'build:removed', pieceId }, ws);
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(conn);
      clients.delete(ws);
    });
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
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Tropicality server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Tropicality server:', err);
  process.exit(1);
});
