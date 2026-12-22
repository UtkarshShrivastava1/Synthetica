import React, { useEffect } from 'react';
import { Play, Pause, StepForward, RotateCcw, AlertOctagon, Sliders, Command, FastForward } from 'lucide-react';
import { ISession, IRawTurn } from '../types';

interface SessionControlsProps {
  session: ISession | null;
  turns: IRawTurn[];
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStep: () => void;
  onAbort: () => void;
  onFreshRestart?: () => void;
  currentScrubTurn: number;
  onScrubChange: (turn: number) => void;
}

export const SessionControls: React.FC<SessionControlsProps> = ({
  session,
  turns,
  onStart,
  onPause,
  onResume,
  onStep,
  onAbort,
  onFreshRestart,
  currentScrubTurn,
  onScrubChange,
}) => {
  if (!session) return null;

  const isRunning = session.status === 'RUNNING';
  const isPaused = session.status === 'PAUSED';
  const isInitializing = session.status === 'INITIALIZING';
  const isEnded =
    session.status === 'CONVERGED' ||
    session.status === 'RESOLVED' ||
    session.status === 'EXHAUSTED' ||
    session.status === 'FAILED';

  const totalTurns = turns.length;

  // Keyboard shortcut listener (Space = Play/Pause, S = Step)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (isRunning) onPause();
        else if (isPaused) onResume();
        else if (isInitializing) onStart();
      } else if (e.code === 'KeyS' && !isRunning && !isEnded) {
        e.preventDefault();
        onStep();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRunning, isPaused, isInitializing, isEnded, onStart, onPause, onResume, onStep]);

  return (
    <div className="bg-[#0B0F19]/95 border border-slate-800/90 rounded-2xl p-4 shadow-xl flex flex-col md:flex-row items-center justify-between gap-4">
      {/* Control Buttons & Shortcuts */}
      <div className="flex items-center gap-2.5 flex-wrap">
        {isInitializing && (
          <button
            onClick={onStart}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Start Dialectic</span>
            <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] bg-black/30 rounded text-emerald-200 font-mono">
              Space
            </kbd>
          </button>
        )}

        {isRunning && (
          <button
            onClick={onPause}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600/90 hover:bg-amber-500 text-white font-semibold text-xs shadow-lg shadow-amber-600/30 transition-all active:scale-[0.98]"
          >
            <Pause className="w-4 h-4 fill-white" />
            <span>Pause</span>
            <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] bg-black/30 rounded text-amber-200 font-mono">
              Space
            </kbd>
          </button>
        )}

        {isPaused && (
          <button
            onClick={onResume}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs shadow-lg shadow-emerald-600/20 transition-all active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Resume</span>
            <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] bg-black/30 rounded text-emerald-200 font-mono">
              Space
            </kbd>
          </button>
        )}

        {/* Step-by-Step trigger */}
        <button
          onClick={onStep}
          disabled={isRunning || isEnded}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-[0.98]"
          title="Execute exactly one turn (Keyboard: S)"
        >
          <StepForward className="w-4 h-4 text-cyan-400" />
          <span>Step Turn</span>
          <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] bg-black/40 rounded text-slate-300 font-mono">
            S
          </kbd>
        </button>

        {/* Abort Session */}
        {!isEnded && !isInitializing && (
          <button
            onClick={onAbort}
            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-semibold transition-all"
            title="Halt active session"
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            <span>Abort</span>
          </button>
        )}

        {isEnded && onFreshRestart && (
          <button
            onClick={onFreshRestart}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-semibold text-xs transition-all shadow-md shadow-indigo-600/30"
            title="Clone this exact setup into a fresh session at Turn 0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Fresh Restart (Exact Setup)</span>
          </button>
        )}
        {isEnded && !onFreshRestart && (
          <button
            onClick={onStart}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-all shadow-md shadow-indigo-600/30"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart Session</span>
          </button>
        )}
      </div>

      {/* Scrub & Replay Timeline Slider */}
      <div className="flex items-center gap-3 w-full md:w-auto flex-1 max-w-md bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
        <Sliders className="w-4 h-4 text-indigo-400 shrink-0" />
        <div className="flex flex-col w-full gap-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium">Timeline Scrubber:</span>
            <span className="mono-text font-bold text-indigo-400">
              {totalTurns === 0 ? 'No turns' : `Turn ${currentScrubTurn} of ${totalTurns}`}
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={Math.max(1, totalTurns)}
            value={currentScrubTurn}
            disabled={totalTurns <= 1}
            onChange={(e) => onScrubChange(parseInt(e.target.value, 10))}
            className="w-full accent-indigo-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer disabled:opacity-40"
          />
        </div>
      </div>
    </div>
  );
};
