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
  onForkTurn?: (turnIndex: number, interventionMessage?: string) => void;
  onStart?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onStep?: () => void;
  onOpenInterventionModal?: () => void;
  onExtendSession?: () => void;
}

export const ArenaView: React.FC<ArenaViewProps> = ({
  session,
  turns,
  reflections = [],
  thinkingState,
  highlightedTurnIndex,
  onForkTurn,
  onStart,
  onPause,
  onResume,
  onStep,
  onOpenInterventionModal,
  onExtendSession,
}) => {
  const [expandedMemories, setExpandedMemories] = useState<Record<number, boolean>>({});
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
  const prevTurnCountRef = useRef<number>(turns.length);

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
      {/* Arena Sub-header & Toolbar */}
      <div className="border-b border-slate-800/80 bg-slate-900/60 p-3 flex flex-wrap items-center justify-between gap-3">
        {/* Agent Identity Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {councilRoster.map((ag, idx) => (
            <React.Fragment key={ag.id}>
              {idx > 0 && <span className="text-slate-600 font-mono text-[10px]">vs</span>}
              <div
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs"
                style={{
                  backgroundColor: `${ag.colorTheme || '#6366F1'}15`,
                  borderColor: `${ag.colorTheme || '#6366F1'}55`,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full animate-pulse"
                  style={{ backgroundColor: ag.colorTheme || '#6366F1' }}
                />
                <span className="font-bold text-slate-100">{ag.name}</span>
                {ag.privateBrief && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-900/80 text-slate-400 border border-slate-700" title="Has Private Brief">
                    SECRET
                  </span>
                )}
              </div>
            </React.Fragment>
          ))}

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
        </div>

        {/* View Controls & Auto-scroll Lock */}
        <div className="flex items-center gap-2">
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

          {/* Fullscreen Mode Toggle */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
              isFullscreen
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border-slate-700/50'
            }`}
            title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen Chat Mode'}
          >
            {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>
        </div>

        {/* Fullscreen Quick Action Bar (Start/Pause, Step, Intervene, Extend) */}
        {isFullscreen && session && (
          <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
              <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-200">
                Turn {session.currentTurn} / {session.maxTurns}
              </span>
              <span className="uppercase text-[10px] px-2 py-0.5 rounded bg-indigo-950/60 border border-indigo-500/30 text-indigo-300">
                {session.status}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {session.status === 'INITIALIZING' && onStart && (
                <button
                  onClick={onStart}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors"
                >
                  <Play className="w-3 h-3 fill-white" /> Start
                </button>
              )}
              {session.status === 'RUNNING' && onPause && (
                <button
                  onClick={onPause}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold transition-colors"
                >
                  <Pause className="w-3 h-3 fill-white" /> Pause
                </button>
              )}
              {session.status === 'PAUSED' && onResume && (
                <button
                  onClick={onResume}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors"
                >
                  <Play className="w-3 h-3 fill-white" /> Resume
                </button>
              )}
              {(session.status === 'INITIALIZING' || session.status === 'PAUSED') && onStep && (
                <button
                  onClick={onStep}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition-colors"
                >
                  <SkipForward className="w-3 h-3 text-cyan-400" /> Step (+1)
                </button>
              )}
              {onOpenInterventionModal && (
                <button
                  onClick={onOpenInterventionModal}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-fuchsia-600/20 hover:bg-fuchsia-600/35 text-fuchsia-300 border border-fuchsia-500/40 text-[11px] font-bold transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-fuchsia-400" /> Intervene
                </button>
              )}
              {onExtendSession && (
                <button
                  onClick={onExtendSession}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-semibold transition-colors"
                >
                  <PlusCircle className="w-3 h-3" /> Extend (+6)
                </button>
              )}
            </div>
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
          <div className="flex flex-col items-center justify-center h-full text-center py-20 text-slate-400 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 shadow-inner">
              <Network className="w-7 h-7 text-indigo-400/70" />
            </div>
            <div className="max-w-md">
              <h4 className="text-base font-bold text-slate-100">
                {isGenesis ? 'Emergent Intelligence Ready' : 'Dialectic Arena Initialized'}
              </h4>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Click <span className="text-emerald-400 font-semibold">Start Dialectic</span> to begin autonomous multi-turn discourse, or use <span className="text-cyan-400 font-semibold">Step Turn</span> to execute one turn at a time.
              </p>
            </div>
          </div>
        )}

        {/* Render turns according to layout mode: thread vs split */}
        {layoutMode === 'split' ? (
          /* Dual-Column Split Screen */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Agent A Column */}
            <div className="space-y-4">
              <div className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider px-2 py-1 bg-indigo-950/30 rounded-lg border border-indigo-900/40 flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5" />
                <span>{agentA.name} Stream</span>
              </div>
              {turns
                .filter((t) => t.sender === 'agent_a')
                .map((turn) => renderTurnCard(turn, true))}
            </div>

            {/* Agent B Column */}
            <div className="space-y-4">
              <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider px-2 py-1 bg-amber-950/30 rounded-lg border border-amber-900/40 flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5" />
                <span>{agentB.name} Stream</span>
              </div>
              {turns
                .filter((t) => t.sender === 'agent_b')
                .map((turn) => renderTurnCard(turn, false))}
            </div>
          </div>
        ) : (
          /* Thread Interleaved Feed */
          turns.map((turn) => renderTurnCard(turn, turn.sender === 'agent_a'))
        )}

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
    if (turn.sender === 'oracle') {
      return (
        <div
          key={`turn-oracle-${turn.turnIndex}`}
          className="w-full my-2 flex flex-col items-center animate-fade-in"
        >
          <div className="w-full rounded-2xl p-4 md:p-5 border border-fuchsia-500/50 bg-gradient-to-br from-[#1E0926] via-[#14061A] to-[#0A020E] shadow-xl shadow-fuchsia-950/40 relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-fuchsia-500/15 blur-2xl pointer-events-none" />
            <div className="flex items-center justify-between gap-3 mb-2 pb-2 border-b border-fuchsia-500/25 text-xs">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 flex items-center justify-center">
                  <Sparkles className="w-3.5 h-3.5 text-fuchsia-300" />
                </div>
                <span className="font-extrabold text-fuchsia-300 tracking-wide uppercase text-[11px]">
                  External Oracle Intervention
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-fuchsia-950/80 text-fuchsia-300 border border-fuchsia-800/60 font-mono">
                  Reality Perturbation
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-fuchsia-400/80 text-[11px]">
                <Clock className="w-3 h-3 text-fuchsia-400" />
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
              {turn.source && (
                <span
                  className={`hidden md:inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono uppercase border ${
                    turn.source === 'fallback'
                      ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                      : 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                  }`}
                  title={turn.modelUsed ? `Model: ${turn.modelUsed}` : 'Generation source'}
                >
                  {turn.source === 'fallback' ? 'SCRIPTED FALLBACK' : `LIVE${turn.modelUsed ? `: ${turn.modelUsed}` : ''}`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-slate-500 text-[11px] shrink-0">
              {turnRefl && (
                <div
                  className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-900/90 border border-slate-700/70 text-[10px] font-mono"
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
              <span className="text-[10px] font-mono text-slate-400 hidden sm:inline">
                {wordCount}w
              </span>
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
