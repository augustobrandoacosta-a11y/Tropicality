import React from 'react';
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Scissors } from 'lucide-react';
import { PendingSinkingChoice, SinkingStyle } from '../types/game';

interface SinkingChoiceModalProps {
  choice: PendingSinkingChoice;
  onSelect: (vesselInstanceId: string, style: SinkingStyle) => void;
}

export const SinkingChoiceModal: React.FC<SinkingChoiceModalProps> = ({ choice, onSelect }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 pointer-events-auto">
      <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl bg-[#fbf9f4] border border-slate-200 shadow-2xl text-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-rose-50 flex items-start gap-3 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-950 leading-tight">
              Hull Breached!
            </h2>
            <p className="text-xs text-slate-700 mt-0.5">
              <span className="font-semibold">{choice.vesselName}</span> ({choice.vesselLength}) struck{' '}
              <span className="font-semibold text-rose-700">{choice.causeLabel}</span>. Choose how the vessel sinks:
            </p>
          </div>
        </div>

        <div className="p-4 flex flex-col gap-2 overflow-y-auto">
          <button
            type="button"
            onClick={() => onSelect(choice.vesselInstanceId, 'split')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-900 hover:bg-rose-700 text-white transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <Scissors className="w-5 h-5 text-amber-300 shrink-0" />
              <div>
                <div className="font-display font-bold text-sm">Split in Half</div>
                <div className="text-xs text-slate-300">
                  Bow plunges forward while the stern rears skyward
                </div>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-amber-300">1</span>
          </button>

          <button
            type="button"
            onClick={() => onSelect(choice.vesselInstanceId, 'port')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 text-slate-900 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <ArrowLeft className="w-5 h-5 text-sky-700 shrink-0" />
              <div>
                <div className="font-display font-bold text-sm">Port Side (Left)</div>
                <div className="text-xs text-slate-600">
                  Vessel rolls heavily and capsizes onto its port side
                </div>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-400">2</span>
          </button>

          <button
            type="button"
            onClick={() => onSelect(choice.vesselInstanceId, 'starboard')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 text-slate-900 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <ArrowRight className="w-5 h-5 text-sky-700 shrink-0" />
              <div>
                <div className="font-display font-bold text-sm">Starboard Side (Right)</div>
                <div className="text-xs text-slate-600">
                  Vessel lists sharply and sinks onto its starboard side
                </div>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-400">3</span>
          </button>

          <button
            type="button"
            onClick={() => onSelect(choice.vesselInstanceId, 'bow')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 text-slate-900 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <ArrowUp className="w-5 h-5 text-teal-700 shrink-0" />
              <div>
                <div className="font-display font-bold text-sm">Sink by the Bow (Front)</div>
                <div className="text-xs text-slate-600">
                  Nose dives underwater while the stern rises into the air
                </div>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-400">4</span>
          </button>

          <button
            type="button"
            onClick={() => onSelect(choice.vesselInstanceId, 'stern')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 text-slate-900 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <ArrowDown className="w-5 h-5 text-teal-700 shrink-0" />
              <div>
                <div className="font-display font-bold text-sm">Sink by the Stern (Back)</div>
                <div className="text-xs text-slate-600">
                  Stern floods and sinks first while the bow lifts skyward
                </div>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-400">5</span>
          </button>
        </div>
      </div>
    </div>
  );
};
