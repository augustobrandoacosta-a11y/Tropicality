import React from 'react';
import { Anchor, Compass, Hammer, Monitor, Smartphone } from 'lucide-react';
import { ControlMode } from '../types/game';

interface ModeSelectScreenProps {
  onSelectMode: (mode: ControlMode) => void;
}

export const ModeSelectScreen: React.FC<ModeSelectScreenProps> = ({ onSelectMode }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 pointer-events-auto bg-slate-950/45">
      <div className="w-full max-w-2xl rounded-2xl bg-[#fbf9f4]/96 border border-white/60 shadow-2xl p-6 sm:p-8 text-slate-900">
        <div className="flex flex-col gap-2 mb-6">
          <div className="text-xs font-medium tracking-wide text-teal-800">
            Archipelago Explorer · 5 Named Islands · Coastal Builder
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 text-balance">
            Tropicality! 🌴
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
            Sail across turquoise waters from Island Braneyio to Eagerilio, SouthHaven Park, Coralis Cay, and Suncrest Harbor—and build island houses with timber planks, walls, and thatched roofs.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <button
            type="button"
            onClick={() => onSelectMode('computer')}
            className="group flex flex-col items-start text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-teal-600 hover:bg-teal-50/40 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            <div className="flex items-center justify-between w-full mb-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-slate-900 text-white">
                <Monitor className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-teal-700 group-hover:translate-x-0.5 transition-transform">
                Play Desktop →
              </span>
            </div>
            <div className="font-display text-lg font-bold text-slate-950 mb-1">
              Computer Mode
            </div>
            <div className="text-xs text-slate-600 leading-relaxed">
              WASD to move · Tap S to spawn ships · B to build houses · E to board · Drag to look
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('mobile')}
            className="group flex flex-col items-start text-left p-5 rounded-xl bg-white border border-slate-200 hover:border-teal-600 hover:bg-teal-50/40 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            <div className="flex items-center justify-between w-full mb-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-teal-700 text-white">
                <Smartphone className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-teal-700 group-hover:translate-x-0.5 transition-transform">
                Play Touch →
              </span>
            </div>
            <div className="font-display text-lg font-bold text-slate-950 mb-1">
              Mobile Mode
            </div>
            <div className="text-xs text-slate-600 leading-relaxed">
              On-screen Joystick · Spawn Ship button · Build button for planks &amp; walls · Swipe to look
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-4 border-t border-slate-200/80 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-teal-700" />
            5 Unique Islands
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Anchor className="w-3.5 h-3.5 text-teal-700" />
            Boats &amp; Brigantine Ships
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Hammer className="w-3.5 h-3.5 text-teal-700" />
            Modular House Building
          </span>
        </div>
      </div>
    </div>
  );
};
