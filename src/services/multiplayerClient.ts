import type {
  ChatMessage,
  MultiplayerSessionState,
  NetworkVesselState,
  PlacedBuildPiece,
  RemotePlayerState,
  SinkingStyle,
  VesselId,
} from '../types/game';

export interface MultiplayerCallbacks {
  onSessionChange: (session: MultiplayerSessionState) => void;
  onChatMessage: (message: ChatMessage) => void;
  onServerJoinedSnapshot: (payload: {
    serverCode: string;
    playerId: string;
    players: RemotePlayerState[];
    vessels: NetworkVesselState[];
    builtPieces: PlacedBuildPiece[];
    chatHistory: ChatMessage[];
  }) => void;
  onServerLeft: () => void;
  onPlayerJoined: (player: RemotePlayerState) => void;
  onPlayerMoved: (player: RemotePlayerState) => void;
  onPlayerLeft: (playerId: string) => void;
  onVesselSpawned: (vessel: NetworkVesselState) => void;
  onVesselUpdated: (vessel: NetworkVesselState) => void;
  onVesselSinkStarted: (payload: {
    instanceId: string;
    awaitingSinkChoice: boolean;
    sinkingStyle: SinkingStyle | null;
    sinkCause: string;
  }) => void;
  onVesselSinkStyled: (instanceId: string, style: SinkingStyle) => void;
  onVesselRemoved: (instanceId: string) => void;
  onBuildPlaced: (piece: PlacedBuildPiece) => void;
  onBuildRemoved: (pieceId: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks;
  private session: MultiplayerSessionState = {
    connected: false,
    connecting: false,
    serverCode: null,
    localPlayerId: null,
    localPlayerName: 'Explorer',
    players: [],
    error: null,
  };

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public getSession(): MultiplayerSessionState {
    return this.session;
  }

  private emitSession(partial: Partial<MultiplayerSessionState>): void {
    this.session = { ...this.session, ...partial };
    this.callbacks.onSessionChange(this.session);
  }

  private ensureSocket(): Promise<WebSocket> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(this.ws);
    }

    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }

    this.emitSession({ connecting: true, error: null });

    return new Promise((resolve, reject) => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const socket = new WebSocket(url);
      this.ws = socket;

      let settled = false;

      socket.onopen = () => {
        settled = true;
        resolve(socket);
      };

      socket.onerror = () => {
        if (!settled) {
          settled = true;
          this.emitSession({
            connecting: false,
            connected: false,
            error: 'Could not connect to multiplayer server.',
          });
          reject(new Error('WebSocket connection failed'));
        }
      };

      socket.onclose = () => {
        const wasConnected = this.session.connected;
        this.ws = null;
        this.emitSession({
          connected: false,
          connecting: false,
          serverCode: null,
          localPlayerId: null,
          players: [],
        });
        if (wasConnected) {
          this.callbacks.onServerLeft();
        }
      };

      socket.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        this.handleServerMessage(msg);
      };
    });
  }

  private handleServerMessage(msg: Record<string, unknown>): void {
    const type = msg.type;

    if (type === 'error') {
      this.emitSession({
        connecting: false,
        error: typeof msg.message === 'string' ? msg.message : 'Server error',
      });
      return;
    }

    if (type === 'server_joined') {
      const serverCode = String(msg.serverCode ?? '');
      const playerId = String(msg.playerId ?? '');
      const playerName = String(msg.playerName ?? this.session.localPlayerName);
      const players = Array.isArray(msg.players) ? (msg.players as RemotePlayerState[]) : [];
      const vessels = Array.isArray(msg.vessels) ? (msg.vessels as NetworkVesselState[]) : [];
      const builtPieces = Array.isArray(msg.builtPieces) ? (msg.builtPieces as PlacedBuildPiece[]) : [];
      const chatHistory = Array.isArray(msg.chatHistory) ? (msg.chatHistory as ChatMessage[]) : [];

      this.emitSession({
        connected: true,
        connecting: false,
        serverCode,
        localPlayerId: playerId,
        localPlayerName: playerName,
        players,
        error: null,
      });

      this.callbacks.onServerJoinedSnapshot({
        serverCode,
        playerId,
        players,
        vessels,
        builtPieces,
        chatHistory,
      });
      return;
    }

    if (type === 'server_left') {
      this.emitSession({
        connected: false,
        connecting: false,
        serverCode: null,
        localPlayerId: null,
        players: [],
        error: null,
      });
      this.callbacks.onServerLeft();
      return;
    }

    if (type === 'player:joined') {
      const player = msg.player as RemotePlayerState;
      if (player && player.id) {
        const nextPlayers = this.session.players.some((p) => p.id === player.id)
          ? this.session.players.map((p) => (p.id === player.id ? player : p))
          : [...this.session.players, player];
        this.emitSession({ players: nextPlayers });
        this.callbacks.onPlayerJoined(player);
      }
      if (msg.systemMessage) {
        this.callbacks.onChatMessage(msg.systemMessage as ChatMessage);
      }
      return;
    }

    if (type === 'player:moved') {
      const player = msg.player as RemotePlayerState;
      if (player && player.id) {
        const nextPlayers = this.session.players.some((p) => p.id === player.id)
          ? this.session.players.map((p) => (p.id === player.id ? player : p))
          : [...this.session.players, player];
        this.emitSession({ players: nextPlayers });
        this.callbacks.onPlayerMoved(player);
      }
      return;
    }

    if (type === 'player:left') {
      const playerId = String(msg.playerId ?? '');
      this.emitSession({
        players: this.session.players.filter((p) => p.id !== playerId),
      });
      this.callbacks.onPlayerLeft(playerId);
      if (msg.systemMessage) {
        this.callbacks.onChatMessage(msg.systemMessage as ChatMessage);
      }
      return;
    }

    if (type === 'chat:message') {
      if (msg.message) {
        this.callbacks.onChatMessage(msg.message as ChatMessage);
      }
      return;
    }

    if (type === 'vessel:spawned' && msg.vessel) {
      this.callbacks.onVesselSpawned(msg.vessel as NetworkVesselState);
      return;
    }

    if (type === 'vessel:updated' && msg.vessel) {
      this.callbacks.onVesselUpdated(msg.vessel as NetworkVesselState);
      return;
    }

    if (type === 'vessel:sink_started') {
      this.callbacks.onVesselSinkStarted({
        instanceId: String(msg.instanceId ?? ''),
        awaitingSinkChoice: Boolean(msg.awaitingSinkChoice),
        sinkingStyle: (msg.sinkingStyle as SinkingStyle | null) ?? null,
        sinkCause: String(msg.sinkCause ?? 'Hazard'),
      });
      return;
    }

    if (type === 'vessel:sink_styled') {
      this.callbacks.onVesselSinkStyled(
        String(msg.instanceId ?? ''),
        (msg.style as SinkingStyle) ?? 'port'
      );
      return;
    }

    if (type === 'vessel:removed') {
      this.callbacks.onVesselRemoved(String(msg.instanceId ?? ''));
      return;
    }

    if (type === 'build:placed' && msg.piece) {
      this.callbacks.onBuildPlaced(msg.piece as PlacedBuildPiece);
      return;
    }

    if (type === 'build:removed') {
      this.callbacks.onBuildRemoved(String(msg.pieceId ?? ''));
    }
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public async createServer(
    playerName: string,
    snapshot: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      vessels: NetworkVesselState[];
      builtPieces: PlacedBuildPiece[];
    }
  ): Promise<void> {
    this.emitSession({ localPlayerName: playerName || 'Explorer', error: null });
    const socket = await this.ensureSocket();
    socket.send(
      JSON.stringify({
        type: 'create_server',
        playerName,
        x: snapshot.x,
        y: snapshot.y,
        z: snapshot.z,
        yaw: snapshot.yaw,
        initialVessels: snapshot.vessels,
        initialBuiltPieces: snapshot.builtPieces,
      })
    );
  }

  public async joinServer(
    serverCode: string,
    playerName: string,
    pos: { x: number; y: number; z: number; yaw: number }
  ): Promise<void> {
    this.emitSession({ localPlayerName: playerName || 'Explorer', error: null });
    const socket = await this.ensureSocket();
    socket.send(
      JSON.stringify({
        type: 'join_server',
        serverCode: serverCode.trim().toUpperCase(),
        playerName,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        yaw: pos.yaw,
      })
    );
  }

  public leaveServer(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ type: 'leave_server' });
    }
  }

  public clearError(): void {
    if (this.session.error) {
      this.emitSession({ error: null });
    }
  }

  public sendChat(text: string): void {
    const trimmed = text.trim();
    if (!trimmed || !this.session.connected) return;
    this.send({ type: 'chat:send', text: trimmed });
  }

  public sendPlayerState(state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    activeVesselInstanceId: string | null;
    isSailing: boolean;
  }): void {
    if (!this.session.connected) return;
    this.send({ type: 'player:state', ...state });
  }

  public sendVesselSpawn(vessel: NetworkVesselState): void {
    if (!this.session.connected) return;
    this.send({ type: 'vessel:spawn', vessel });
  }

  public sendVesselUpdate(vessel: {
    instanceId: string;
    x: number;
    z: number;
    yaw: number;
    speed: number;
    hull: number;
  }): void {
    if (!this.session.connected) return;
    this.send({ type: 'vessel:update', ...vessel });
  }

  public sendVesselSinkStart(payload: {
    instanceId: string;
    awaitingSinkChoice: boolean;
    sinkingStyle: SinkingStyle | null;
    sinkCause: string;
  }): void {
    if (!this.session.connected) return;
    this.send({ type: 'vessel:sink_start', ...payload });
  }

  public sendVesselSinkStyle(instanceId: string, style: SinkingStyle): void {
    if (!this.session.connected) return;
    this.send({ type: 'vessel:sink_style', instanceId, style });
  }

  public sendVesselRemove(instanceId: string): void {
    if (!this.session.connected) return;
    this.send({ type: 'vessel:remove', instanceId });
  }

  public sendBuildPlace(piece: PlacedBuildPiece): void {
    if (!this.session.connected) return;
    this.send({ type: 'build:place', piece });
  }

  public sendBuildRemove(pieceId: string): void {
    if (!this.session.connected) return;
    this.send({ type: 'build:remove', pieceId });
  }

  public dispose(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}

export function toNetworkVesselState(
  instanceId: string,
  specId: VesselId,
  ownerId: string,
  x: number,
  z: number,
  yaw: number,
  speed: number,
  hull: number,
  sinking: boolean,
  sinkingStyle: SinkingStyle | null,
  awaitingSinkChoice: boolean,
  sinkCause: string
): NetworkVesselState {
  return {
    instanceId,
    specId,
    ownerId,
    x,
    z,
    yaw,
    speed,
    hull,
    sinking,
    sinkingStyle,
    awaitingSinkChoice,
    sinkCause,
  };
}
