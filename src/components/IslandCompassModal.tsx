import React from 'react';
import { Compass, Navigation, X } from 'lucide-react';
import { IslandDistanceInfo } from '../types/game';

interface IslandCompassModalProps {
  islands: IslandDistanceInfo[];
  currentIslandId: string | null;
  onPointToIsland: (islandId: string) => void;
  onClose: () => void;
}

function cardinalFromDeg(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export const IslandCompassModal: React.FC<IslandCompassModalProps> = ({
  islands,
  currentIslandId,
  onPointToIsland,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/55 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#fbf9f4] border border-slate-200 shadow-2xl p-5 sm:p-6 text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-teal-700" />
            <h2 className="font-display text-xl font-bold text-slate-950">Archipelago Chart</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Archipelago Chart"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="divide-y divide-slate-200/80 mt-2">
          {islands.map(({ island, distance, bearingDeg, discovered }) => {
            const isHere = currentIslandId === island.id;
            return (
              <div
                key={island.id}
                className="py-3.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold text-base text-slate-950 truncate">
                      {island.name}
                    </span>
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      {isHere ? '· Current Island' : discovered ? '· Explored' : '· Uncharted'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 truncate">{island.subtitle}</div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right font-mono-tabular text-xs text-slate-700">
                    <div>{distance}m</div>
                    <div className="text-slate-500">
                      {cardinalFromDeg(bearingDeg)} ({bearingDeg}°)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onPointToIsland(island.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-teal-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Point
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
