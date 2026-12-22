import React, { useEffect, useState } from 'react';
import {
  X,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  Compass,
  Layers,
  CheckCircle2,
  GitCommit,
  TrendingUp,
} from 'lucide-react';
import { ISession, IStoryAnalysis } from '../types';
import { FormattedMessage } from './FormattedMessage';

interface StoryAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: ISession | null;
  onAnalysisUpdated: (analysis: IStoryAnalysis) => void;
  onSelectTurn?: (turnIndex: number) => void;
}

export const StoryAnalysisModal: React.FC<StoryAnalysisModalProps> = ({
  isOpen,
  onClose,
  session,
  onAnalysisUpdated,
  onSelectTurn,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analysis = session?.storyAnalysis;

  const fetchAnalysis = async (force: boolean) => {
    if (!session) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session._id}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force }),
      });
      const data = await res.json();
      if (!data.success || !data.data) {
        throw new Error(data.error || 'Failed to generate story analysis');
      }
      onAnalysisUpdated(data.data);
    } catch (err: any) {
      setError(err.message || 'Analysis failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && session && !session.storyAnalysis && !loading) {
      fetchAnalysis(false);
    }
  }, [isOpen, session?._id]);

  if (!isOpen || !session) return null;

  const anomalies = analysis?.seededVsEmergent?.bugOrLoopAnomalies || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-[#0D111C] border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 flex flex-col gap-5">
        {/* Modal Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500/20 to-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                {analysis?.title || 'End-of-Run Story Summary & Emergent Analytics'}
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                {analysis?.outcomeLabel && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold">
                    <CheckCircle2 className="w-3 h-3" /> {analysis.outcomeLabel}
                  </span>
                )}
                {analysis?.metrics?.emergenceScoreLabel && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/40 text-indigo-300 text-[11px] font-mono">
                    {analysis.metrics.emergenceScoreLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchAnalysis(true)}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold disabled:opacity-50 transition-colors"
              title="Regenerate analysis with Gemini"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Analyzing...' : 'Regenerate'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {loading && !analysis && (
          <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-3">
            <Sparkles className="w-8 h-8 text-fuchsia-400 animate-pulse" />
            <p className="text-sm font-medium text-slate-200">
              Synthesizing narrative arc &amp; auditing emergence...
            </p>
            <p className="text-xs text-slate-500">
              Analyzing transcript, private thoughts, consequences, and loop invariants
            </p>
          </div>
        )}

        {analysis && (
          <>
            {/* Key Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Deliberation Turns</div>
                <div className="text-lg font-extrabold text-white font-mono mt-0.5">
                  {analysis.metrics.totalDeliberationTurns}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Actions Applied</div>
                <div className="text-lg font-extrabold text-emerald-300 font-mono mt-0.5">
                  {analysis.metrics.actionsApplied}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Silent Moves</div>
                <div className="text-lg font-extrabold text-purple-300 font-mono mt-0.5">
                  {analysis.metrics.silentActions}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Bluffs Flagged</div>
                <div className="text-lg font-extrabold text-rose-300 font-mono mt-0.5">
                  {analysis.metrics.bluffsDetected}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Feed Events</div>
                <div className="text-lg font-extrabold text-cyan-300 font-mono mt-0.5">
                  {analysis.metrics.totalFeedEvents}
                </div>
              </div>
            </div>

            {/* Story Recap */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900/90 to-[#0A0E17] border border-indigo-500/30 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" /> Story Recap
              </div>
              <FormattedMessage
                content={analysis.storyMarkdown}
                className="text-[13.5px] leading-relaxed text-slate-200"
              />
            </div>

            {/* Turning Points Timeline */}
            {analysis.turningPoints?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                  <GitCommit className="w-3.5 h-3.5" /> Turning Points
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {analysis.turningPoints.map((tp, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (onSelectTurn) {
                          onSelectTurn(Math.max(0, tp.turnNumber - 1));
                          onClose();
                        }
                      }}
                      className="text-left p-3 rounded-xl bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 hover:border-cyan-500/40 transition-colors"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/40 text-[10px] font-mono text-cyan-300 font-bold">
                          Turn #{tp.turnNumber}
                        </span>
                        <span className="text-xs font-bold text-white">{tp.label}</span>
                      </div>
                      <p className="text-[11.5px] text-slate-400">{tp.detail}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3-Column Seeded vs Emergent vs Anomalies */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-slate-400" /> Seeded (Given)
                </div>
                <ul className="space-y-1.5 text-xs text-slate-400 list-disc pl-4">
                  {(analysis.seededVsEmergent?.seededElements || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> Genuinely Emergent
                </div>
                <ul className="space-y-1.5 text-xs text-emerald-100/90 list-disc pl-4">
                  {(analysis.seededVsEmergent?.emergentElements || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div
                className={`p-3.5 rounded-xl border space-y-2 ${
                  anomalies.length > 0
                    ? 'bg-amber-950/25 border-amber-500/45'
                    : 'bg-slate-900/60 border-slate-800'
                }`}
              >
                <div
                  className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                    anomalies.length > 0 ? 'text-amber-300' : 'text-slate-400'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Anomalies &amp; Loop Bugs
                </div>
                {anomalies.length === 0 ? (
                  <p className="text-xs text-emerald-400/90">
                    No engine or loop anomalies detected in this run.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-amber-200 list-disc pl-4">
                    {anomalies.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Agent Drift Summary */}
            {analysis.metrics.agentDriftSummary?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" /> Agent Worldview Drift
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {analysis.metrics.agentDriftSummary.map((dr, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{dr.agentName}</span>
                        <span className="text-[11px] font-mono font-bold text-purple-300">
                          Drift: {Math.round(dr.driftScore)}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-fuchsia-500 rounded-full"
                          style={{ width: `${Math.max(0, Math.min(100, dr.driftScore))}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-slate-400 space-y-1">
                        <div>
                          <span className="text-slate-500 font-semibold">Start:</span> {dr.initialStance}
                        </div>
                        <div>
                          <span className="text-slate-300 font-semibold">End:</span> {dr.finalStance}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
