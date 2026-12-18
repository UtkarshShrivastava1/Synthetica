import React, { useState, useMemo } from 'react';
import {
  Eye,
  TrendingUp,
  Sparkles,
  Compass,
  Lightbulb,
  Search,
  Copy,
  Check,
  Zap,
  Filter,
  Layers,
  Award,
} from 'lucide-react';
import { IAgentReflection, ISession } from '../types';
import { FormattedMessage } from './FormattedMessage';

interface MindInspectorProps {
  reflections: IAgentReflection[];
  session: ISession | null;
  onSelectTurn?: (turnIndex: number) => void;
}

export const MindInspector: React.FC<MindInspectorProps> = ({
  reflections,
  session,
  onSelectTurn,
}) => {
  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const agentAName = session?.agentConfig?.agentA?.name || 'Agent A';
  const agentBName = session?.agentConfig?.agentB?.name || 'Agent B';
  const agentFilterOptions = [
    { id: 'agent_a', label: 'A', name: agentAName },
    { id: 'agent_b', label: 'B', name: session?.agentConfig?.agentB?.name || 'Agent B' },
    ...(session?.agentConfig?.extraAgents || []).map((ag, idx) => ({
      id: ag.id || `agent_${String.fromCharCode(99 + idx)}`,
      label: String.fromCharCode(67 + idx),
      name: ag.name,
    })),
  ];

  const isGenesis =
    session?.topic.toLowerCase().includes('genesis') ||
    session?.topic.toLowerCase().includes('first contact') ||
    agentAName.toLowerCase().includes('mind');

  const filteredReflections = useMemo(() => {
    return reflections.filter((r) => {
      const matchesAgent = selectedAgentFilter === 'all' || r.agentId === selectedAgentFilter;
      const matchesSearch =
        searchQuery.trim() === '' ||
        r.insight.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.deltaStance.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesAgent && matchesSearch;
    });
  }, [reflections, selectedAgentFilter, searchQuery]);

  const handleCopyInsight = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const highResonanceCount = reflections.filter((r) => r.convergenceScore >= 0.85).length;

  const getScoreColor = (score: number) => {
    if (score >= 0.85) return 'text-emerald-400 bg-emerald-500/15 border-emerald-500/40';
    if (score >= 0.65) return 'text-cyan-400 bg-cyan-500/15 border-cyan-500/40';
    if (score >= 0.45) return 'text-amber-400 bg-amber-500/15 border-amber-500/40';
    return 'text-rose-400 bg-rose-500/15 border-rose-500/40';
  };

  return (
    <div className="flex flex-col h-full bg-[#0B0F19]/95 border border-slate-800/90 rounded-2xl overflow-hidden shadow-2xl">
      {/* Top Header */}
      <div className="p-3.5 border-b border-slate-800/80 bg-slate-900/60 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-100 tracking-wide uppercase flex items-center gap-1.5">
                <span>Metacognitive Mind Inspector</span>
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"></span>
              </h3>
              <span className="text-[10px] text-slate-400">
                {isGenesis ? 'Discovered Ontological Axioms' : 'Delta Stances & Vector Insights'} ({reflections.length})
              </span>
            </div>
          </div>

          {/* Quick Metrics Badges */}
          <div className="flex items-center gap-1.5">
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/80 border border-slate-700/60 text-[10px] font-mono text-cyan-300">
              <Zap className="w-3 h-3 text-cyan-400" />
              {highResonanceCount} High
            </span>
          </div>
        </div>

        {/* Search Bar & Agent Filter Tabs */}
        <div className="flex items-center gap-2 pt-1">
          {/* Keyword Search */}
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search concepts or shifts..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500/80"
            />
          </div>

          {/* Agent Filter Buttons */}
          <div className="flex items-center bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 text-[10px]">
            <button
              onClick={() => setSelectedAgentFilter('all')}
              className={`px-2 py-1 rounded-md font-medium transition-colors ${
                selectedAgentFilter === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All
            </button>
            {agentFilterOptions.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setSelectedAgentFilter(opt.id)}
                title={opt.name}
                className={`px-2 py-1 rounded-md font-medium transition-colors ${
                  selectedAgentFilter === opt.id
                    ? 'bg-indigo-600/40 text-indigo-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Stream of Reflection Cards */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {filteredReflections.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-16 text-slate-500 space-y-2">
            <Compass className="w-8 h-8 text-slate-600 stroke-[1.5]" />
            <p className="text-xs font-semibold text-slate-400">
              {searchQuery ? 'No reflections matched your search.' : 'Awaiting introspective reflection pass...'}
            </p>
            <p className="text-[11px] text-slate-500 max-w-xs">
              Gemini Flash metacognitively audits each speech turn to extract stance drifts and convergence scores.
            </p>
          </div>
        ) : (
          [...filteredReflections].reverse().map((ref) => {
            const isAgentA = ref.agentId === 'agent_a';
            const cardId = ref.reflectionId || `ref-${ref.turnIndex}-${ref.agentId}`;
            const pct = (ref.convergenceScore * 100).toFixed(0);

            return (
              <div
                key={cardId}
                onClick={() => onSelectTurn && onSelectTurn(ref.turnIndex)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer group hover:scale-[1.01] ${
                  isAgentA
                    ? 'bg-gradient-to-br from-slate-900/90 to-indigo-950/20 border-indigo-950/80 hover:border-indigo-500/50'
                    : 'bg-gradient-to-br from-slate-900/90 to-amber-950/20 border-amber-950/80 hover:border-amber-500/50'
                }`}
              >
                {/* Card Header: Agent & Convergence score */}
                <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-slate-800/70 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-bold ${
                        isAgentA ? 'text-indigo-400' : 'text-amber-400'
                      }`}
                    >
                      {isAgentA ? agentAName : agentBName}
                    </span>
                    <span className="mono-text text-[10px] px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-400">
                      Turn #{ref.turnIndex + 1}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`mono-text text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${getScoreColor(
                        ref.convergenceScore
                      )}`}
                    >
                      <TrendingUp className="w-2.5 h-2.5" />
                      {pct}%
                    </span>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyInsight(ref.insight, cardId);
                      }}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                      title="Copy insight"
                    >
                      {copiedId === cardId ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Delta Stance Evolution */}
                <div className="mb-2.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    <Sparkles className="w-3 h-3 text-cyan-400" />
                    <span>{isGenesis ? 'Expanded Worldview:' : 'Delta Stance Evolution:'}</span>
                  </div>
                  <div className="text-xs text-slate-100 font-medium bg-slate-950/80 p-2 rounded-lg border border-slate-800/90 leading-relaxed">
                    <FormattedMessage content={ref.deltaStance} />
                  </div>
                </div>

                {/* Insight Gained */}
                <div>
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    <Lightbulb className="w-3 h-3 text-amber-400" />
                    <span>{isGenesis ? 'Discovered Axiom / Concept:' : 'Conceded Argument / Axiom:'}</span>
                  </div>
                  <div className="text-[11.5px] text-slate-300 italic pl-2.5 border-l-2 border-indigo-500/70 leading-relaxed">
                    <FormattedMessage content={ref.insight} />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
