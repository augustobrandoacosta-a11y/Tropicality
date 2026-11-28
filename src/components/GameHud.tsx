import React, { useState } from 'react';
import {
  Anchor,
  Check,
  ChevronDown,
  ChevronUp,
  CloudLightning,
  Compass,
  Copy,
  Hammer,
  LogIn,
  LogOut,
  Monitor,
  RotateCw,
  Server,
  Ship,
  Smartphone,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import { BuildPieceType, ControlMode, GameHudState, MultiplayerSessionState } from '../types/game';
import { VirtualJoystick } from './VirtualJoystick';

interface GameHudProps {
  mode: ControlMode;
  hud: GameHudState;
  multiplayer: MultiplayerSessionState;
  onSwitchMode: (mode: ControlMode) => void;
  onJoystickMove: (x: number, y: number) => void;
  onOpenShipMenu: () => void;
  onToggleBoard: () => void;
  onToggleBuild: () => void;
  onSelectBuildPiece: (piece: BuildPieceType) => void;
  onRotatePiece: () => void;
  onPlacePiece: () => void;
  onRemovePiece: () => void;
  onJump: () => void;
  onToggleSound: () => void;
  onOpenChart: () => void;
  onMakeServer: () => void;
  onOpenJoinServer: () => void;
  onLeaveServer: () => void;
}

const BUILD_PIECES: Array<{ id: BuildPieceType; label: string; keyHint: string }> = [
  { id: 'planks', label: 'Planks', keyHint: '1' },
  { id: 'wall', label: 'Wall', keyHint: '2' },
  { id: 'window', label: 'Window', keyHint: '3' },
  { id: 'door', label: 'Door', keyHint: '4' },
  { id: 'roof', label: 'Roof', keyHint: '5' },
  { id: 'pillar', label: 'Stilt', keyHint: '6' },
];

export const GameHud: React.FC<GameHudProps> = ({
  mode,
  hud,
  multiplayer,
  onSwitchMode,
  onJoystickMove,
  onOpenShipMenu,
  onToggleBoard,
  onToggleBuild,
  onSelectBuildPiece,
  onRotatePiece,
  onPlacePiece,
  onRemovePiece,
  onJump,
  onToggleSound,
  onOpenChart,
  onMakeServer,
  onOpenJoinServer,
  onLeaveServer,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyCode = async () => {
    if (!multiplayer.serverCode) return;
    try {
      await navigator.clipboard.writeText(multiplayer.serverCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard permission denial
    }
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-2.5 p-3 sm:p-4">
        <div className="pointer-events-auto rounded-xl bg-slate-950/82 border border-white/15 px-3.5 py-2.5 text-white shadow-lg max-w-[64vw]">
          <div className="font-display font-bold text-sm sm:text-base leading-tight truncate">
            {hud.currentLocationName}
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-300 mt-0.5 font-mono-tabular whitespace-nowrap">
            <span>{hud.discoveredIslandIds.length}/5 Islands</span>
            <span aria-hidden="true">·</span>
            <span>HDG {hud.headingDeg}°</span>
            {hud.isSailing && hud.activeVesselName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-sky-300 truncate max-w-[160px]">
                  {hud.activeVesselName} ({hud.activeVesselLength}) · {hud.speedKnots} kn
                </span>
                <span aria-hidden="true">·</span>
                <span className={hud.hullPercent <= 50 ? 'text-rose-400 font-semibold' : 'text-emerald-300'}>
                  Hull {hud.hullPercent}%
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center/Top Multiplayer Server Code Banner */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {multiplayer.connected && multiplayer.serverCode ? (
            <div className="inline-flex items-center gap-2 h-10 px-3 rounded-xl bg-emerald-950/92 border border-emerald-400/45 text-white shadow-lg">
              <Users className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="text-[11px] font-medium text-emerald-200 hidden sm:inline">Server Code:</span>
              <span className="font-mono-tabular text-sm font-extrabold tracking-widest text-amber-300">
                {multiplayer.serverCode}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                title="Copy Server Code"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/12 hover:bg-white/22 text-[11px] font-semibold cursor-pointer"
              >
                {copiedCode ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                <span className="hidden md:inline">{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
              <span className="text-xs font-mono-tabular text-emerald-200 border-l border-white/15 pl-2">
                {multiplayer.players.length} Online
              </span>
              <button
                type="button"
                onClick={onLeaveServer}
                title="Leave Server"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-500/80 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span className="hidden sm:inline">Leave</span>
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={multiplayer.connecting}
                onClick={onMakeServer}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 border border-emerald-300/30 text-white text-xs font-bold shadow-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Server className="w-4 h-4" />
                <span>{multiplayer.connecting ? 'Creating...' : 'Make Server'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenJoinServer}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 border border-sky-300/30 text-white text-xs font-bold shadow-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>Join Server</span>
              </button>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenChart}
            className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-slate-950/82 border border-white/15 text-white text-xs font-medium hover:bg-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Compass className="w-4 h-4 text-teal-400" />
            <span className="hidden sm:inline">Islands</span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchMode(mode === 'computer' ? 'mobile' : 'computer')}
            title={mode === 'computer' ? 'Switch to Mobile Controls' : 'Switch to Computer Controls'}
            className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-slate-950/82 border border-white/15 text-white text-xs font-medium hover:bg-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {mode === 'computer' ? (
              <>
                <Monitor className="w-4 h-4 text-sky-400" />
                <span className="hidden sm:inline">Computer</span>
              </>
            ) : (
              <>
                <Smartphone className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">Mobile</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={hud.soundEnabled ? 'Mute music and sound' : 'Enable music and sound'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-950/82 border border-white/15 text-white hover:bg-slate-900 transition-colors cursor-pointer shrink-0"
          >
            {hud.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
        </div>
      </div>

      {/* Discovery Banner, Active Weather Event Alert & Toast Notifications */}
      <div className="fixed top-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none px-4 w-full max-w-md">
        {hud.activeEvent && (
          <div
            className={`w-full rounded-xl border px-4 py-2.5 text-white shadow-xl flex items-center justify-between gap-3 ${
              hud.activeEvent.type === 'tsunami'
                ? 'bg-cyan-950/92 border-cyan-400/50'
                : hud.activeEvent.type === 'tornado'
                  ? 'bg-rose-950/92 border-rose-400/50'
                  : 'bg-slate-900/92 border-amber-400/50'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {hud.activeEvent.type === 'tsunami' ? (
                <Waves className="w-5 h-5 text-cyan-300 shrink-0" />
              ) : hud.activeEvent.type === 'tornado' ? (
                <Wind className="w-5 h-5 text-rose-300 shrink-0" />
              ) : (
                <CloudLightning className="w-5 h-5 text-amber-300 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-display text-sm font-bold leading-tight truncate">
                  {hud.activeEvent.title}
                </div>
                <div className="text-[11px] text-slate-200 truncate">{hud.activeEvent.subtitle}</div>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded bg-black/35 text-white shrink-0">
              {hud.activeEvent.secondsLeft}s
            </span>
          </div>
        )}

        {hud.discoveryBanner && (
          <div className="rounded-xl bg-slate-950/88 border border-amber-300/40 px-5 py-2.5 text-center text-white shadow-xl">
            <div className="font-display text-lg font-bold text-amber-300">
              {hud.discoveryBanner.name}
            </div>
            <div className="text-xs text-slate-200 mt-0.5">{hud.discoveryBanner.subtitle}</div>
          </div>
        )}

        {hud.toastMessage && (
          <div className="rounded-lg bg-slate-950/88 border border-white/15 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg text-center">
            {hud.toastMessage}
          </div>
        )}
      </div>

      {/* Subtle First-Person Center Reticle */}
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
        {hud.isBuildMode ? (
          <div className="w-3.5 h-3.5 rounded-full border-2 border-white/90 bg-teal-400/70 shadow" />
        ) : (
          <div className="w-1.5 h-1.5 rounded-full bg-white/60 shadow" />
        )}
      </div>

      {/* COMPUTER MODE: Collapsible Bottom Dock */}
      {mode === 'computer' && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none max-w-[94vw]">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="pointer-events-auto mb-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-950/80 border border-white/15 text-[11px] font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Show Controls
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Hide Controls
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="pointer-events-auto rounded-2xl bg-slate-950/88 border border-white/15 px-3.5 py-2.5 text-white shadow-2xl flex flex-col gap-2.5">
              {hud.isBuildMode && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pb-2 border-b border-white/10">
                  {BUILD_PIECES.map((piece) => {
                    const active = hud.selectedBuildPiece === piece.id;
                    return (
                      <button
                        key={piece.id}
                        type="button"
                        onClick={() => onSelectBuildPiece(piece.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-teal-500 text-slate-950 font-semibold'
                            : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        [{piece.keyHint}] {piece.label}
                      </button>
                    );
                  })}

                  <div className="h-5 w-px bg-white/15 mx-1" />

                  <button
                    type="button"
                    onClick={onRotatePiece}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Rotate ({hud.buildRotationDeg}°)
                  </button>

                  <button
                    type="button"
                    onClick={onPlacePiece}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Place (Click/Enter)
                  </button>

                  {hud.canRemoveTarget && (
                    <button
                      type="button"
                      onClick={onRemovePiece}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove (X)
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onOpenShipMenu}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Ship className="w-3.5 h-3.5" />
                  Spawn Ship (S)
                </button>

                <button
                  type="button"
                  onClick={onToggleBuild}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    hud.isBuildMode
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  <Hammer className="w-3.5 h-3.5" />
                  {hud.isBuildMode ? 'Exit Build (B)' : 'Build (B)'}
                </button>

                {(hud.isSailing || hud.nearbyVesselName) && (
                  <button
                    type="button"
                    onClick={onToggleBoard}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Anchor className="w-3.5 h-3.5" />
                    {hud.isSailing
                      ? `Leave ${hud.activeVesselName ?? 'Ship'} (E)`
                      : `Board ${hud.nearbyVesselName} (${hud.nearbyVesselLength}) (E)`}
                  </button>
                )}

                <span className="hidden md:inline text-[11px] text-slate-300 pl-2 border-l border-white/15 whitespace-nowrap">
                  WASD Move · Space Jump · Drag Look · S Ships · B Build · E Helm · T Chat
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MOBILE MODE: Virtual Joystick (Left) + Spawn Ship & Build Controls (Right) */}
      {mode === 'mobile' && (
        <>
          <div className="fixed bottom-5 left-5 pointer-events-auto">
            <VirtualJoystick onChange={onJoystickMove} />
          </div>

          <div className="fixed bottom-5 right-4 flex flex-col items-end gap-2.5 pointer-events-none max-w-[60vw]">
            {hud.isBuildMode && (
              <div className="pointer-events-auto rounded-2xl bg-slate-950/90 border border-white/15 p-2 flex flex-col gap-2 shadow-2xl">
                <div className="flex flex-wrap justify-end gap-1.5">
                  {BUILD_PIECES.map((piece) => {
                    const active = hud.selectedBuildPiece === piece.id;
                    return (
                      <button
                        key={piece.id}
                        type="button"
                        onClick={() => onSelectBuildPiece(piece.id)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                          active ? 'bg-teal-500 text-slate-950' : 'bg-white/12 text-white'
                        }`}
                      >
                        {piece.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={onRotatePiece}
                    className="min-h-[44px] inline-flex items-center gap-1 px-3 rounded-lg bg-white/15 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <RotateCw className="w-4 h-4" />
                    Rotate
                  </button>
                  {hud.canRemoveTarget && (
                    <button
                      type="button"
                      onClick={onRemovePiece}
                      className="min-h-[44px] inline-flex items-center gap-1 px-3 rounded-lg bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-4 h-4" />
                      Remove
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onPlacePiece}
                    className="min-h-[44px] px-4 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Place Piece
                  </button>
                </div>
              </div>
            )}

            <div className="pointer-events-auto flex flex-col items-end gap-2">
              {(hud.isSailing || hud.nearbyVesselName) && (
                <button
                  type="button"
                  onClick={onToggleBoard}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold shadow-lg cursor-pointer whitespace-nowrap"
                >
                  <Anchor className="w-4 h-4" />
                  {hud.isSailing
                    ? `Leave ${hud.activeVesselName ?? 'Ship'}`
                    : `Board ${hud.nearbyVesselName}`}
                </button>
              )}

              <div className="flex items-center gap-2">
                {!hud.isSailing && (
                  <button
                    type="button"
                    onClick={onJump}
                    className="min-h-[46px] inline-flex items-center gap-1 px-4 rounded-xl bg-white text-slate-950 text-xs font-bold shadow-lg cursor-pointer whitespace-nowrap"
                  >
                    <ChevronUp className="w-4 h-4" />
                    Jump
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenShipMenu}
                  className="min-h-[46px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold shadow-lg cursor-pointer whitespace-nowrap"
                >
                  <Ship className="w-4 h-4" />
                  Spawn Ship
                </button>

                <button
                  type="button"
                  onClick={onToggleBuild}
                  className={`min-h-[46px] inline-flex items-center gap-1.5 px-4 rounded-xl text-xs font-bold shadow-lg cursor-pointer whitespace-nowrap ${
                    hud.isBuildMode
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-950/88 border border-white/20 text-white'
                  }`}
                >
                  <Hammer className="w-4 h-4" />
                  {hud.isBuildMode ? 'Done' : 'Build'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
