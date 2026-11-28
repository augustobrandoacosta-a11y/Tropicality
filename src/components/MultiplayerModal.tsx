import React, { useState } from 'react';
import { LogIn, Server, Users, X } from 'lucide-react';

interface MultiplayerModalProps {
  initialName: string;
  connecting: boolean;
  error: string | null;
  onJoinServer: (serverCode: string, playerName: string) => void;
  onCreateServer: (playerName: string) => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  initialName,
  connecting,
  error,
  onJoinServer,
  onCreateServer,
  onClose,
}) => {
  const [serverCode, setServerCode] = useState('');
  const [playerName, setPlayerName] = useState(initialName);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverCode.trim() || connecting) return;
    onJoinServer(serverCode.trim().toUpperCase(), playerName.trim() || 'Sailor');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/65 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#fbf9f4] border border-slate-200 shadow-2xl text-slate-900 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-700" />
            <div>
              <h2 className="font-display text-xl font-bold text-slate-950 leading-tight">
                Join a Multiplayer Server
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Enter a server code from a friend to sail and chat together
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Join Server"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleJoinSubmit} className="p-5 space-y-4">
          <div>
            <label htmlFor="mp-player-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Your Explorer Name
            </label>
            <input
              id="mp-player-name"
              type="text"
              maxLength={20}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Captain"
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-300 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label htmlFor="mp-server-code" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Server Code
            </label>
            <input
              id="mp-server-code"
              type="text"
              maxLength={10}
              autoFocus
              value={serverCode}
              onChange={(e) => setServerCode(e.target.value.toUpperCase())}
              placeholder="e.g. TR7K4P"
              className="w-full h-12 px-3.5 rounded-xl bg-white border border-slate-300 font-mono-tabular text-lg font-bold tracking-widest uppercase text-slate-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={!serverCode.trim() || connecting}
              className="flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-sm font-bold transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {connecting ? 'Joining...' : 'Join Server'}
            </button>

            <button
              type="button"
              disabled={connecting}
              onClick={() => onCreateServer(playerName.trim() || 'Captain')}
              className="h-11 px-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Server className="w-4 h-4 text-emerald-400" />
              Make Server Instead
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
