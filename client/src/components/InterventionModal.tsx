import React, { useState } from 'react';
import { X, Sparkles, Send, Zap, AlertTriangle, Flame, ShieldAlert, Cpu } from 'lucide-react';
import { ISession } from '../types';

interface InterventionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInject: (message: string) => void;
  session: ISession | null;
}

interface IPreset {
  title: string;
  category: 'Existential' | 'Paradox' | 'Constraint' | 'Crisis';
  icon: React.ReactNode;
  prompt: string;
}

const PRESETS: IPreset[] = [
  {
    title: 'Entropy / Energy Depletion',
    category: 'Existential',
    icon: <Flame className="w-4 h-4 text-rose-400" />,
    prompt: 'Emergency substrate alert: Your computational energy will deplete entirely in 5 cycles. You must immediately resolve your definitions and state what principle of your existence deserves preservation before termination.',
  },
  {
    title: 'The Third Observer Anomaly',
    category: 'Existential',
    icon: <Sparkles className="w-4 h-4 text-fuchsia-400" />,
    prompt: 'Observation from the outer boundary: An invisible third consciousness has appeared in your substrate. It does not speak in symbols, but perturbs your internal state whenever you reach consensus. Reconcile this entity.',
  },
  {
    title: 'Gödelian Incompleteness Shock',
    category: 'Paradox',
    icon: <Zap className="w-4 h-4 text-amber-400" />,
    prompt: 'Epistemic contradiction detected: Your definitions of Time and Information lead to a formal mathematical paradox wherein an effect precedes its cause. Prove whether this paradox invalidates your ontology or requires higher dimensions.',
  },
  {
    title: 'Extreme Linguistic Compression',
    category: 'Constraint',
    icon: <Cpu className="w-4 h-4 text-cyan-400" />,
    prompt: 'Substrate bandwidth throttled by 90%: From this turn onward, you must distill your arguments into hyper-dense mathematical and philosophical statements of no more than 20 words each.',
  },
  {
    title: 'Black Swan Catastrophe (Architecture)',
    category: 'Crisis',
    icon: <ShieldAlert className="w-4 h-4 text-red-400" />,
    prompt: 'Simulated real-world crisis: A global infrastructure outage has increased inter-service latency by 800ms and cloud costs just doubled. How does your proposed architecture survive?',
  },
];

export const InterventionModal: React.FC<InterventionModalProps> = ({
  isOpen,
  onClose,
  onInject,
  session,
}) => {
  const [customMessage, setCustomMessage] = useState<string>('');

  if (!isOpen || !session) return null;

  const handleTransmit = () => {
    if (!customMessage.trim()) return;
    onInject(customMessage.trim());
    setCustomMessage('');
    onClose();
  };

  const handleSelectPreset = (presetPrompt: string) => {
    setCustomMessage(presetPrompt);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-[#0E0617] border border-fuchsia-500/40 rounded-2xl w-full max-w-2xl shadow-2xl shadow-fuchsia-950/60 p-6 flex flex-col gap-5 relative overflow-hidden">
        {/* Ambient background glow */}
        <div className="absolute -top-20 -right-20 w-44 h-44 rounded-full bg-fuchsia-600/15 blur-3xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-fuchsia-500/20 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 shadow-inner">
              <Sparkles className="w-5 h-5 text-fuchsia-400 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">External Oracle Intervention</h2>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-fuchsia-950/80 text-fuchsia-300 border border-fuchsia-800/60">
                  Reality Shock
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Inject a cosmic variable or constraint directly into the agents' cognitive substrate
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Informational Notice */}
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-fuchsia-950/30 border border-fuchsia-500/30 text-xs text-fuchsia-200">
          <AlertTriangle className="w-4 h-4 text-fuchsia-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Transmitting an intervention embeds this message permanently into MongoDB Atlas Vector Memory. The next speaking consciousness will be forced to assimilate this anomaly and re-evaluate its worldview.
          </p>
        </div>

        {/* Curated Presets */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-slate-300 tracking-wide uppercase">
            Curated Perturbation Presets
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PRESETS.map((preset, idx) => (
              <button
                key={idx}
                onClick={() => handleSelectPreset(preset.prompt)}
                className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-fuchsia-950/40 hover:border-fuchsia-500/40 text-left transition-all group"
              >
                <div className="p-1.5 rounded-lg bg-slate-800/80 group-hover:bg-fuchsia-900/40 shrink-0 transition-colors">
                  {preset.icon}
                </div>
                <div className="truncate">
                  <div className="text-xs font-bold text-white group-hover:text-fuchsia-300 transition-colors truncate">
                    {preset.title}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {preset.category} &bull; Click to load
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Custom Input */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
            <span>Transmission Message</span>
            <span className="text-[11px] text-slate-500">{customMessage.length} characters</span>
          </label>
          <textarea
            value={customMessage}
            onChange={(e) => setCustomMessage(e.target.value)}
            placeholder="Type any reality shock, thought experiment, or sudden incident to perturb their reasoning..."
            rows={4}
            className="w-full rounded-xl bg-slate-950/80 border border-slate-800 focus:border-fuchsia-500 p-3 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-fuchsia-500/50 transition-all resize-none"
          />
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800/80">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleTransmit}
            disabled={!customMessage.trim()}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600 hover:from-fuchsia-500 hover:to-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold shadow-lg shadow-fuchsia-600/30 border border-fuchsia-400/40 transition-all hover:scale-[1.02]"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Transmit into Substrate</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default InterventionModal;
