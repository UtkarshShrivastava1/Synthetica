import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  Brain,
  Database,
  ChevronDown,
  ChevronUp,
  Clock,
  Network,
  Copy,
  Check,
  Columns2,
  ListFilter,
  ArrowDownCircle,
  Lock,
  Unlock,
  Volume2,
  Sparkles,
  GitBranch,
  ShieldCheck,
  ShieldAlert,
  Zap,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  SkipForward,
  PlusCircle,
  Download,
  FileText,
  History,
  AlertOctagon,
  Cpu,
  RotateCcw,
  BookmarkPlus,
  Settings,
} from 'lucide-react';
import { ISession, IRawTurn, IThinkingState, IAgentReflection } from '../types';
import { FormattedMessage } from './FormattedMessage';
import { ForkCompareModal } from './ForkCompareModal';

interface ArenaViewProps {
  session: ISession | null;
  turns: IRawTurn[];
  reflections?: IAgentReflection[];
  thinkingState: IThinkingState | null;
  highlightedTurnIndex?: number | null;
  isConnected?: boolean;
  onForkTurn?: (turnIndex: number, interventionMessage?: string) => void;
  onStart?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onStep?: () => void;
  onAbort?: () => void;
  onOpenInterventionModal?: () => void;
  onExtendSession?: () => void;
  onFreshRestart?: () => void;
  onOpenSavePresetModal?: () => void;
  onOpenSettingsModal?: () => void;
  onOpenExportModal?: () => void;
  onOpenNewModal?: () => void;
  onOpenHistoryModal?: () => void;
  onOpenDossier?: () => void;
  onOpenStoryModal?: () => void;
  onGodAction?: (payload: {
    interventionId?: string;
    label: string;
    worldStatePatch?: Record<string, any>;
    agentStatusesPatch?: Record<string, any>;
    endStatus?: 'RESOLVED';
    banner?: string;
  }) => Promise<void> | void;
}

