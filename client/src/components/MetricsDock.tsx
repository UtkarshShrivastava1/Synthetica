import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from 'recharts';
import { TrendingUp, Award, Target, Zap, Activity } from 'lucide-react';
import { IAgentReflection, ISession } from '../types';

interface MetricsDockProps {
  reflections: IAgentReflection[];
  session: ISession | null;
  onSelectTurn?: (turnIndex: number) => void;
}

export const MetricsDock: React.FC<MetricsDockProps> = ({
  reflections,
  session,
  onSelectTurn,
}) => {
  const resolveAgentName = (agentId: string) => {
    if (agentId === 'agent_a') return session?.agentConfig?.agentA?.name || 'Agent A';
    if (agentId === 'agent_b') return session?.agentConfig?.agentB?.name || 'Agent B';
    const extra = session?.agentConfig?.extraAgents?.find((a, idx) => (a.id || `agent_${String.fromCharCode(99 + idx)}`) === agentId);
    return extra?.name || agentId;
  };

  const liveReflections = reflections.filter((r) => !r.isLoreMemory && r.turnIndex >= 0);

  const chartData = liveReflections.map((r) => ({
    turn: `Turn ${r.turnIndex + 1}`,
    turnIndex: r.turnIndex,
    score: Number((r.convergenceScore * 100).toFixed(1)),
    novelty: Number(((r.noveltyScore ?? 0.72) * 100).toFixed(1)),
    rigor: Number(((r.rigorScore ?? 0.75) * 100).toFixed(1)),
    alignment: Number(((r.semanticAlignment ?? 0.5) * 100).toFixed(1)),
    drift: Number(((r.stanceDrift ?? 0.2) * 100).toFixed(1)),
    rawScore: r.convergenceScore,
    agent: resolveAgentName(r.agentId),
    stance: r.deltaStance,
  }));

  const latestScore = liveReflections.length > 0 ? liveReflections[liveReflections.length - 1].convergenceScore : 0;
  const peakScore = liveReflections.length > 0 ? Math.max(...liveReflections.map((r) => r.convergenceScore)) : 0;
  const avgScore = session?.metrics?.avgConvergenceScore || (
    liveReflections.length > 0
      ? liveReflections.reduce((acc, r) => acc + r.convergenceScore, 0) / liveReflections.length
      : 0
  );

  const isGenesis =
    session?.topic.toLowerCase().includes('genesis') ||
    session?.topic.toLowerCase().includes('first contact') ||
    session?.agentConfig?.agentA?.name.toLowerCase().includes('mind');

  return (
    <div className="bg-[#0B0F19]/90 border border-slate-800/80 rounded-2xl p-4 shadow-2xl flex flex-col lg:flex-row items-center gap-6">
      {/* Telemetry Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-3 w-full lg:w-64 shrink-0">
        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Current Score</span>
            <div className="text-lg font-extrabold text-cyan-400 mono-text">
              {(latestScore * 100).toFixed(1)}%
            </div>
          </div>
          <Zap className="w-5 h-5 text-cyan-400/60" />
        </div>

        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Peak Convergence</span>
            <div className="text-lg font-extrabold text-emerald-400 mono-text">
              {(peakScore * 100).toFixed(1)}%
            </div>
          </div>
          <Award className="w-5 h-5 text-emerald-400/60" />
        </div>

        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Avg Convergence</span>
            <div className="text-lg font-extrabold text-indigo-400 mono-text">
              {(avgScore * 100).toFixed(1)}%
            </div>
          </div>
          <Activity className="w-5 h-5 text-indigo-400/60" />
        </div>

        <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Agreement Goal</span>
            <div className="text-lg font-extrabold text-amber-400 mono-text">
              &ge; 85.0%
            </div>
          </div>
          <Target className="w-5 h-5 text-amber-400/60" />
        </div>
      </div>

      {/* Main Recharts Area */}
      <div className="w-full h-44 lg:h-48 flex-1">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-indigo-400" />
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              {isGenesis
                ? 'Emergent Mutual Resonance Trajectory (Axiom Coherence ≥ 85%)'
                : 'Dialectic Convergence Trajectory (Consensus Threshold ≥ 85%)'}
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            {chartData.length} Turn Observations Recorded
          </span>
        </div>

        {chartData.length === 0 ? (
          <div className="h-36 flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
            Convergence trajectory curve will graph here as turns progress.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="85%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="convergenceGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E2638" />
              <XAxis dataKey="turn" stroke="#64748B" fontSize={10} tickLine={false} />
              <YAxis domain={[0, 100]} stroke="#64748B" fontSize={10} tickLine={false} unit="%" />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-700 shadow-xl text-xs space-y-1">
                        <div className="font-bold text-indigo-300">{data.turn} ({data.agent})</div>
                        <div className="mono-text text-indigo-400 font-bold">Convergence: {data.score}%</div>
                        <div className="flex items-center gap-3 text-[11px] font-mono">
                          <span className="text-cyan-400">Novelty: {data.novelty}%</span>
                          <span className="text-emerald-400">Rigor: {data.rigor}%</span>
                        </div>
                        <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400">
                          <span>VecAlign: {data.alignment}%</span>
                          <span>Drift: {data.drift}%</span>
                        </div>
                        <div className="text-[11px] text-slate-300 italic max-w-xs line-clamp-2">
                          "{data.stance}"
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <ReferenceLine
                y={85}
                stroke="#10B981"
                strokeDasharray="4 4"
                label={{ value: 'Consensus (85%)', fill: '#10B981', fontSize: 10, position: 'insideTopRight' }}
              />
              <Area
                type="monotone"
                dataKey="novelty"
                stroke="#06B6D4"
                strokeWidth={1.5}
                fillOpacity={0}
                strokeDasharray="3 3"
              />
              <Area
                type="monotone"
                dataKey="rigor"
                stroke="#10B981"
                strokeWidth={1.5}
                fillOpacity={0}
              />
              <Area
                type="monotone"
                dataKey="score"
                stroke="#6366F1"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#convergenceGradient)"
                activeDot={{
                  r: 6,
                  fill: '#06B6D4',
                  stroke: '#FFFFFF',
                  strokeWidth: 2,
                  onClick: (_event: any, payload: any) => {
                    if (onSelectTurn && payload?.payload?.turnIndex !== undefined) {
                      onSelectTurn(payload.payload.turnIndex);
                    }
                  },
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};
