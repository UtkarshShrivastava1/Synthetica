import React, { useState } from 'react';
import { X, Download, FileText, Code2, Copy, Check, Sparkles } from 'lucide-react';
import { ISession, IRawTurn, IAgentReflection } from '../types';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: ISession | null;
  turns: IRawTurn[];
  reflections: IAgentReflection[];
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  session,
  turns,
  reflections,
}) => {
  const [copied, setCopied] = useState<boolean>(false);

  if (!isOpen || !session) return null;

  const resolveSpeakerName = (sender: string) => {
    if (sender === 'oracle') return '⚡ External Oracle / World Shock';
    if (sender === 'agent_a') return session.agentConfig.agentA.name;
    if (sender === 'agent_b') return session.agentConfig.agentB.name;
    const extra = session.agentConfig.extraAgents?.find(
      (a, idx) => (a.id || `agent_${String.fromCharCode(99 + idx)}`) === sender
    );
    return extra?.name || sender;
  };

  const generateMarkdownReport = () => {
    const nonOracleTurns = turns.filter((t) => t.sender !== 'oracle').length;
    const delibTurns = Math.max(session.deliberationTurnCount ?? 0, nonOracleTurns);
    const validReflections = reflections.filter(
      (r) => r.agentId !== 'oracle' && typeof r.convergenceScore === 'number'
    );
    const avgConvergence =
      validReflections.length > 0
        ? validReflections.reduce((sum, r) => sum + r.convergenceScore, 0) / validReflections.length
        : session.metrics?.avgConvergenceScore || 0;

    let md = `# Synthetica Emergence Report: ${session.topic}\n\n`;
    md += `> **Status:** \`${session.status}\` | **Deliberation Turns:** ${delibTurns} / ${session.maxTurns} (${turns.length} total feed events)\n`;
    md += `> **Average Convergence:** ${(avgConvergence * 100).toFixed(1)}%\n`;
    md += `> **Generated on:** ${new Date().toLocaleString()}\n\n`;

    md += `## 1. Agent Identities & Core Worldviews\n\n`;
    md += `- **${session.agentConfig.agentA.name}**: ${session.agentConfig.agentA.corePremise}\n`;
    md += `- **${session.agentConfig.agentB.name}**: ${session.agentConfig.agentB.corePremise}\n`;
    (session.agentConfig.extraAgents || []).forEach((ag) => {
      md += `- **${ag.name}**: ${ag.corePremise}\n`;
    });
    md += `\n`;

    if (session.worldState && Object.keys(session.worldState).length > 0) {
      md += `## Final World State\n\n\`\`\`json\n${JSON.stringify(session.worldState, null, 2)}\n\`\`\`\n\n`;
    }

    if (session.consequenceLog && session.consequenceLog.length > 0) {
      md += `## Consequence Log\n\n`;
      session.consequenceLog.forEach((c) => {
        const actorName = resolveSpeakerName(c.actor);
        const formattedBanner = c.banner
          .replace(/\bagent_a\b/g, session.agentConfig.agentA.name)
          .replace(/\bagent_b\b/g, session.agentConfig.agentB.name);
        md += `- **Turn #${c.turnNumber + 1}** (**${actorName}** → \`${c.action}\`): ${formattedBanner}\n`;
      });
      md += `\n`;
    }

    const forgedActions = (session.allowedActions || []).filter((a) => a.emergentMeta);
    const rejectedTurns = turns.filter((t) => t.turnType === 'emergent_rejected');
    if (forgedActions.length > 0 || rejectedTurns.length > 0) {
      md += `## Emergent Mechanics Forged\n\n`;
      forgedActions.forEach((a) => {
        const em = a.emergentMeta!;
        md += `- **Turn #${em.turn + 1}** (**${em.createdByName}** — \`${a.name}\`, verdict: \`${em.verdict}\`${em.hidden ? ', hidden' : ''}): ${a.description} *(Cost: ${em.costSummary}; Arbiter: ${em.arbiterNote})*\n`;
      });
      rejectedTurns.forEach((t) => {
        md += `- **Turn #${t.turnIndex + 1}** (*Rejected*): ${t.message}\n`;
      });
      md += `\n`;
    }

    if (session.storyAnalysis) {
      const sa = session.storyAnalysis;
      md += `## Story Summary: ${sa.title}\n\n`;
      md += `> **Outcome:** ${sa.outcomeLabel}  \n`;
      md += `> **Emergence Rating:** ${sa.metrics?.emergenceScoreLabel || 'N/A'}\n\n`;
      md += `${sa.storyMarkdown}\n\n`;
      md += `## Emergent Analytics\n\n`;
      if (sa.seededVsEmergent?.seededElements?.length) {
        md += `### Seeded (Given)\n`;
        sa.seededVsEmergent.seededElements.forEach((item) => {
          md += `- ${item}\n`;
        });
        md += `\n`;
      }
      if (sa.seededVsEmergent?.emergentElements?.length) {
        md += `### Genuinely Emergent\n`;
        sa.seededVsEmergent.emergentElements.forEach((item) => {
          md += `- ${item}\n`;
        });
        md += `\n`;
      }
      if (sa.seededVsEmergent?.bugOrLoopAnomalies?.length) {
        md += `### Detected Anomalies & Loop Bugs\n`;
        sa.seededVsEmergent.bugOrLoopAnomalies.forEach((item) => {
          md += `- ⚠️ ${item}\n`;
        });
        md += `\n`;
      }
    }

    md += `---\n\n## 2. Complete Discourse Transcript\n\n`;
    turns.forEach((t) => {
      const name = resolveSpeakerName(t.sender);
      const isWorldAction = t.action && !['NONE', 'SPEAK', 'STAY_SILENT'].includes(t.action.toUpperCase());
      const actionTag = isWorldAction
        ? ` | Action: \`${t.action}\` (${t.actionApplied ? 'APPLIED' : 'BLOCKED'})`
        : t.isBluff
          ? ' | `[UNEXECUTED BLUFF]`'
          : '';
      md += `### [Turn #${t.turnIndex + 1}] ${name}${actionTag}\n\n`;
      if (t.privateThought) {
        md += `*Private Thought:* ${t.privateThought}\n\n`;
      }
      md += `> ${t.message.replace(/\n/g, '\n> ')}\n\n`;

      if (t.retrievedMemories && t.retrievedMemories.length > 0) {
        md += `*Atlas Vector Memories Recalled:*\n`;
        t.retrievedMemories.forEach((m) => {
          md += `- [${(m.similarityScore * 100).toFixed(1)}% cosine] "${m.insight}"\n`;
        });
        md += `\n`;
      }

      const matchRef = reflections.find((r) => r.turnIndex === t.turnIndex && r.agentId === t.sender);
      if (matchRef) {
        md += `*Metacognitive Reflection pass:*\n`;
        md += `- **Worldview Shift:** ${matchRef.deltaStance}\n`;
        md += `- **Formulated Axiom:** ${matchRef.insight}\n`;
        md += `- **Semantic Resonance Score:** ${(matchRef.convergenceScore * 100).toFixed(1)}%\n\n`;
      }
      md += `---\n\n`;
    });

    return md;
  };

  const handleDownloadMarkdown = () => {
    const md = generateMarkdownReport();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Synthetica_${session._id.slice(-6)}_Report.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadJSON = () => {
    const payload = {
      session,
      totalTurns: turns.length,
      turns,
      reflections,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Synthetica_${session._id.slice(-6)}_Dataset.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyClipboard = () => {
    const md = generateMarkdownReport();
    navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-[#0D111C] border border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl p-6 flex flex-col gap-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Export Dialectic Session</h2>
              <p className="text-xs text-slate-400">Save complete transcripts, vector memories, and telemetry</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Export Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Markdown Research Report */}
          <div
            onClick={handleDownloadMarkdown}
            className="p-4 rounded-xl border border-slate-800 bg-slate-900/60 hover:bg-slate-900 hover:border-cyan-500/50 cursor-pointer transition-all group flex flex-col justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 group-hover:bg-cyan-500/20 transition-colors">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">Markdown Report (.md)</h4>
                <p className="text-[11px] text-slate-400">Full research transcript & analysis</p>
              </div>
            </div>
            <button className="w-full py-1.5 rounded-lg bg-cyan-600/30 text-cyan-300 font-semibold text-xs border border-cyan-500/30 group-hover:bg-cyan-600 group-hover:text-white transition-all flex items-center justify-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              Download .md
            </button>
          </div>

          {/* JSON Telemetry Dataset */}
          <div
            onClick={handleDownloadJSON}
            className="p-4 rounded-xl border border-slate-800 bg-slate-900/60 hover:bg-slate-900 hover:border-indigo-500/50 cursor-pointer transition-all group flex flex-col justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500/20 transition-colors">
                <Code2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">Raw JSON Dataset (.json)</h4>
                <p className="text-[11px] text-slate-400">Full telemetry, vectors & scores</p>
              </div>
            </div>
            <button className="w-full py-1.5 rounded-lg bg-indigo-600/30 text-indigo-300 font-semibold text-xs border border-indigo-500/30 group-hover:bg-indigo-600 group-hover:text-white transition-all flex items-center justify-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              Download .json
            </button>
          </div>
        </div>

        {/* Copy to Clipboard option */}
        <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-400">
            {turns.length} turns recorded in MongoDB Atlas
          </span>
          <button
            onClick={handleCopyClipboard}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied to Clipboard!' : 'Copy Markdown Text'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