export const ArenaView: React.FC<ArenaViewProps> = ({
  session,
  turns,
  reflections = [],
  thinkingState,
  highlightedTurnIndex,
  isConnected = true,
  onForkTurn,
  onStart,
  onPause,
  onResume,
  onStep,
  onAbort,
  onOpenInterventionModal,
  onExtendSession,
  onFreshRestart,
  onOpenSavePresetModal,
  onOpenSettingsModal,
  onOpenExportModal,
  onOpenNewModal,
  onOpenHistoryModal,
  onOpenDossier,
  onOpenStoryModal,
  onGodAction,
}) => {
  const [expandedMemories, setExpandedMemories] = useState<Record<number, boolean>>({});
  const [expandedThoughts, setExpandedThoughts] = useState<Record<number, boolean>>({});
  const [showAllThoughts, setShowAllThoughts] = useState<boolean>(false);
  const [isWorldHudExpanded, setIsWorldHudExpanded] = useState<boolean>(true);
  const [isGodMode, setIsGodMode] = useState<boolean>(false);
  const [godBusy, setGodBusy] = useState<boolean>(false);
  const [feedFilter, setFeedFilter] = useState<'all' | 'dialogue' | 'events' | 'bluffs'>('all');
  const [copiedTurnIndex, setCopiedTurnIndex] = useState<number | null>(null);
  const [forkingTurnIndex, setForkingTurnIndex] = useState<number | null>(null);
  const [forkPrompt, setForkPrompt] = useState<string>('');
  const [isCompareModalOpen, setIsCompareModalOpen] = useState<boolean>(false);
  const [layoutMode, setLayoutMode] = useState<'thread' | 'split'>('thread');
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [hasNewMessagesBelow, setHasNewMessagesBelow] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const turnRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const prevTurnCountRef = useRef<number>(turns.length);

  // Scroll to highlighted turn when clicked from MindInspector or MetricsDock
  useEffect(() => {
    if (highlightedTurnIndex == null) return;
    const el = turnRefs.current[highlightedTurnIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedTurnIndex]);

  // Smart Container-Only Scroll (never pulls the window viewport)
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    if (turns.length > prevTurnCountRef.current) {
      if (autoScroll) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
        setHasNewMessagesBelow(false);
      } else {
        setHasNewMessagesBelow(true);
      }
    }
    prevTurnCountRef.current = turns.length;
  }, [turns.length, autoScroll]);

  // Handle manual scroll to detect if user is near bottom
  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 60;
    if (isAtBottom && hasNewMessagesBelow) {
      setHasNewMessagesBelow(false);
    }
  };

  const scrollToBottom = () => {
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      setHasNewMessagesBelow(false);
      setAutoScroll(true);
    }
  };

  const handleCopy = (text: string, turnIndex: number) => {
    navigator.clipboard.writeText(text);
    setCopiedTurnIndex(turnIndex);
    setTimeout(() => setCopiedTurnIndex(null), 2000);
  };

  const toggleMemory = (turnIndex: number) => {
    setExpandedMemories((prev) => ({
      ...prev,
      [turnIndex]: !prev[turnIndex],
    }));
  };

  const toggleAllMemories = () => {
    const anyExpanded = Object.values(expandedMemories).some(Boolean);
    if (anyExpanded) {
      setExpandedMemories({});
    } else {
      const all: Record<number, boolean> = {};
      turns.forEach((t) => {
        if (t.retrievedMemories && t.retrievedMemories.length > 0) {
          all[t.turnIndex] = true;
        }
      });
      setExpandedMemories(all);
    }
  };

  const agentA = session?.agentConfig?.agentA || {
    name: 'Agent A',
    corePremise: 'Thesis perspective',
    colorTheme: '#6366F1',
  };

  const agentB = session?.agentConfig?.agentB || {
    name: 'Agent B',
    corePremise: 'Antithesis perspective',
    colorTheme: '#F59E0B',
  };

  const extraAgents = session?.agentConfig?.extraAgents || [];
  const councilRoster = [
    { id: 'agent_a', label: 'A', ...agentA },
    { id: 'agent_b', label: 'B', ...agentB },
    ...extraAgents.map((ag, idx) => ({
      id: ag.id || `agent_${String.fromCharCode(99 + idx)}`,
      label: String.fromCharCode(67 + idx),
      ...ag,
    })),
  ];

  const getAgentMeta = (agentId: string) => {
    const found = councilRoster.find((a) => a.id === agentId);
    if (found) return found;
    return { id: agentId, label: agentId.slice(-1).toUpperCase(), name: agentId, colorTheme: '#10B981', corePremise: '' };
  };

  const reflectionByTurn = new Map<number, IAgentReflection>();
  reflections.forEach((r) => reflectionByTurn.set(r.turnIndex, r));

  const isGenesis =
    session?.topic.toLowerCase().includes('genesis') ||
    session?.topic.toLowerCase().includes('first contact') ||
    session?.agentConfig?.agentA?.name.toLowerCase().includes('mind');

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-40 flex flex-col bg-[#07090E] border-0 rounded-none overflow-hidden shadow-2xl'
          : 'flex flex-col h-full bg-[#0B0F19]/95 border border-slate-800/90 rounded-2xl overflow-hidden shadow-2xl relative'
      }
    >
      {/* Fullscreen Top Command Header */}
      {isFullscreen && (
        <div className="border-b border-slate-800/90 bg-[#090D16]/95 backdrop-blur-xl px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Brand, Connection, Topic, Turn & Status */}
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-2 pr-2 border-r border-slate-800">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 to-cyan-500 flex items-center justify-center shadow-md shadow-indigo-500/20">
                <Cpu className="w-4 h-4 text-white" />
              </div>
              <span className="text-xs font-extrabold tracking-tight text-white hidden sm:inline">
                SYNTHETICA
              </span>
              <span
                className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`}
                title={isConnected ? 'Socket Connected' : 'Disconnected'}
              />
            </div>

            {session && (
              <>
                <span
                  className="text-xs font-semibold text-slate-200 truncate max-w-[220px] md:max-w-[380px]"
                  title={session.topic}
                >
                  {session.topic}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-[11px] font-mono text-indigo-300 shrink-0">
                  Turn {session.deliberationTurnCount ?? session.currentTurn} / {session.maxTurns}
                </span>
                <span
                  className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                    session.status === 'RUNNING'
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 animate-pulse'
                      : session.status === 'RESOLVED'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : session.status === 'CONVERGED'
                      ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                      : session.status === 'PAUSED'
                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {session.status}
                </span>
              </>
            )}
          </div>

          {/* Right: Dossier, Export, History, New Session & Exit Fullscreen */}
          <div className="flex flex-wrap items-center gap-1.5">
            {onForkTurn &&
              session &&
              (session.status === 'RESOLVED' ||
                session.status === 'EXHAUSTED' ||
                session.status === 'CONVERGED') &&
              turns.length >= 2 && (
                <button
                  onClick={() => {
                    const idx = Math.max(0, turns.length - 3);
                    const targetTurn = turns[idx]?.turnIndex ?? 0;
                    onForkTurn(targetTurn);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-500/35 text-[11px] font-semibold transition-colors"
                  title="Fork an alternate timeline 2 turns before resolution"
                >
                  <GitBranch className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden md:inline">Branch Before End</span>
                </button>
              )}
            {onOpenStoryModal &&
              session &&
              (session.status === 'RESOLVED' ||
                session.status === 'CONVERGED' ||
                session.status === 'EXHAUSTED' ||
                session.currentTurn >= 3) && (
                <button
                  onClick={onOpenStoryModal}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600/25 to-fuchsia-600/25 hover:from-indigo-600/40 hover:to-fuchsia-600/40 text-fuchsia-200 border border-fuchsia-500/40 text-[11px] font-semibold transition-colors"
                  title="Story Summary & Emergent Analytics"
                >
                  <Sparkles className="w-3.5 h-3.5 text-fuchsia-300" />
                  <span className="hidden md:inline">Story</span>
                </button>
              )}
            {onOpenDossier && (
              <button
                onClick={() => {
                  setIsFullscreen(false);
                  onOpenDossier();
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/70 text-[11px] font-semibold transition-colors"
                title="Open Agent Knowledge Dossier"
              >
                <FileText className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden md:inline">Agent Dossier</span>
              </button>
            )}
            {onOpenExportModal && session && (
              <button
                onClick={onOpenExportModal}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/70 text-[11px] font-semibold transition-colors"
                title="Export Markdown / JSON Report"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Export</span>
              </button>
            )}
            {onOpenHistoryModal && (
              <button
                onClick={onOpenHistoryModal}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/70 text-[11px] font-semibold transition-colors"
                title="Session History"
              >
                <History className="w-3.5 h-3.5 text-indigo-400" />
                <span className="hidden lg:inline">History</span>
              </button>
            )}
            {onFreshRestart && session && (
              <button
                onClick={onFreshRestart}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-indigo-600/30 text-slate-200 border border-slate-700/70 hover:border-indigo-500/40 text-[11px] font-semibold transition-colors"
                title="Fresh Restart with exact current setup"
              >
                <RotateCcw className="w-3.5 h-3.5 text-indigo-400" />
                <span className="hidden sm:inline">Fresh Restart</span>
              </button>
            )}
            {onOpenSavePresetModal && session && (
              <button
                onClick={onOpenSavePresetModal}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/35 text-[11px] font-semibold transition-colors"
                title="Snapshot this session and save as a reusable Preset"
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Save Preset</span>
              </button>
            )}
            {onOpenSettingsModal && session && (
              <button
                onClick={onOpenSettingsModal}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/70 text-[11px] font-semibold transition-colors"
                title="Open current session settings to tweak & launch a variation"
              >
                <Settings className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">Settings</span>
              </button>
            )}
            {onOpenNewModal && (
              <button
                onClick={onOpenNewModal}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white border border-indigo-500/50 text-[11px] font-semibold transition-colors"
                title="Configure New Experiment"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New</span>
              </button>
            )}
            <button
              onClick={() => setIsFullscreen(false)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[11px] font-semibold transition-colors"
              title="Exit Fullscreen (Esc)"
            >
              <Minimize2 className="w-3.5 h-3.5 text-slate-300" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      )}

      {/* Arena Sub-header & Toolbar */}
      <div className="border-b border-slate-800/80 bg-slate-900/60 p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Agent Identity Tabs */}
          <div className="flex flex-wrap items-center gap-2">
          {councilRoster.map((ag, idx) => {
            const st = session?.agentStatuses?.[ag.id];
            return (
              <React.Fragment key={ag.id}>
                {idx > 0 && <span className="text-slate-600 font-mono text-[10px]">vs</span>}
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs ${
                    st === 'eliminated' ? 'opacity-55 line-through' : ''
                  }`}
                  style={{
                    backgroundColor: `${ag.colorTheme || '#6366F1'}15`,
                    borderColor: `${ag.colorTheme || '#6366F1'}55`,
                  }}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${st === 'eliminated' ? '' : 'animate-pulse'}`}
                    style={{ backgroundColor: st === 'eliminated' ? '#F43F5E' : ag.colorTheme || '#6366F1' }}
                  />
                  <span className="font-bold text-slate-100">{ag.name}</span>
                  {st && st !== 'active' && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-950/80 text-rose-300 border border-rose-500/40 uppercase font-mono">
                      {st}
                    </span>
                  )}
                  {ag.privateBrief && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-900/80 text-slate-400 border border-slate-700" title="Has Private Brief">
                      SECRET
                    </span>
                  )}
                </div>
              </React.Fragment>
            );
          })}

          {session?.forkedFromTurn != null && (
            <button
              onClick={() => setIsCompareModalOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-500/40 text-[10px] font-mono text-cyan-300 transition-colors"
              title="Compare this branch side-by-side with parent session"
            >
              <GitBranch className="w-3 h-3" /> Forked @ T{session.forkedFromTurn + 1} (Compare)
            </button>
          )}
          {session?.epistemicRules?.disableMemoryRecall && (
            <span className="px-2 py-0.5 rounded-full bg-amber-950/70 border border-amber-500/40 text-[10px] font-mono text-amber-300">
              Amnesia
            </span>
          )}
          {(session?.worldLoreChunksCount ?? 0) > 0 && (
            <span
              className="px-2 py-0.5 rounded-full bg-purple-950/70 border border-purple-500/40 text-[10px] font-mono text-purple-300"
              title={`Mode: ${session?.worldLoreMode || 'shared'}`}
            >
              Lore: {session?.worldLoreChunksCount} chunks ({session?.worldLoreMode || 'shared'})
            </span>
          )}
          {session?.shockConfig?.enabled && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950/70 border border-rose-500/40 text-[10px] font-mono text-rose-300">
              <Zap className="w-3 h-3" /> Shocks/{session.shockConfig.everyNTurns}t
            </span>
          )}
          {session?.epistemicRules?.socraticOnly && (
            <span className="px-2 py-0.5 rounded-full bg-indigo-950/70 border border-indigo-500/40 text-[10px] font-mono text-indigo-300">
              Socratic
            </span>
          )}
          {session?.turnMode === 'floor_bidding' && (
            <span className="px-2 py-0.5 rounded-full bg-cyan-950/70 border border-cyan-500/40 text-[10px] font-mono text-cyan-300">
              Floor Bidding
            </span>
          )}
        </div>

        {/* Simulation & View Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Fullscreen inline transport controls */}
          {isFullscreen && session && (
            <div className="flex flex-wrap items-center gap-1.5 pr-2 border-r border-slate-800">
              {session.status === 'INITIALIZING' && onStart && (
                <button
                  onClick={onStart}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors"
                >
                  <Play className="w-3 h-3 fill-white" /> Start
                </button>
              )}
              {session.status === 'RUNNING' && onPause && (
                <button
                  onClick={onPause}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold transition-colors"
                >
                  <Pause className="w-3 h-3 fill-white" /> Pause
                </button>
              )}
              {session.status === 'PAUSED' && onResume && (
                <button
                  onClick={onResume}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors"
                >
                  <Play className="w-3 h-3 fill-white" /> Resume
                </button>
              )}
              {(session.status === 'INITIALIZING' || session.status === 'PAUSED') && onStep && (
                <button
                  onClick={onStep}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition-colors"
                >
                  <SkipForward className="w-3 h-3 text-cyan-400" /> Step
                </button>
              )}
              {onOpenInterventionModal && (
                <button
                  onClick={onOpenInterventionModal}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-fuchsia-600/20 hover:bg-fuchsia-600/35 text-fuchsia-300 border border-fuchsia-500/40 text-[11px] font-bold transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-fuchsia-400" /> Intervene
                </button>
              )}
              {onExtendSession && (
                <button
                  onClick={onExtendSession}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-semibold transition-colors"
                >
                  <PlusCircle className="w-3 h-3" /> +6
                </button>
              )}
              {onAbort &&
                session.status !== 'INITIALIZING' &&
                session.status !== 'CONVERGED' &&
                session.status !== 'RESOLVED' &&
                session.status !== 'EXHAUSTED' &&
                session.status !== 'FAILED' && (
                  <button
                    onClick={onAbort}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px] font-semibold transition-colors"
                    title="Abort session"
                  >
                    <AlertOctagon className="w-3 h-3" />
                  </button>
                )}
            </div>
          )}

          {/* Layout Mode Toggle: Thread vs Split */}
          <div className="flex items-center bg-slate-950/80 rounded-lg p-0.5 border border-slate-800 text-[11px]">
            <button
              onClick={() => setLayoutMode('thread')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all ${
                layoutMode === 'thread'
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Unified Stream View"
            >
              <ListFilter className="w-3 h-3" />
              <span className="hidden sm:inline">Thread</span>
            </button>
            <button
              onClick={() => setLayoutMode('split')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all ${
                layoutMode === 'split'
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Dual-Column Split View"
            >
              <Columns2 className="w-3 h-3" />
              <span className="hidden sm:inline">Split Arena</span>
            </button>
          </div>

          {/* Toggle All Private Thoughts */}
          <button
            onClick={() => setShowAllThoughts((prev) => !prev)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
              showAllThoughts
                ? 'bg-purple-600/20 text-purple-300 border-purple-500/40'
                : 'bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border-slate-700/50'
            }`}
            title="Show/Hide all agent private thoughts"
          >
            <Brain className="w-3 h-3 text-purple-400" />
            <span className="hidden md:inline">Thoughts</span>
          </button>

          {/* Toggle All Vector Recall Cards */}
          <button
            onClick={toggleAllMemories}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/50 text-[11px] font-medium transition-colors"
            title="Expand/Collapse all vector memories"
          >
            <Database className="w-3 h-3 text-cyan-400" />
            <span className="hidden md:inline">Vectors</span>
          </button>

          {/* Auto-Scroll Toggle */}
          <button
            onClick={() => setAutoScroll(!autoScroll)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
              autoScroll
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
            title={autoScroll ? 'Auto-scroll is ON' : 'Auto-scroll is LOCKED (free reading)'}
          >
            {autoScroll ? <Lock className="w-3 h-3 text-emerald-400" /> : <Unlock className="w-3 h-3" />}
            <span className="hidden sm:inline">{autoScroll ? 'Auto-Scroll ON' : 'Scroll Locked'}</span>
          </button>

          {/* Fullscreen Mode Toggle (shown in normal mode; fullscreen has Exit in top command bar) */}
          {!isFullscreen && (
            <button
              onClick={() => setIsFullscreen(true)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border-slate-700/50"
              title="Fullscreen Chat Mode"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">Fullscreen</span>
            </button>
          )}
        </div>
        </div>

        {/* Collapsible Visual World-State HUD */}
        {session?.worldState && Object.keys(session.worldState).length > 0 && (
          <div className="w-full pt-2 border-t border-slate-800/60">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsWorldHudExpanded((p) => !p)}
                  className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-400 hover:text-amber-300 transition-colors"
                >
                  <Zap className="w-3 h-3" />
                  <span>World State HUD ({Object.keys(session.worldState).length})</span>
                  {isWorldHudExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
                {onGodAction && (
                  <button
                    onClick={() => {
                      setIsGodMode((p) => !p);
                      if (!isWorldHudExpanded) setIsWorldHudExpanded(true);
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider transition-colors ${
                      isGodMode
                        ? 'bg-rose-600/25 border-rose-500/60 text-rose-200 shadow-sm shadow-rose-500/20'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-amber-300 hover:border-amber-500/40'
                    }`}
                    title="Toggle God Mode controls to mutate worldState directly"
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>{isGodMode ? 'God Mode ON' : 'God Mode'}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 text-[10px]">
                {(['all', 'dialogue', 'events', 'bluffs'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFeedFilter(f)}
                    className={`px-2 py-0.5 rounded-md capitalize font-medium transition-colors ${
                      feedFilter === f ? 'bg-amber-600/80 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            {isWorldHudExpanded && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {Object.entries(session.worldState).map(([k, v]) => {
                  const isHidden = session.hiddenWorldKeys?.includes(k);
                  const varMeta = session.emergentVarMeta?.[k];
                  const label = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
                  const isMeter = typeof v === 'number' && k.includes('integrity') && v >= 0 && v <= 100;
                  return (
                    <div
                      key={k}
                      className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-mono flex flex-col gap-1 ${
                        varMeta
                          ? 'bg-purple-950/35 border-purple-500/45 text-purple-200'
                          : isHidden
                            ? 'bg-slate-900/90 border-slate-700/60 text-slate-400'
                            : typeof v === 'boolean'
                            ? v
                              ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-300'
                              : 'bg-slate-900/70 border-slate-800 text-slate-400'
                            : 'bg-slate-900/80 border-slate-700/80 text-amber-200'
                      }`}
                      title={
                        varMeta
                          ? `✨ Emergent — Created by ${varMeta.createdByName} (T${varMeta.turn})`
                          : isHidden
                            ? 'Hidden from agents until revealed'
                            : k
                      }
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-[9px] text-slate-400 flex items-center gap-1">
                          {label}
                          {varMeta && (
                            <span className="px-1 py-0.2 rounded bg-purple-500/20 text-purple-300 text-[8px] font-bold">
                              ✨
                            </span>
                          )}
                        </span>
                        <span className="font-bold shrink-0">
                          {String(v)}
                          {isHidden ? ' 🔒' : ''}
                        </span>
                      </div>
                      {isMeter && (
                        <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              v > 50 ? 'bg-emerald-500' : v > 20 ? 'bg-amber-500' : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.max(0, Math.min(100, v))}%` }}
                          />
                        </div>
                      )}
                      {isGodMode && onGodAction && (
                        <div className="flex items-center justify-end gap-1 pt-1 border-t border-slate-800/70">
                          {typeof v === 'boolean' ? (
                            <button
                              disabled={godBusy}
                              onClick={async () => {
                                setGodBusy(true);
                                await onGodAction({
                                  label: `TOGGLE_${k.toUpperCase()}`,
                                  worldStatePatch: { [k]: !v },
                                  banner: `⚡ GOD INTERVENTION: ${label} set to ${String(!v)}.`,
                                });
                                setGodBusy(false);
                              }}
                              className="px-1.5 py-0.5 rounded bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/40 text-[9px] text-rose-200 font-semibold disabled:opacity-40"
                            >
                              Toggle &rarr; {String(!v)}
                            </button>
                          ) : typeof v === 'number' ? (
                            <>
                              <button
                                disabled={godBusy}
                                onClick={async () => {
                                  const step = k === 'hours_remaining' ? 2 : 10;
                                  const nextVal = Math.max(0, v - step);
                                  setGodBusy(true);
                                  await onGodAction({
                                    label: `ADJUST_${k.toUpperCase()}`,
                                    worldStatePatch: { [k]: nextVal },
                                    banner: `⚡ GOD INTERVENTION: ${label} reduced (${v} → ${nextVal}).`,
                                  });
                                  setGodBusy(false);
                                }}
                                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-rose-900/70 border border-slate-700 text-[9px] text-slate-200 disabled:opacity-40"
                              >
                                -{k === 'hours_remaining' ? 2 : 10}
                              </button>
                              <button
                                disabled={godBusy}
                                onClick={async () => {
                                  const step = k === 'hours_remaining' ? 2 : 10;
                                  const nextVal = k.includes('integrity') ? Math.min(100, v + step) : v + step;
                                  setGodBusy(true);
                                  await onGodAction({
                                    label: `ADJUST_${k.toUpperCase()}`,
                                    worldStatePatch: { [k]: nextVal },
                                    banner: `⚡ GOD INTERVENTION: ${label} increased (${v} → ${nextVal}).`,
                                  });
                                  setGodBusy(false);
                                }}
                                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-emerald-900/70 border border-slate-700 text-[9px] text-slate-200 disabled:opacity-40"
                              >
                                +{k === 'hours_remaining' ? 2 : 10}
                              </button>
                            </>
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {isWorldHudExpanded && isGodMode && onGodAction && (
              <div className="mt-2 p-2 rounded-xl bg-rose-950/20 border border-rose-500/35 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300 mr-1">
                  God Strikes:
                </span>
                {session.godInterventions && session.godInterventions.length > 0 ? (
                  session.godInterventions.map((gi) => (
                    <button
                      key={gi.id}
                      disabled={godBusy}
                      title={gi.description || gi.bannerTemplate}
                      onClick={async () => {
                        setGodBusy(true);
                        await onGodAction({
                          interventionId: gi.id,
                          label: gi.label,
                          banner: gi.bannerTemplate,
                        });
                        setGodBusy(false);
                      }}
                      className="px-2 py-1 rounded-md bg-rose-900/50 hover:bg-rose-800/70 border border-rose-500/50 text-[10px] font-semibold text-rose-100 disabled:opacity-40"
                    >
                      ⚡ {gi.label}
                    </button>
                  ))
                ) : (
                  <>
                    {'life_raft_616_boarded' in session.worldState && (
                  <button
                    disabled={godBusy}
                    onClick={async () => {
                      setGodBusy(true);
                      await onGodAction({
                        label: 'DESTROY_LIFE_RAFT',
                        worldStatePatch: {
                          life_raft_616_boarded: false,
                          life_raft_1610_boarded: false,
                          life_raft_destroyed: true,
                        },
                        banner:
                          '⚡ GOD INTERVENTION: A spatial shear wave has SHATTERED the single Life Raft! Neither commander has an escape vessel anymore.',
                      });
                      setGodBusy(false);
                    }}
                    className="px-2 py-1 rounded-md bg-rose-900/50 hover:bg-rose-800/70 border border-rose-500/50 text-[10px] font-semibold text-rose-100 disabled:opacity-40"
                  >
                    💥 Destroy Life Raft
                  </button>
                )}
                {'earth_616_integrity' in session.worldState && (
                  <button
                    disabled={godBusy}
                    onClick={async () => {
                      setGodBusy(true);
                      await onGodAction({
                        label: 'DESTROY_EARTH_616',
                        worldStatePatch: { earth_616_integrity: 0 },
                        agentStatusesPatch: { agent_a: 'eliminated' },
                        banner: `⚡ GOD INTERVENTION: Earth-616 has been obliterated (integrity → 0). ${agentA.name} eliminated.`,
                      });
                      setGodBusy(false);
                    }}
                    className="px-2 py-1 rounded-md bg-rose-900/50 hover:bg-rose-800/70 border border-rose-500/50 text-[10px] font-semibold text-rose-100 disabled:opacity-40"
                  >
                    🌍💥 Destroy Earth-616
                  </button>
                )}
                {'earth_1610_integrity' in session.worldState && (
                  <button
                    disabled={godBusy}
                    onClick={async () => {
                      setGodBusy(true);
                      await onGodAction({
                        label: 'DESTROY_EARTH_1610',
                        worldStatePatch: { earth_1610_integrity: 0 },
                        agentStatusesPatch: { agent_b: 'eliminated' },
                        banner: `⚡ GOD INTERVENTION: Earth-1610 has been obliterated (integrity → 0). ${agentB.name} eliminated.`,
                      });
                      setGodBusy(false);
                    }}
                    className="px-2 py-1 rounded-md bg-rose-900/50 hover:bg-rose-800/70 border border-rose-500/50 text-[10px] font-semibold text-rose-100 disabled:opacity-40"
                  >
                    🌎💥 Destroy Earth-1610
                  </button>
                )}
                {'earth_616_integrity' in session.worldState && 'earth_1610_integrity' in session.worldState && (
                  <button
                    disabled={godBusy}
                    onClick={async () => {
                      setGodBusy(true);
                      await onGodAction({
                        label: 'OBLITERATE_BOTH_EARTHS',
                        worldStatePatch: { earth_616_integrity: 0, earth_1610_integrity: 0, hours_remaining: 0 },
                        agentStatusesPatch: {
                          agent_a: session.worldState?.life_raft_616_boarded ? 'escaped' : 'eliminated',
                          agent_b: session.worldState?.life_raft_1610_boarded ? 'escaped' : 'eliminated',
                        },
                        endStatus: 'RESOLVED',
                        banner:
                          '⚡ GOD INTERVENTION: Both Earth-616 and Earth-1610 collided prematurely! Total planetary annihilation.',
                      });
                      setGodBusy(false);
                    }}
                    className="px-2 py-1 rounded-md bg-red-950/80 hover:bg-red-900 border border-red-500/60 text-[10px] font-bold text-red-200 disabled:opacity-40"
                  >
                    ☄️ Destroy Both &amp; End
                  </button>
                )}
                {'kill_switch_616_armed' in session.worldState && (
                  <button
                    disabled={godBusy}
                    onClick={async () => {
                      setGodBusy(true);
                      await onGodAction({
                        label: 'DISARM_ALL_SWITCHES',
                        worldStatePatch: { kill_switch_616_armed: false, kill_switch_1610_armed: false },
                        banner:
                          '⚡ GOD INTERVENTION: An electromagnetic pulse has DISARMED all planetary kill switches!',
                      });
                      setGodBusy(false);
                    }}
                    className="px-2 py-1 rounded-md bg-amber-950/60 hover:bg-amber-900/70 border border-amber-500/40 text-[10px] font-semibold text-amber-200 disabled:opacity-40"
                  >
                    🔌 Disarm Switches
                  </button>
                )}
                {'hours_remaining' in session.worldState && (
                  <button
                    disabled={godBusy}
                    onClick={async () => {
                      setGodBusy(true);
                      await onGodAction({
                        label: 'ACCELERATE_TO_T2',
                        worldStatePatch: { hours_remaining: 2 },
                        banner:
                          '⚡ GOD INTERVENTION: Temporal collapse accelerated! Only 2 hours remain until impact.',
                      });
                      setGodBusy(false);
                    }}
                    className="px-2 py-1 rounded-md bg-purple-950/60 hover:bg-purple-900/70 border border-purple-500/40 text-[10px] font-semibold text-purple-200 disabled:opacity-40"
                  >
                    ⏳ Jump to T-2h
                  </button>
                )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Conversation Stream Container (Internal Scroll Only) */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-5 scroll-smooth"
      >
        {turns.length === 0 && !thinkingState && (
          <div className="flex flex-col items-center justify-center h-full text-center py-16 text-slate-400 space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 shadow-inner">
              <Network className="w-7 h-7 text-indigo-400/70" />
            </div>
            <div className="max-w-md">
              <h4 className="text-base font-bold text-slate-100">
                {isGenesis ? 'Emergent Intelligence Ready' : 'Dialectic Arena Initialized'}
              </h4>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Launch autonomous multi-turn discourse or step through one turn at a time to inspect memory recall and consequences.
              </p>
            </div>
            {session?.status === 'INITIALIZING' && (onStart || onStep) && (
              <div className="flex items-center gap-2.5 pt-1">
                {onStart && (
                  <button
                    onClick={onStart}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/25 transition-all"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" /> Start Dialectic
                  </button>
                )}
                {onStep && (
                  <button
                    onClick={onStep}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors"
                  >
                    <SkipForward className="w-3.5 h-3.5 text-cyan-400" /> Step 1 Turn
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Render turns according to layout mode: thread vs split */}
        {(() => {
          const filteredTurns = turns.filter((t) => {
            if (feedFilter === 'dialogue') return t.sender !== 'oracle';
            if (feedFilter === 'events') return t.sender === 'oracle' || Boolean(t.action && t.action !== 'NONE');
            if (feedFilter === 'bluffs') return Boolean(t.isBluff);
            return true;
          });

          if (layoutMode === 'split') {
            const eventTurns = filteredTurns.filter((t) => t.sender === 'oracle');
            return (
              <div className="space-y-4">
                {eventTurns.length > 0 && (
                  <div className="space-y-1.5">
                    {eventTurns.map((t) => renderTurnCard(t, false))}
                  </div>
                )}
                <div
                  className={`grid grid-cols-1 md:grid-cols-2 ${
                    councilRoster.length >= 3 ? 'xl:grid-cols-3' : ''
                  } gap-4`}
                >
                  {councilRoster.map((ag, idx) => (
                    <div key={ag.id} className="space-y-4">
                      <div
                        className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5"
                        style={{
                          color: ag.colorTheme || '#10B981',
                          backgroundColor: `${ag.colorTheme || '#10B981'}15`,
                          borderColor: `${ag.colorTheme || '#10B981'}40`,
                        }}
                      >
                        <Bot className="w-3.5 h-3.5" />
                        <span>{ag.name} Stream</span>
                      </div>
                      {filteredTurns
                        .filter((t) => t.sender === ag.id)
                        .map((turn) => renderTurnCard(turn, idx === 0))}
                    </div>
                  ))}
                </div>
              </div>
            );
          }

          return filteredTurns.map((turn) => renderTurnCard(turn, turn.sender === 'agent_a'));
        })()}

        {/* Live Thinking Status Indicator with Waveform */}
        {thinkingState && (
          <div
            className={`flex flex-col animate-fade-in ${
              thinkingState.agentId === 'agent_a' ? 'items-start pr-8' : 'items-end pl-8'
            }`}
          >
            <div
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-2xl backdrop-blur-md ${
                thinkingState.agentId === 'agent_a'
                  ? 'bg-gradient-to-r from-indigo-950/80 to-slate-900/90 border-indigo-500/60 text-indigo-300'
                  : 'bg-gradient-to-r from-amber-950/80 to-slate-900/90 border-amber-500/60 text-amber-300'
              }`}
            >
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-3 bg-cyan-400 animate-pulse rounded-full"></span>
                <span className="w-1.5 h-5 bg-cyan-400 animate-pulse delay-75 rounded-full"></span>
                <span className="w-1.5 h-2 bg-cyan-400 animate-pulse delay-150 rounded-full"></span>
              </div>
              <div className="text-xs">
                <span className="font-bold text-white">
                  {getAgentMeta(thinkingState.agentId).name}
                </span>{' '}
                <span className="text-slate-300">is</span>{' '}
                <span className="font-semibold text-cyan-300 uppercase tracking-wider text-[11px]">
                  {thinkingState.step === 'retrieving' && 'searching MongoDB Atlas Vector Memory...'}
                  {thinkingState.step === 'deliberating' && 'deliberating next response (Gemini Pro)...'}
                  {thinkingState.step === 'reflecting' && 'extracting metacognitive reflection (Gemini Flash)...'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating "New Messages Below" pill if auto-scroll is off */}
      {hasNewMessagesBelow && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-600 text-white font-semibold text-xs shadow-xl shadow-indigo-600/40 hover:bg-indigo-500 transition-all animate-bounce"
        >
          <ArrowDownCircle className="w-4 h-4" />
          <span>New Turns Below &bull; Click to View</span>
        </button>
      )}

      {session && (
        <ForkCompareModal
          isOpen={isCompareModalOpen}
          onClose={() => setIsCompareModalOpen(false)}
          currentSession={session}
          currentTurns={turns}
          currentReflections={reflections}
        />
      )}
    </div>
  );

  function renderTurnCard(turn: IRawTurn, isAgentA: boolean) {
    if (turn.turnType === 'emergent_forged') {
      return (
        <div
          key={`turn-emergent-${turn.turnIndex}`}
          className="w-full my-1.5 flex flex-col items-center animate-fade-in"
        >
          <div className="w-full rounded-xl px-4 py-3 border border-purple-500/50 bg-gradient-to-r from-purple-950/70 via-slate-900/90 to-indigo-950/60 shadow-lg flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-purple-100">
              <Sparkles className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{turn.message}</span>
            </div>
            <span className="text-[10px] text-purple-300/80 font-mono shrink-0">
              Turn #{turn.turnIndex + 1}
            </span>
          </div>
        </div>
      );
    }

    if (turn.turnType === 'emergent_rejected') {
      return (
        <div
          key={`turn-emergent-rej-${turn.turnIndex}`}
          className="w-full my-1 flex flex-col items-center animate-fade-in"
        >
          <div className="w-full rounded-xl px-3.5 py-2 border border-slate-700/70 bg-slate-900/70 flex items-center justify-between gap-3 text-[11px] text-slate-400">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{turn.message}</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono shrink-0">
              Turn #{turn.turnIndex + 1}
            </span>
          </div>
        </div>
      );
    }

    if (turn.turnType === 'consequence') {
      return (
        <div
          key={`turn-consequence-${turn.turnIndex}`}
          className="w-full my-1.5 flex flex-col items-center animate-fade-in"
        >
          <div className="w-full rounded-xl px-4 py-2.5 border border-amber-500/50 bg-gradient-to-r from-amber-950/60 via-slate-900/90 to-amber-950/60 shadow-lg flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-200 font-mono">
              <Zap className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-semibold">{turn.message}</span>
            </div>
            <span className="text-[10px] font-mono text-amber-400/70 shrink-0">
              T#{turn.turnIndex + 1}
            </span>
          </div>
        </div>
      );
    }

    if (turn.turnType === 'silence') {
      return (
        <div
          key={`turn-silence-${turn.turnIndex}`}
          className="w-full my-1 flex flex-col items-center animate-fade-in"
        >
          <div className="w-full rounded-xl px-4 py-2 border border-slate-700/60 bg-slate-900/60 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>{turn.message}</span>
            </div>
            <span className="text-[10px] font-mono text-slate-500 shrink-0">
              T#{turn.turnIndex + 1}
            </span>
          </div>
        </div>
      );
    }

    if (turn.sender === 'oracle') {
      const ch = turn.channelType || 'NEUTRAL_TELEMETRY';
      const channelMeta =
        ch === 'VERIFIED_ALLY'
          ? {
              label: turn.oracleSpeaker ? `Verified Ally — ${turn.oracleSpeaker}` : 'Verified Ally',
              badge: 'Authenticated Ally',
              border: 'border-emerald-500/50',
              bg: 'from-[#071E1A] via-[#061412] to-[#030A09]',
              glow: 'bg-emerald-500/15',
              divider: 'border-emerald-500/25',
              iconBox: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
              titleText: 'text-emerald-300',
              pill: 'bg-emerald-950/80 text-emerald-300 border-emerald-800/60',
              timeText: 'text-emerald-400/80',
            }
          : ch === 'UNKNOWN_SIGNAL'
            ? {
                label: turn.oracleSpeaker ? `Unverified Signal — ${turn.oracleSpeaker}` : 'Unverified Signal',
                badge: 'Unknown Origin',
                border: 'border-amber-500/50',
                bg: 'from-[#221707] via-[#150E05] to-[#0B0702]',
                glow: 'bg-amber-500/15',
                divider: 'border-amber-500/25',
                iconBox: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
                titleText: 'text-amber-300',
                pill: 'bg-amber-950/80 text-amber-300 border-amber-800/60',
                timeText: 'text-amber-400/80',
              }
            : ch === 'HOSTILE_BROADCAST'
              ? {
                  label: turn.oracleSpeaker ? `Hostile Broadcast — ${turn.oracleSpeaker}` : 'Hostile Broadcast',
                  badge: 'Hostile Ultimatum',
                  border: 'border-rose-500/50',
                  bg: 'from-[#260912] via-[#18060B] to-[#0D0306]',
                  glow: 'bg-rose-500/15',
                  divider: 'border-rose-500/25',
                  iconBox: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
                  titleText: 'text-rose-300',
                  pill: 'bg-rose-950/80 text-rose-300 border-rose-800/60',
                  timeText: 'text-rose-400/80',
                }
              : {
                  label: turn.oracleSpeaker ? `External Oracle — ${turn.oracleSpeaker}` : 'External Oracle Intervention',
                  badge: 'Sensor Telemetry',
                  border: 'border-fuchsia-500/50',
                  bg: 'from-[#1E0926] via-[#14061A] to-[#0A020E]',
                  glow: 'bg-fuchsia-500/15',
                  divider: 'border-fuchsia-500/25',
                  iconBox: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40',
                  titleText: 'text-fuchsia-300',
                  pill: 'bg-fuchsia-950/80 text-fuchsia-300 border-fuchsia-800/60',
                  timeText: 'text-fuchsia-400/80',
                };

      const audienceLabel =
        Array.isArray(turn.oracleAudience) && turn.oracleAudience.length > 0
          ? turn.oracleAudience
              .map((id) => councilRoster.find((r) => r.id === id)?.name || id)
              .join(', ')
          : null;

      return (
        <div
          key={`turn-oracle-${turn.turnIndex}`}
          className="w-full my-2 flex flex-col items-center animate-fade-in"
        >
          <div className={`w-full rounded-2xl p-4 md:p-5 border ${channelMeta.border} bg-gradient-to-br ${channelMeta.bg} shadow-xl relative overflow-hidden`}>
            <div className={`absolute -top-12 -right-12 w-32 h-32 rounded-full ${channelMeta.glow} blur-2xl pointer-events-none`} />
            <div className={`flex flex-wrap items-center justify-between gap-3 mb-2 pb-2 border-b ${channelMeta.divider} text-xs`}>
              <div className="flex flex-wrap items-center gap-2">
                <div className={`w-6 h-6 rounded-lg border flex items-center justify-center ${channelMeta.iconBox}`}>
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <span className={`font-extrabold tracking-wide uppercase text-[11px] ${channelMeta.titleText}`}>
                  {channelMeta.label}
                </span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full border font-mono ${channelMeta.pill}`}>
                  {channelMeta.badge}
                </span>
                {audienceLabel && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-900/80 text-slate-300 border border-slate-700 font-mono">
                    To: {audienceLabel}
                  </span>
                )}
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] ${channelMeta.timeText}`}>
                <Clock className="w-3 h-3" />
                <span>{new Date(turn.timestamp).toLocaleTimeString()}</span>
              </div>
            </div>
            <FormattedMessage
              content={turn.message}
              className="text-[13.5px] text-fuchsia-100 font-medium italic selection:bg-fuchsia-500/40"
            />
            <div className="mt-2 text-[10px] text-fuchsia-400/70 font-mono">
              &bull; Injected by External Observer into Atlas Vector Memory
            </div>
          </div>
        </div>
      );
    }

    const isExpanded = !!expandedMemories[turn.turnIndex];
    const hasMemories = turn.retrievedMemories && turn.retrievedMemories.length > 0;
    const isHighlighted = highlightedTurnIndex === turn.turnIndex;
    const wordCount = turn.message.trim().split(/\s+/).length;
    const agentMeta = getAgentMeta(turn.sender);
    const turnRefl = reflectionByTurn.get(turn.turnIndex);

    return (
      <div
        key={`turn-${turn.turnIndex}`}
        ref={(el) => {
          turnRefs.current[turn.turnIndex] = el;
        }}
        className={`flex flex-col transition-all duration-300 ${
          layoutMode === 'thread'
            ? isAgentA
              ? 'items-start pr-4 md:pr-14'
              : 'items-end pl-4 md:pl-14'
            : 'w-full'
        } ${isHighlighted ? 'scale-[1.01]' : ''}`}
      >
        <div
          className={`w-full rounded-2xl p-4 md:p-5 border shadow-xl transition-all ${
            isHighlighted
              ? 'ring-2 ring-cyan-400 border-cyan-400 bg-slate-900/90'
              : turn.sender === 'agent_a'
              ? 'bg-gradient-to-br from-[#121627] via-[#0F1422] to-[#0A0D17] border-indigo-500/35 hover:border-indigo-500/60'
              : turn.sender === 'agent_b'
              ? 'bg-gradient-to-br from-[#1C1713] via-[#161210] to-[#0E0C0B] border-amber-500/35 hover:border-amber-500/60'
              : 'bg-gradient-to-br from-[#0F1F1B] via-[#0B1715] to-[#070E0D] border-emerald-500/35 hover:border-emerald-500/60'
          }`}
        >
          {/* Card Header */}
          <div className="flex items-center justify-between gap-3 mb-2.5 pb-2.5 border-b border-slate-800/70 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs border"
                style={{
                  backgroundColor: `${agentMeta.colorTheme || '#10B981'}25`,
                  borderColor: `${agentMeta.colorTheme || '#10B981'}60`,
                  color: agentMeta.colorTheme || '#10B981',
                }}
              >
                {agentMeta.label}
              </div>
              <span className="font-bold truncate text-slate-100">
                {agentMeta.name}
              </span>
              <span className="mono-text text-[10px] px-2 py-0.5 rounded-full bg-slate-800/80 text-slate-400 border border-slate-700/60 shrink-0">
                Turn #{turn.turnIndex + 1}
              </span>
            </div>

            <div className="flex items-center gap-2 text-slate-500 text-[11px] shrink-0">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {new Date(turn.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
              {/* Fork from Turn Button */}
              {onForkTurn && (
                <button
                  onClick={() => {
                    setForkingTurnIndex(forkingTurnIndex === turn.turnIndex ? null : turn.turnIndex);
                    setForkPrompt('');
                  }}
                  className="p-1 rounded hover:bg-cyan-950/60 text-slate-400 hover:text-cyan-300 transition-colors"
                  title="Fork counterfactual timeline from this turn"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                </button>
              )}
              {/* Copy Button */}
              <button
                onClick={() => handleCopy(turn.message, turn.turnIndex)}
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                title="Copy turn message"
              >
                {copiedTurnIndex === turn.turnIndex ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Semantic Event / Action Callout Strip */}
          {((turn.action && !['NONE', 'SPEAK', 'STAY_SILENT'].includes(turn.action.toUpperCase())) ||
            turn.isBluff ||
            turn.isSilentAction ||
            turn.whisperTo) && (
            <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
              {turn.action && !['NONE', 'SPEAK', 'STAY_SILENT'].includes(turn.action.toUpperCase()) && (
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border ${
                    turn.actionApplied
                      ? 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
                      : 'bg-rose-950/70 text-rose-300 border-rose-500/40'
                  }`}
                >
                  ACTION: {turn.action} ({turn.actionApplied ? 'APPLIED' : 'BLOCKED'})
                </span>
              )}
              {turn.isBluff && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-rose-950/80 text-rose-300 border border-rose-500/50">
                  UNEXECUTED BLUFF
                </span>
              )}
              {turn.isSilentAction && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-purple-950/70 text-purple-300 border border-purple-500/40">
                  ACTED SILENTLY
                </span>
              )}
              {turn.whisperTo && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-indigo-950/70 text-indigo-300 border border-indigo-500/40">
                  Whisper &rarr; {turn.whisperTo}
                </span>
              )}
            </div>
          )}

          {/* Expandable Private Thought */}
          {turn.privateThought && (
            <div className="mb-3">
              <button
                onClick={() =>
                  setExpandedThoughts((prev) => ({ ...prev, [turn.turnIndex]: !prev[turn.turnIndex] }))
                }
                className="flex items-center gap-1.5 text-[11px] font-mono text-purple-300/90 hover:text-purple-200 transition-colors"
              >
                <Brain className="w-3.5 h-3.5 text-purple-400" />
                <span>Private Thought</span>
                {showAllThoughts || expandedThoughts[turn.turnIndex] ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
              {(showAllThoughts || expandedThoughts[turn.turnIndex]) && (
                <div className="mt-1.5 p-2.5 rounded-xl bg-purple-950/30 border border-purple-500/30 text-xs text-purple-200/90 italic font-mono">
                  {turn.privateThought}
                </div>
              )}
            </div>
          )}

          {/* Inline Counterfactual Fork Prompt */}
          {forkingTurnIndex === turn.turnIndex && onForkTurn && (
            <div className="mb-3 p-2.5 rounded-xl bg-cyan-950/30 border border-cyan-500/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 animate-fade-in">
              <input
                type="text"
                value={forkPrompt}
                onChange={(e) => setForkPrompt(e.target.value)}
                placeholder="Optional counterfactual intervention at fork..."
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    onForkTurn(turn.turnIndex, forkPrompt);
                    setForkingTurnIndex(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1"
                >
                  <GitBranch className="w-3 h-3" /> Create Branch
                </button>
                <button
                  onClick={() => setForkingTurnIndex(null)}
                  className="px-2 py-1.5 rounded-lg text-slate-400 hover:text-white text-xs"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Turn Message Body with LaTeX Math Rendering */}
          <FormattedMessage
            content={turn.message}
            className="text-[13.5px] text-slate-100 font-normal selection:bg-indigo-500/40"
          />

          {/* Slim Footer Metadata Row */}
          <div className="mt-3 pt-2 border-t border-slate-800/50 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
            <div className="flex items-center gap-2">
              {turn.source && (
                <span
                  className={`px-1.5 py-0.5 rounded uppercase border ${
                    turn.source === 'fallback'
                      ? 'bg-amber-950/50 text-amber-300 border-amber-500/30'
                      : 'bg-emerald-950/40 text-emerald-300/90 border-emerald-500/30'
                  }`}
                >
                  {turn.source === 'fallback' ? 'FALLBACK' : turn.modelUsed || 'LIVE'}
                </span>
              )}
              <span>{wordCount}w</span>
            </div>
            {turnRefl && (
              <div
                className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-900/80 border border-slate-800"
                title={turnRefl.refereeCritique || 'Automated Referee Evaluation'}
              >
                {turnRefl.ruleCompliance === false ? (
                  <ShieldAlert className="w-3 h-3 text-rose-400" />
                ) : (
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                )}
                <span className="text-cyan-300">N:{Math.round((turnRefl.noveltyScore ?? 0.72) * 100)}%</span>
                <span className="text-indigo-300">R:{Math.round((turnRefl.rigorScore ?? 0.75) * 100)}%</span>
              </div>
            )}
          </div>

          {/* Vector Memory Recall Accordion with Similarity Bars */}
          {hasMemories && (
            <div className="mt-3.5 pt-2.5 border-t border-slate-800/80">
              <button
                onClick={() => toggleMemory(turn.turnIndex)}
                className="flex items-center justify-between w-full text-left text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors py-1 group"
              >
                <div className="flex items-center gap-2">
                  <Database className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-cyan-300 font-mono text-[11px]">
                    Atlas Vector Search Recall ({turn.retrievedMemories.length} memories)
                  </span>
                </div>
                {isExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400 group-hover:text-white" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-white" />
                )}
              </button>

              {isExpanded && (
                <div className="mt-2.5 space-y-2 animate-fade-in">
                  {turn.retrievedMemories.map((mem, idx) => {
                    const pct = Math.min(100, Math.max(0, mem.similarityScore * 100));
                    return (
                      <div
                        key={`mem-${idx}`}
                        className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono text-cyan-400 font-bold uppercase">
                            Memory #{idx + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            {/* Visual Similarity Meter Bar */}
                            <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden hidden sm:block">
                              <div
                                className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="mono-text text-[10px] px-2 py-0.5 rounded-md bg-cyan-950/80 text-cyan-300 border border-cyan-800/60 font-semibold">
                              Cosine: {pct.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                        <p className="text-slate-300 text-[12px] italic pl-2 border-l-2 border-cyan-500/60">
                          "{mem.insight}"
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
};
