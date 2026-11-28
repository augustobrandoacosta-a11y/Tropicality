import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatPanel } from './components/ChatPanel';
import { GameHud } from './components/GameHud';
import { IslandCompassModal } from './components/IslandCompassModal';
import { ModeSelectScreen } from './components/ModeSelectScreen';
import { MultiplayerModal } from './components/MultiplayerModal';
import { ShipSpawnModal } from './components/ShipSpawnModal';
import { SinkingChoiceModal } from './components/SinkingChoiceModal';
import { MultiplayerClient } from './services/multiplayerClient';
import {
  BuildPieceType,
  ChatMessage,
  ControlMode,
  GameHudState,
  MultiplayerSessionState,
  SinkingStyle,
  VesselId,
} from './types/game';
import { ISLANDS } from './world/islands';
import { TropicalEngine } from './world/TropicalEngine';

const INITIAL_HUD: GameHudState = {
  currentLocationName: 'Island Braneyio',
  currentIslandId: 'braneyio',
  discoveredIslandIds: ['braneyio'],
  isSailing: false,
  activeVesselId: null,
  activeVesselName: null,
  activeVesselLength: null,
  nearbyVesselName: null,
  nearbyVesselLength: null,
  isBuildMode: false,
  selectedBuildPiece: 'planks',
  buildRotationDeg: 0,
  canRemoveTarget: false,
  builtCount: 0,
  shipCount: 1,
  headingDeg: 0,
  speedKnots: 0,
  hullPercent: 100,
  playerX: -4,
  playerZ: 14,
  soundEnabled: true,
  islandDistances: ISLANDS.map((isl) => ({
    island: isl,
    distance: 0,
    bearingDeg: 0,
    discovered: isl.id === 'braneyio',
  })),
  toastMessage: null,
  discoveryBanner: null,
  pendingSinkingChoice: null,
  activeEvent: null,
};

const INITIAL_MP: MultiplayerSessionState = {
  connected: false,
  connecting: false,
  serverCode: null,
  localPlayerId: null,
  localPlayerName: 'Captain',
  players: [],
  error: null,
};

