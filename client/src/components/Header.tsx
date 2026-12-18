import { Cpu, PlusCircle, History, Activity, Sparkles, CheckCircle2, Download, FastForward, Brain, MessageSquare, Compass } from 'lucide-react';
import { ISession } from '../types';

interface HeaderProps {
  session: ISession | null;
  isConnected: boolean;
  activeTab: 'arena' | 'knowledge' | 'spatial' | 'world_v2';
  onTabChange: (tab: 'arena' | 'knowledge' | 'spatial' | 'world_v2') => void;
  onOpenNewModal: () => void;
  onOpenHistoryModal: () => void;
  onOpenExportModal: () => void;
  onOpenInterventionModal: () => void;
  onExtendSession?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  session,
  isConnected,
  activeTab,
  onTabChange,
  onOpenNewModal,
  onOpenHistoryModal,
  onOpenExportModal,
  onOpenInterventionModal,
  onExtendSession,
}) => {
  const delibCount = session?.deliberationTurnCount ?? session?.currentTurn ?? 0;
  const isEnded =
    session &&
    (session.status === 'CONVERGED' ||
      session.status === 'RESOLVED' ||
      session.status === 'EXHAUSTED' ||
      delibCount >= session.maxTurns);

  const getStatusBadge = () => {
    if (!session) return null;
    switch (session.status) {
      case 'RUNNING':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            LIVE DELIBERATION
          </span>
        );
      case 'PAUSED':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <span className="w-2 h-2 rounded-full bg-amber-400"></span>
            PAUSED
          </span>
        );
      case 'CONVERGED':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
            SYNTHESIS CONVERGED
          </span>
        );
      case 'RESOLVED':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            OUTCOME RESOLVED
          </span>
        );
      case 'EXHAUSTED':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-300 border border-purple-500/30">
            TURNS EXHAUSTED
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-700/30 text-slate-400 border border-slate-700/60">
            {session.status}
          </span>
        );
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#07090E]/80 backdrop-blur-xl px-4 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
      {/* Brand & Project Identity */}
      <div className="flex items-center gap-3">
        <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-cyan-500 shadow-lg shadow-indigo-500/20 ring-1 ring-white/20">
          <Cpu className="w-5 h-5 text-white" />
          <div className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-cyan-400 ring-2 ring-[#07090E] animate-ping" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
              SYNTHETICA
            </span>
            <span className="px-2 py-0.5 text-[10px] uppercase font-bold tracking-wider rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              Dialectic Engine
            </span>
          </div>
          <p className="text-xs text-slate-400 hidden sm:block">
            Multi-Agent Emergent Reasoning via Episodic Vector Memory
          </p>
        </div>
      </div>

      {/* Active Session Telemetry & Status */}
      {session && (
        <div className="flex items-center gap-3 bg-slate-900/60 border border-slate-800/90 rounded-xl px-4 py-1.5 max-w-xl truncate">
          <Activity className="w-4 h-4 text-indigo-400 shrink-0" />
          <div className="flex flex-col truncate">
            <span className="text-xs font-medium text-slate-200 truncate">{session.topic}</span>
            <span
              className="text-[11px] text-slate-400"
              title={`Total feed events: ${session.currentTurn}`}
            >
              Turn <span className="text-indigo-300 font-semibold">{delibCount}</span> of {session.maxTurns}
            </span>
          </div>
          <div className="shrink-0 ml-2">{getStatusBadge()}</div>
        </div>
      )}

      {/* Navigation View Switcher (Arena Stream vs. Agent Knowledge Dossier) */}
      <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
        <button
          onClick={() => onTabChange('arena')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            activeTab === 'arena'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Arena Feed</span>
        </button>

        <button
          onClick={() => onTabChange('spatial')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            activeTab === 'spatial'
              ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-sm shadow-cyan-500/20'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Compass className="w-3.5 h-3.5 text-cyan-400" />
          <span>2D Spatial Arena</span>
          <span className="px-1.5 py-0.2 rounded text-[9px] bg-cyan-400/20 text-cyan-300 font-bold border border-cyan-400/30">
            NEW
          </span>
        </button>

        <button
          onClick={() => onTabChange('world_v2')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            activeTab === 'world_v2'
              ? 'bg-gradient-to-r from-emerald-600 to-cyan-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
          <span>World v2</span>
          <span className="px-1.5 py-0.2 rounded text-[9px] bg-emerald-400/20 text-emerald-300 font-bold border border-emerald-400/30">
            LAB
          </span>
        </button>

        <button
          onClick={() => onTabChange('knowledge')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            activeTab === 'knowledge'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Brain className="w-3.5 h-3.5" />
          <span>Agent Dossier</span>
        </button>
      </div>

      {/* Actions & Connection state */}
      <div className="flex items-center gap-2.5">
        {/* Gateway Connection Indicator */}
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px]">
          <span
            className={`w-2 h-2 rounded-full ${
              isConnected ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]' : 'bg-rose-500'
            }`}
          />
          <span className="text-slate-400 hidden xl:inline">
            {isConnected ? 'Connected' : 'Offline'}
          </span>
        </div>

        {/* Oracle External Intervention Button */}
        <button
          onClick={onOpenInterventionModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-fuchsia-600/20 hover:bg-fuchsia-600/30 text-fuchsia-300 border border-fuchsia-500/40 text-xs font-semibold transition-all hover:scale-[1.02] shadow-sm shadow-fuchsia-600/20"
          title="Inject an external reality perturbation or constraint into the cognitive substrate"
        >
          <Sparkles className="w-3.5 h-3.5 text-fuchsia-400 animate-pulse" />
          <span>Intervene</span>
        </button>

        {/* Continue / Extend Session Button (when near/at end) */}
        {isEnded && onExtendSession && (
          <button
            onClick={onExtendSession}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold transition-all hover:scale-[1.02]"
            title="Add +6 more turns to continue this dialogue"
          >
            <FastForward className="w-3.5 h-3.5 text-emerald-400" />
            <span>Continue (+6 Turns)</span>
          </button>
        )}

        {/* Export Report & Dataset Button */}
        <button
          onClick={onOpenExportModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 hover:text-white border border-slate-700/50 text-xs font-medium transition-all"
          title="Export Markdown Report or JSON dataset"
        >
          <Download className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden sm:inline">Export</span>
        </button>

        {/* Sessions Archive Explorer */}
        <button
          onClick={onOpenHistoryModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 hover:text-white border border-slate-700/50 text-xs font-medium transition-all"
          title="Past Sessions"
        >
          <History className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sessions</span>
        </button>

        {/* Launch New Session */}
        <button
          onClick={onOpenNewModal}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-cyan-500 text-white shadow-md shadow-indigo-600/25 border border-indigo-400/30 text-xs font-semibold transition-all hover:scale-[1.02]"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>New</span>
        </button>
      </div>
    </header>
  );
};
