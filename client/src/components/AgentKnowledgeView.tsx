import React, { useState, useEffect } from 'react';
import {
  Brain,
  Bot,
  Database,
  Sparkles,
  TrendingUp,
  ShieldCheck,
  Search,
  BookOpen,
  ArrowRight,
  Layers,
  Activity,
  Zap,
  Clock,
  Compass,
} from 'lucide-react';
import { ISession, IRawTurn, IAgentReflection } from '../types';
import { FormattedMessage } from './FormattedMessage';

interface AgentKnowledgeViewProps {
  session: ISession | null;
  turns: IRawTurn[];
  reflections: IAgentReflection[];
}

export const AgentKnowledgeView: React.FC<AgentKnowledgeViewProps> = ({
  session,
  turns,
  reflections,
}) => {
  const [selectedAgent, setSelectedAgent] = useState<string>('agent_a');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [localStatusOverrides, setLocalStatusOverrides] = useState<Record<number, 'active' | 'challenged' | 'deprecated'>>({});

  if (!session) {
    return (
      <div className="flex flex-col items-center justify-center h-[500px] text-slate-400">
        <Brain className="w-12 h-12 text-slate-600 mb-3 animate-pulse" />
        <p className="text-sm">No active session loaded to inspect agent knowledge.</p>
      </div>
    );
  }

  const councilList = [
    { id: 'agent_a', ...session.agentConfig.agentA },
    { id: 'agent_b', ...session.agentConfig.agentB },
    ...(session.agentConfig.extraAgents || []).map((a, idx) => ({
      id: a.id || `agent_${String.fromCharCode(99 + idx)}`,
      ...a,
    })),
  ];

  const activeAgentConfig = councilList.find((a) => a.id === selectedAgent) || session.agentConfig.agentA;
  const isGenesis = session.topic.toLowerCase().includes('genesis') || session.topic.toLowerCase().includes('tabula');

  const handleAxiomStatusChange = async (turnIndex: number, axiomStatus: 'active' | 'challenged' | 'deprecated') => {
    setLocalStatusOverrides((prev) => ({ ...prev, [turnIndex]: axiomStatus }));
    try {
      await fetch(`/api/sessions/${session._id}/axioms/${turnIndex}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          axiomStatus,
          challengedBy: 'researcher',
          challengeReason:
            axiomStatus === 'deprecated'
              ? 'Deprecated by researcher during axiom review.'
              : axiomStatus === 'challenged'
                ? 'Flagged for empirical re-evaluation.'
                : '',
        }),
      });
    } catch (err) {
      console.error('Failed to update axiom status:', err);
    }
  };

  // Filter reflections by this agent (excluding seeded world lore chunks from turn axiom list)
  const agentReflections = reflections.filter((r) => r.agentId === selectedAgent && !r.isLoreMemory && r.turnIndex >= 0);
  const agentTurns = turns.filter((t) => t.sender === selectedAgent);
  const oracleTurns = turns.filter((t) => t.sender === 'oracle');

  // Collect all recalled vector memories by this agent
  const recalledMemories: Array<{ turnIndex: number; insight: string; similarityScore: number }> = [];
  agentTurns.forEach((t) => {
    if (t.retrievedMemories && t.retrievedMemories.length > 0) {
      t.retrievedMemories.forEach((m) => {
        recalledMemories.push({
          turnIndex: t.turnIndex,
          insight: m.insight,
          similarityScore: m.similarityScore,
        });
      });
    }
  });

  // Calculate metrics
  const latestReflection = agentReflections.length > 0 ? agentReflections[agentReflections.length - 1] : null;
  const avgConvergence =
    agentReflections.length > 0
      ? (agentReflections.reduce((acc, r) => acc + r.convergenceScore, 0) / agentReflections.length) * 100
      : 50;

  // Filtered axioms list
  const filteredAxioms = agentReflections.filter((r) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return r.insight.toLowerCase().includes(query) || r.deltaStance.toLowerCase().includes(query);
  });

  return (
    <div className="flex flex-col gap-6 w-full animate-fade-in">
      {/* Top Bar: Agent Switcher & Role Badges */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-600/20 text-indigo-300 border border-indigo-500/30">
            <Brain className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Agent Cognitive Dossier & Knowledge Base</h2>
            <p className="text-xs text-slate-400">
              Live synthesized worldview, formulated axioms, and vector memory state
            </p>
          </div>
        </div>

        {/* Agent Toggle Pills */}
        <div className="flex flex-wrap items-center gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
          {councilList.map((ag) => (
            <button
              key={ag.id}
              onClick={() => setSelectedAgent(ag.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
                selectedAgent === ag.id
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{ag.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* High-Level Cognitive Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Formulated Axioms */}
        <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/80 flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Axioms Formulated</span>
            <div className="text-2xl font-extrabold text-white">{agentReflections.length}</div>
            <span className="text-[11px] text-indigo-400">Committed to Atlas Memory</span>
          </div>
          <div className="p-3 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <BookOpen className="w-6 h-6" />
          </div>
        </div>

        {/* Current Convergence Resonance */}
        <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/80 flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Cognitive Resonance</span>
            <div className="text-2xl font-extrabold text-emerald-400">{avgConvergence.toFixed(1)}%</div>
            <span className="text-[11px] text-emerald-400/80">Mean Dialectic Agreement</span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        {/* Recalled Memory Count */}
        <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/80 flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Memories Recalled</span>
            <div className="text-2xl font-extrabold text-cyan-400">{recalledMemories.length}</div>
            <span className="text-[11px] text-cyan-400/80">Via Cosine Similarity Search</span>
          </div>
          <div className="p-3 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <Database className="w-6 h-6" />
          </div>
        </div>

        {/* Perturbations Assimilated */}
        <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/80 flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">External Shocks</span>
            <div className="text-2xl font-extrabold text-fuchsia-400">{oracleTurns.length}</div>
            <span className="text-[11px] text-fuchsia-400/80">Oracle Interventions Handled</span>
          </div>
          <div className="p-3 rounded-xl bg-fuchsia-500/10 text-fuchsia-400 border border-fuchsia-500/20">
            <Sparkles className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Worldview Transformation Bridge: Baseline Genesis vs. Current Understanding */}
      <div className="p-5 rounded-2xl bg-slate-900/50 border border-slate-800 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <Compass className="w-4 h-4 text-indigo-400" />
          <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
            Cognitive Evolution Horizon (Genesis Instinct ➔ Current Synthesized Worldview)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Baseline Premise Card */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-400">
              <span className="uppercase tracking-wider">Foundational Awakening Instinct</span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">Turn 0</span>
            </div>
            <div className="text-xs text-slate-300 leading-relaxed italic border-l-2 border-slate-700 pl-3">
              <FormattedMessage content={activeAgentConfig.corePremise} />
            </div>
          </div>

          {/* Current Synthesized State Card */}
          <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-950/30 to-slate-950/70 border border-indigo-500/30 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-300">
              <span className="uppercase tracking-wider">Current Synthesized Stance</span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-900/50 text-indigo-300 font-mono">
                Turn #{turns.length}
              </span>
            </div>
            <div className="text-xs text-slate-200 leading-relaxed font-medium border-l-2 border-indigo-500 pl-3">
              <FormattedMessage
                content={latestReflection ? latestReflection.deltaStance : 'Awaiting initial discourse turn synthesis...'}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Formulated Axioms & Core Knowledge Catalog */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">
              Formulated Axioms & Mutual Truths Catalog ({filteredAxioms.length})
            </h3>
          </div>

          {/* Search/Filter Bar */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search concepts or axioms..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {filteredAxioms.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-slate-900/20 border border-slate-800 text-slate-400 text-xs">
            No axioms formulated matching "{searchQuery}".
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredAxioms.map((ref, idx) => {
              const status = localStatusOverrides[ref.turnIndex] || ref.axiomStatus || 'active';
              return (
                <div
                  key={`axiom-${idx}`}
                  className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 group ${
                    status === 'deprecated'
                      ? 'bg-rose-950/15 border-rose-500/30 opacity-75'
                      : status === 'challenged'
                        ? 'bg-amber-950/15 border-amber-500/40'
                        : 'bg-slate-900/50 border-slate-800/80 hover:border-indigo-500/40'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-bold">
                          Axiom #{ref.turnIndex + 1}
                        </span>
                        <span
                          className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                            status === 'deprecated'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : status === 'challenged'
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-400 font-semibold">
                        {(ref.convergenceScore * 100).toFixed(0)}% Resonance
                      </span>
                    </div>

                    <h4 className={`text-xs font-bold transition-colors ${status === 'deprecated' ? 'line-through text-slate-400' : 'text-white group-hover:text-indigo-200'}`}>
                      <FormattedMessage content={ref.insight} />
                    </h4>

                    <div className="text-[11px] text-slate-400 leading-relaxed border-l-2 border-slate-700 pl-2">
                      <strong className="text-slate-300">Stance Shift: </strong>
                      <FormattedMessage content={ref.deltaStance} className="inline" />
                    </div>

                    {ref.challengeReason && status !== 'active' && (
                      <div className="text-[10px] text-amber-300/90 bg-amber-950/30 border border-amber-500/20 rounded-lg px-2 py-1">
                        Contested ({ref.challengedBy || 'peer'}): {ref.challengeReason}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-500 pt-2 border-t border-slate-800/60 font-mono">
                    <div className="flex items-center gap-1.5">
                      {status !== 'challenged' && (
                        <button
                          onClick={() => handleAxiomStatusChange(ref.turnIndex, 'challenged')}
                          className="px-1.5 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/25 text-amber-300 border border-amber-500/20"
                        >
                          Challenge
                        </button>
                      )}
                      {status !== 'deprecated' && (
                        <button
                          onClick={() => handleAxiomStatusChange(ref.turnIndex, 'deprecated')}
                          className="px-1.5 py-0.5 rounded bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 border border-rose-500/20"
                        >
                          Deprecate
                        </button>
                      )}
                      {status !== 'active' && (
                        <button
                          onClick={() => handleAxiomStatusChange(ref.turnIndex, 'active')}
                          className="px-1.5 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/20"
                        >
                          Restore
                        </button>
                      )}
                    </div>
                    <span className="flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" />
                      {new Date(ref.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recalled Atlas Vector Memories Bank */}
      {recalledMemories.length > 0 && (
        <div className="space-y-3 pt-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">
              Episodic Memories Activated via Cosine Similarity ({recalledMemories.length})
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {recalledMemories.slice(-6).map((mem, idx) => (
              <div
                key={`recalled-${idx}`}
                className="p-3 rounded-xl bg-slate-900/40 border border-slate-800 text-xs flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-cyan-400 font-bold">Activated in Turn #{mem.turnIndex + 1}</span>
                  <span className="px-1.5 py-0.5 rounded bg-cyan-950/80 text-cyan-300 border border-cyan-800/60 font-bold">
                    {(mem.similarityScore * 100).toFixed(1)}% Sim
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 italic line-clamp-3">"{mem.insight}"</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default AgentKnowledgeView;