function isTypingInFormField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<TropicalEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);

  const [mode, setMode] = useState<ControlMode | null>(null);
  const modeRef = useRef<ControlMode | null>(null);
  const [hud, setHud] = useState<GameHudState>(INITIAL_HUD);
  const pendingChoiceRef = useRef(hud.pendingSinkingChoice);
  pendingChoiceRef.current = hud.pendingSinkingChoice;
  const [chartOpen, setChartOpen] = useState(false);
  const [shipMenuOpen, setShipMenuOpen] = useState(false);

  // Multiplayer & Live Chat State
  const [mpSession, setMpSession] = useState<MultiplayerSessionState>(INITIAL_MP);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const chatOpenRef = useRef(false);
  chatOpenRef.current = chatOpen;
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Input tracking refs
  const keysRef = useRef<Record<string, boolean>>({});
  const sKeyDownTimeRef = useRef<number | null>(null);
  const sHoldActiveRef = useRef<boolean>(false);
  const joystickRef = useRef({ x: 0, y: 0 });

  const dragPointerRef = useRef<{
    id: number;
    lastX: number;
    lastY: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const syncMovementInput = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const k = keysRef.current;
    let mx = 0;
    let my = 0;

    if (modeRef.current === 'computer') {
      if (k['KeyA'] || k['ArrowLeft']) mx -= 1;
      if (k['KeyD'] || k['ArrowRight']) mx += 1;
      if (k['KeyW'] || k['ArrowUp']) my += 1;
      if (k['ArrowDown'] || sHoldActiveRef.current) my -= 1;
    }

    mx = Math.max(-1, Math.min(1, mx + joystickRef.current.x));
    my = Math.max(-1, Math.min(1, my + joystickRef.current.y));

    engine.setInput({ moveX: mx, moveY: my });
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new TropicalEngine(container, (nextHud) => {
      setHud(nextHud);
    });
    engineRef.current = engine;

    const mpClient = new MultiplayerClient({
      onSessionChange: (session) => {
        setMpSession(session);
      },
      onChatMessage: (msg) => {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev.slice(-59), msg];
        });
        if (!chatOpenRef.current) {
          setUnreadChatCount((c) => c + 1);
        }
      },
      onServerJoinedSnapshot: (payload) => {
        setJoinModalOpen(false);
        setChatOpen(true);
        setUnreadChatCount(0);
        setChatMessages(payload.chatHistory);

        engine.setMultiplayerBridge(
          {
            onLocalPlayerState: (s) => mpClient.sendPlayerState(s),
            onLocalVesselSpawn: (v) => mpClient.sendVesselSpawn(v),
            onLocalVesselUpdate: (v) => mpClient.sendVesselUpdate(v),
            onLocalVesselSinkStart: (p) => mpClient.sendVesselSinkStart(p),
            onLocalVesselSinkStyle: (id, style) => mpClient.sendVesselSinkStyle(id, style),
            onLocalVesselRemove: (id) => mpClient.sendVesselRemove(id),
            onLocalBuildPlace: (piece) => mpClient.sendBuildPlace(piece),
            onLocalBuildRemove: (pieceId) => mpClient.sendBuildRemove(pieceId),
          },
          payload.playerId
        );
        engine.applyServerJoinSnapshot(payload);
      },
      onServerLeft: () => {
        engine.setMultiplayerBridge(null);
        engine.clearMultiplayerRemotePlayers();
      },
      onPlayerJoined: (player) => engine.upsertRemotePlayer(player),
      onPlayerMoved: (player) => engine.upsertRemotePlayer(player),
      onPlayerLeft: (playerId) => engine.removeRemotePlayer(playerId),
      onVesselSpawned: (vessel) => engine.applyRemoteVesselSpawn(vessel),
      onVesselUpdated: (vessel) => engine.applyRemoteVesselUpdate(vessel),
      onVesselSinkStarted: (payload) => engine.applyRemoteVesselSinkStart(payload),
      onVesselSinkStyled: (id, style) => engine.applyRemoteVesselSinkStyle(id, style),
      onVesselRemoved: (id) => engine.applyRemoteVesselRemove(id),
      onBuildPlaced: (piece) => engine.applyRemoteBuildPlace(piece),
      onBuildRemoved: (pieceId) => engine.applyRemoteBuildRemove(pieceId),
    });
    mpClientRef.current = mpClient;

    return () => {
      mpClient.dispose();
      mpClientRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (sKeyDownTimeRef.current !== null && !sHoldActiveRef.current) {
        if (performance.now() - sKeyDownTimeRef.current >= 240) {
          sHoldActiveRef.current = true;
          syncMovementInput();
        }
      }
    }, 40);
    return () => window.clearInterval(interval);
  }, [syncMovementInput]);

  useEffect(() => {
    const pieceMap: Record<string, BuildPieceType> = {
      Digit1: 'planks',
      Digit2: 'wall',
      Digit3: 'window',
      Digit4: 'door',
      Digit5: 'roof',
      Digit6: 'pillar',
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (modeRef.current !== 'computer') return;
      if (isTypingInFormField(e.target)) return;
      const engine = engineRef.current;
      if (!engine) return;

      if (e.code === 'Escape') {
        setShipMenuOpen(false);
        setChartOpen(false);
        setJoinModalOpen(false);
        return;
      }

      if (e.code === 'KeyT' && !e.repeat) {
        e.preventDefault();
        setChatOpen((prev) => {
          const next = !prev;
          if (next) setUnreadChatCount(0);
          return next;
        });
        return;
      }

      if (e.code === 'KeyS') {
        if (!e.repeat && sKeyDownTimeRef.current === null) {
          sKeyDownTimeRef.current = performance.now();
          sHoldActiveRef.current = false;
        }
        return;
      }

      if (!e.repeat) {
        if (e.code === 'KeyB') {
          engine.toggleBuildMode();
          return;
        }
        if (e.code === 'KeyE') {
          engine.toggleBoardVessel();
          return;
        }
        if (e.code === 'KeyR') {
          engine.rotateBuildPiece();
          return;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          engine.jump();
          return;
        }
        if (e.code === 'Enter') {
          engine.placeBuildPiece();
          return;
        }
        if (e.code === 'KeyX' || e.code === 'Backspace' || e.code === 'Delete') {
          engine.removeTargetBuildPiece();
          return;
        }
        if (pendingChoiceRef.current) {
          const styleMap: Record<string, SinkingStyle> = {
            Digit1: 'split',
            Digit2: 'port',
            Digit3: 'starboard',
            Digit4: 'bow',
            Digit5: 'stern',
          };
          const chosenStyle = styleMap[e.code];
          if (chosenStyle) {
            engine.selectSinkingStyle(pendingChoiceRef.current.vesselInstanceId, chosenStyle);
            return;
          }
        }
        if (pieceMap[e.code]) {
          engine.setSelectedBuildPiece(pieceMap[e.code]);
          return;
        }
      }

      keysRef.current[e.code] = true;
      syncMovementInput();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isTypingInFormField(e.target)) {
        keysRef.current[e.code] = false;
        return;
      }
      if (e.code === 'KeyS') {
        const downAt = sKeyDownTimeRef.current;
        const wasHold = sHoldActiveRef.current;
        sKeyDownTimeRef.current = null;
        sHoldActiveRef.current = false;
        syncMovementInput();

        // Quick tap of S opens the Ship List modal
        if (modeRef.current === 'computer' && downAt !== null && !wasHold) {
          setShipMenuOpen((prev) => !prev);
        }
        return;
      }

      keysRef.current[e.code] = false;
      syncMovementInput();
    };

    const onBlur = () => {
      keysRef.current = {};
      sKeyDownTimeRef.current = null;
      sHoldActiveRef.current = false;
      joystickRef.current = { x: 0, y: 0 };
      syncMovementInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [syncMovementInput]);

  const handleSelectMode = (chosen: ControlMode) => {
    modeRef.current = chosen;
    setMode(chosen);
    engineRef.current?.setPreviewMode(false);
  };

  const handleSwitchMode = (nextMode: ControlMode) => {
    modeRef.current = nextMode;
    setMode(nextMode);
    keysRef.current = {};
    joystickRef.current = { x: 0, y: 0 };
    syncMovementInput();
  };

  const handleJoystickMove = useCallback(
    (x: number, y: number) => {
      joystickRef.current = { x, y };
      syncMovementInput();
    },
    [syncMovementInput]
  );

  const handleSpawnShip = (vesselId: VesselId) => {
    engineRef.current?.spawnShip(vesselId);
    setShipMenuOpen(false);
  };

  const handleMakeServer = (customName?: string) => {
    const engine = engineRef.current;
    const mp = mpClientRef.current;
    if (!engine || !mp) return;
    const snapshot = engine.getRoomSnapshot();
    const chosenName = customName || mpSession.localPlayerName || 'Captain';
    void mp.createServer(chosenName, snapshot).catch(() => {});
  };

  const handleJoinServer = (serverCode: string, playerName: string) => {
    const engine = engineRef.current;
    const mp = mpClientRef.current;
    if (!engine || !mp) return;
    const snapshot = engine.getRoomSnapshot();
    void mp
      .joinServer(serverCode, playerName, {
        x: snapshot.x,
        y: snapshot.y,
        z: snapshot.z,
        yaw: snapshot.yaw,
      })
      .catch(() => {});
  };

  const handleLeaveServer = () => {
    mpClientRef.current?.leaveServer();
    setChatMessages([]);
    setUnreadChatCount(0);
  };

  const handleToggleChat = () => {
    setChatOpen((prev) => {
      const next = !prev;
      if (next) setUnreadChatCount(0);
      return next;
    });
  };

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={mountRef}
        onContextMenu={(e) => {
          e.preventDefault();
          if (hud.isBuildMode) {
            engineRef.current?.removeTargetBuildPiece();
          }
        }}
        onPointerDown={(e) => {
          if (!modeRef.current) return;
          if (e.button === 2) return;
          dragPointerRef.current = {
            id: e.pointerId,
            lastX: e.clientX,
            lastY: e.clientY,
            startX: e.clientX,
            startY: e.clientY,
            moved: false,
          };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          engineRef.current?.updatePointerNdc(e.clientX, e.clientY);
          const drag = dragPointerRef.current;
          if (!drag || drag.id !== e.pointerId) return;

          const dx = e.clientX - drag.lastX;
          const dy = e.clientY - drag.lastY;
          if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) {
            drag.moved = true;
          }
          drag.lastX = e.clientX;
          drag.lastY = e.clientY;

          engineRef.current?.setInput({
            cameraYawDelta: dx * 0.0055,
            cameraPitchDelta: dy * 0.0045,
          });
        }}
        onPointerUp={(e) => {
          const drag = dragPointerRef.current;
          if (!drag || drag.id !== e.pointerId) return;
          const wasClick = !drag.moved;
          dragPointerRef.current = null;

          if (wasClick && modeRef.current === 'computer' && hud.isBuildMode) {
            engineRef.current?.placeBuildPiece();
          }
        }}
        onPointerCancel={() => {
          dragPointerRef.current = null;
        }}
        className="fixed inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />

      {mode === null && <ModeSelectScreen onSelectMode={handleSelectMode} />}

      {mode !== null && (
        <>
          <GameHud
            mode={mode}
            hud={hud}
            multiplayer={mpSession}
            onSwitchMode={handleSwitchMode}
            onJoystickMove={handleJoystickMove}
            onOpenShipMenu={() => setShipMenuOpen(true)}
            onToggleBoard={() => engineRef.current?.toggleBoardVessel()}
            onToggleBuild={() => engineRef.current?.toggleBuildMode()}
            onSelectBuildPiece={(p: BuildPieceType) => engineRef.current?.setSelectedBuildPiece(p)}
            onRotatePiece={() => engineRef.current?.rotateBuildPiece()}
            onPlacePiece={() => engineRef.current?.placeBuildPiece()}
            onRemovePiece={() => engineRef.current?.removeTargetBuildPiece()}
            onJump={() => engineRef.current?.jump()}
            onToggleSound={() => engineRef.current?.toggleSound()}
            onOpenChart={() => setChartOpen(true)}
            onMakeServer={() => handleMakeServer()}
            onOpenJoinServer={() => {
              mpClientRef.current?.clearError();
              setJoinModalOpen(true);
            }}
            onLeaveServer={handleLeaveServer}
          />

          <ChatPanel
            mode={mode}
            connected={mpSession.connected}
            serverCode={mpSession.serverCode}
            playerCount={mpSession.players.length}
            messages={chatMessages}
            isOpen={chatOpen}
            unreadCount={unreadChatCount}
            onToggleOpen={handleToggleChat}
            onSendMessage={(text) => mpClientRef.current?.sendChat(text)}
            onMakeServer={() => handleMakeServer()}
            onOpenJoinModal={() => {
              mpClientRef.current?.clearError();
              setJoinModalOpen(true);
            }}
          />
        </>
      )}

      {joinModalOpen && (
        <MultiplayerModal
          initialName={mpSession.localPlayerName}
          connecting={mpSession.connecting}
          error={mpSession.error}
          onJoinServer={handleJoinServer}
          onCreateServer={(name) => handleMakeServer(name)}
          onClose={() => setJoinModalOpen(false)}
        />
      )}

      {shipMenuOpen && (
        <ShipSpawnModal
          onSpawn={handleSpawnShip}
          onClose={() => setShipMenuOpen(false)}
        />
      )}

      {chartOpen && (
        <IslandCompassModal
          islands={hud.islandDistances}
          currentIslandId={hud.currentIslandId}
          onPointToIsland={(id) => engineRef.current?.focusIslandHeading(id)}
          onClose={() => setChartOpen(false)}
        />
      )}

      {hud.pendingSinkingChoice && (
        <SinkingChoiceModal
          choice={hud.pendingSinkingChoice}
          onSelect={(id, style) => engineRef.current?.selectSinkingStyle(id, style)}
        />
      )}
    </div>
  );
}
