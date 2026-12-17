import React, { useEffect, useState } from 'react';
import { X, GitBranch, ArrowRightLeft } from 'lucide-react';
import { ISession, IRawTurn, IAgentReflection } from '../types';
import { FormattedMessage } from './FormattedMessage';

interface ForkCompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSession: ISession;
  currentTurns: IRawTurn[];
  currentReflections: IAgentReflection[];
}

export const ForkCompareModal: React.FC<ForkCompareModalProps> = ({
  isOpen,
  onClose,
  currentSession,
  currentTurns,
  currentReflections,
}) => {
  const [parentTurns, setParentTurns] = useState<IRawTurn[]>([]);
  const [parentReflections, setParentReflections] = useState<IAgentReflection[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !currentSession.parentSessionId) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(`/api/sessions/${currentSession.parentSessionId}/turns`).then((r) => r.json()),
      fetch(`/api/sessions/${currentSession.parentSessionId}/reflections`).then((r) => r.json()),
    ])
      .then(([turnsRes, reflRes]) => {
        if (cancelled) return;
        setParentTurns(turnsRes.data || []);
        setParentReflections(reflRes.data || []);
      })
      .catch((err) => console.error('Failed to load parent branch:', err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, currentSession.parentSessionId]);

  if (!isOpen) return null;

  const forkTurn = currentSession.forkedFromTurn ?? 0;
  const parentDivergence = parentTurns.filter((t) => t.turnIndex > forkTurn);
  const forkDivergence = currentTurns.filter((t) => t.turnIndex > forkTurn);

  const avgConv = (list: IAgentReflection[]) =>
    list.length > 0 ? ((list.reduce((a, b) => a + b.convergenceScore, 0) / list.length) * 100).toFixed(1) : '0.0';

  const parentAfterRefl = parentReflections.filter((r) => r.turnIndex > forkTurn);
  const forkAfterRefl = currentReflections.filter((r) => r.turnIndex > forkTurn);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-[#0D111C] border border-slate-800 rounded-2xl w-full max-w-5xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-900/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                Counterfactual Branch Comparison
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-500/30">
                  Diverged after Turn #{forkTurn + 1}
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Parent Avg Convergence: <strong className="text-amber-300">{avgConv(parentAfterRefl)}%</strong> vs. Fork Avg Convergence:{' '}
                <strong className="text-cyan-300">{avgConv(forkAfterRefl)}%</strong>
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Parent Timeline */}
          <div className="space-y-3">
            <div className="px-3 py-1.5 rounded-lg bg-amber-950/30 border border-amber-500/30 text-xs font-bold text-amber-300 flex items-center justify-between">
              <span>Original Parent Branch</span>
              <span className="font-mono text-[10px]">{parentDivergence.length} turns post-fork</span>
            </div>
            {loading ? (
              <p className="text-xs text-slate-400 p-4">Loading parent timeline...</p>
            ) : parentDivergence.length === 0 ? (
              <p className="text-xs text-slate-500 p-4 border border-dashed border-slate-800 rounded-xl">
                No turns recorded after Turn #{forkTurn + 1} in parent session.
              </p>
            ) : (
              parentDivergence.map((t) => (
                <div key={`p-${t.turnIndex}`} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span className="text-amber-300 font-bold">{t.sender}</span>
                    <span>Turn #{t.turnIndex + 1}</span>
                  </div>
                  <FormattedMessage content={t.message} className="text-xs text-slate-200" />
                </div>
              ))
            )}
          </div>

          {/* Current Forked Timeline */}
          <div className="space-y-3">
            <div className="px-3 py-1.5 rounded-lg bg-cyan-950/30 border border-cyan-500/30 text-xs font-bold text-cyan-300 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5" /> Current Forked Branch
              </span>
              <span className="font-mono text-[10px]">{forkDivergence.length} turns post-fork</span>
            </div>
            {forkDivergence.length === 0 ? (
              <p className="text-xs text-slate-500 p-4 border border-dashed border-slate-800 rounded-xl">
                Step or run this forked branch to observe divergence after Turn #{forkTurn + 1}.
              </p>
            ) : (
              forkDivergence.map((t) => (
                <div key={`f-${t.turnIndex}`} className="p-3 rounded-xl bg-slate-900/70 border border-cyan-500/30 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span className="text-cyan-300 font-bold">{t.sender}</span>
                    <span>Turn #{t.turnIndex + 1}</span>
                  </div>
                  <FormattedMessage content={t.message} className="text-xs text-slate-200" />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
