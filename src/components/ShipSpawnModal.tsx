import React from 'react';
import { Anchor, Ship, X } from 'lucide-react';
import { VESSEL_CATALOG, VesselId } from '../types/game';

interface ShipSpawnModalProps {
  onSpawn: (vesselId: VesselId) => void;
  onClose: () => void;
}

export const ShipSpawnModal: React.FC<ShipSpawnModalProps> = ({ onSpawn, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/60 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[84vh] flex flex-col rounded-2xl bg-[#fbf9f4] border border-slate-200 shadow-2xl text-slate-900 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Ship className="w-5 h-5 text-sky-700" />
            <div>
              <h2 className="font-display text-xl font-bold text-slate-950 leading-tight">
                Select a Ship to Spawn
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                From the 2m Boatania dinghy up to the 1,200km THE FREEDOM SHIP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ship List"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto divide-y divide-slate-200/80 px-5 py-2">
          {VESSEL_CATALOG.map((vessel, index) => {
            const isFreedomShip = vessel.id === 'freedom_ship';
            const isSupremeTier = index >= 10 && !isFreedomShip;
            const isMegaFlagship = index >= 6 && !isSupremeTier && !isFreedomShip;
            return (
              <div
                key={vessel.id}
                className={`py-3.5 flex items-center justify-between gap-4 ${
                  isFreedomShip ? 'bg-amber-50/70 -mx-5 px-5 rounded-xl border border-amber-200/80 my-1' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-slate-400">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="font-display font-bold text-base text-slate-950 truncate">
                      {vessel.name}
                    </span>
                    <span className="font-mono-tabular text-xs font-semibold text-sky-700 whitespace-nowrap">
                      · {vessel.lengthLabel}
                    </span>
                    {vessel.hullRegenPerSec ? (
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                        Self-Repair
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 pl-6">
                    {vessel.category} · {vessel.maxHull} HP · Top {Math.round(vessel.maxSpeed * 1.1)} kn · Sinks {Math.round(vessel.sinkDurationSec)}s
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSpawn(vessel.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isFreedomShip
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                      : isSupremeTier
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : isMegaFlagship
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          : 'bg-slate-900 hover:bg-sky-700 text-white'
                  }`}
                >
                  <Anchor className="w-3.5 h-3.5" />
                  Spawn
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
