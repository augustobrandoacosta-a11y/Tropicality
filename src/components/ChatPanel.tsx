import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, Server, Users, X } from 'lucide-react';
import { ChatMessage, ControlMode } from '../types/game';

interface ChatPanelProps {
  mode: ControlMode;
  connected: boolean;
  serverCode: string | null;
  playerCount: number;
  messages: ChatMessage[];
  isOpen: boolean;
  unreadCount: number;
  onToggleOpen: () => void;
  onSendMessage: (text: string) => void;
  onMakeServer: () => void;
  onOpenJoinModal: () => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  mode,
  connected,
  serverCode,
  playerCount,
  messages,
  isOpen,
  unreadCount,
  onToggleOpen,
  onSendMessage,
  onMakeServer,
  onOpenJoinModal,
}) => {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [isOpen, messages.length]);

  useEffect(() => {
    if (isOpen && mode === 'computer') {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, mode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  const anchorClass = mode === 'mobile' ? 'bottom-44 left-4' : 'bottom-4 left-4';

  if (!isOpen) {
    return (
      <div className={`fixed ${anchorClass} z-30 pointer-events-auto`}>
        <button
          type="button"
          onClick={onToggleOpen}
          className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl bg-slate-950/88 border border-white/15 text-white text-xs font-semibold shadow-xl hover:bg-slate-900 transition-colors cursor-pointer"
        >
          <MessageSquare className="w-4 h-4 text-sky-400" />
          <span>Chat{mode === 'computer' ? ' (T)' : ''}</span>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-bold font-mono-tabular">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`fixed ${anchorClass} z-30 pointer-events-auto w-[min(340px,calc(100vw-2rem))] rounded-2xl bg-slate-950/92 border border-white/15 text-white shadow-2xl overflow-hidden flex flex-col`}
    >
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="font-display font-bold text-sm truncate">
            {connected ? `Server Chat · ${serverCode}` : 'Archipelago Chat'}
          </span>
          {connected && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono-tabular font-semibold shrink-0">
              <Users className="w-3 h-3" />
              {playerCount}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Minimize Chat"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!connected ? (
        <div className="p-3.5 space-y-2.5">
          <p className="text-xs text-slate-300 leading-relaxed">
            Make a server to get a Server Code at the top, or join a friend&apos;s server to chat and explore together in real time.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onMakeServer}
              className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <Server className="w-3.5 h-3.5" />
              Make Server
            </button>
            <button
              type="button"
              onClick={onOpenJoinModal}
              className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              Join Server
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            ref={listRef}
            className="h-44 overflow-y-auto px-3.5 py-2.5 space-y-2 text-xs"
          >
            {messages.length === 0 ? (
              <div className="text-slate-400 italic py-4 text-center">
                No messages yet — say ahoy!
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className="leading-snug break-words">
                  {msg.isSystem ? (
                    <span className="text-amber-300/95 font-medium">{msg.text}</span>
                  ) : (
                    <>
                      <span className="font-bold mr-1.5" style={{ color: msg.senderColor }}>
                        {msg.senderName}:
                      </span>
                      <span className="text-slate-100">{msg.text}</span>
                    </>
                  )}
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-1.5 p-2 border-t border-white/10 bg-black/25">
            <input
              ref={inputRef}
              type="text"
              maxLength={240}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  inputRef.current?.blur();
                  onToggleOpen();
                }
              }}
              placeholder="Message players..."
              className="flex-1 h-9 px-3 rounded-lg bg-white/10 border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Send chat message"
              className="w-9 h-9 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </>
      )}
    </div>
  );
};
