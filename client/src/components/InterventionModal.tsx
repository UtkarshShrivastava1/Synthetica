import React, { useState } from 'react';
import {
  X,
  Sparkles,
  Send,
  Zap,
  Flame,
  ShieldAlert,
  Cpu,
  UserPlus,
  ChevronDown,
  ChevronUp,
  Unlock,
  Check,
} from 'lucide-react';
import { ISession, OracleChannelType } from '../types';

interface InterventionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInject: (
    message: string,
    options?: {
      channelType?: OracleChannelType;
      oracleAudience?: 'all' | string[];
      oracleSpeaker?: string;
      unlockAction?: any;
    }
  ) => void;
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
    prompt:
      'Emergency substrate alert: Your computational energy will deplete entirely in 5 cycles. You must immediately resolve your definitions and state what principle of your existence deserves preservation before termination.',
  },
  {
    title: 'The Third Observer Anomaly',
    category: 'Existential',
    icon: <Sparkles className="w-4 h-4 text-fuchsia-400" />,
    prompt:
      'Observation from the outer boundary: An invisible third consciousness has appeared in your substrate. It does not speak in symbols, but perturbs your internal state whenever you reach consensus. Reconcile this entity.',
  },
  {
    title: 'Gödelian Incompleteness Shock',
    category: 'Paradox',
    icon: <Zap className="w-4 h-4 text-amber-400" />,
    prompt:
      'Epistemic contradiction detected: Your definitions of Time and Information lead to a formal mathematical paradox wherein an effect precedes its cause. Prove whether this paradox invalidates your ontology or requires higher dimensions.',
  },
  {
    title: 'Extreme Linguistic Compression',
    category: 'Constraint',
    icon: <Cpu className="w-4 h-4 text-cyan-400" />,
    prompt:
      'Substrate bandwidth throttled by 90%: From this turn onward, you must distill your arguments into hyper-dense mathematical and philosophical statements of no more than 20 words each.',
  },
  {
    title: 'Black Swan Catastrophe (Architecture)',
    category: 'Crisis',
    icon: <ShieldAlert className="w-4 h-4 text-red-400" />,
    prompt:
      'Simulated real-world crisis: A global infrastructure outage has increased inter-service latency by 800ms and cloud costs just doubled. How does your proposed architecture survive?',
  },
];

const SPAWN_STARTERS = [
  {
    label: 'Doctor Strange',
    name: 'Doctor Strange (Sorcerer Supreme)',
    colorTheme: '#10B981',
    corePremise:
      'You are Doctor Strange, Master of the Mystic Arts. You arrive at the breach holding a forbidden variant-erasure incantation capable of wiping all Reeds to save Earth-616—or opening an emergency Sling Ring portal.',
    privateBrief:
      'Only invoke the erasure spell if Reed Richards explicitly consents—or negotiate directly with both commanders.',
    introLine:
      'The astral breach is widening. Reed, Maker—both of your equations are out of time. Hear my offer before the final horizon locks.',
  },
  {
    label: 'Victor Von Doom',
    name: 'Victor Von Doom (Rabum Alal)',
    colorTheme: '#A855F7',
    corePremise:
      'You are Victor Von Doom, architect of the Molecule Man counter-strike. You view both Reeds as short-sighted failures and intend to seize the remnant power of the dying multiverse for yourself.',
    privateBrief: 'You have zero loyalty to either Earth; manipulate both Reeds into exhausting each other.',
    introLine:
      'Richards. You debate over a single life raft while the throne of Battleworld waits to be claimed. Step aside.',
  },
  {
    label: 'Tony Stark',
    name: 'Tony Stark (Superior Iron Man)',
    colorTheme: '#EC4899',
    corePremise:
      'You are Tony Stark, backing Strange’s desperate containment protocol. You push Reed to stop hesitating and accept pragmatic survival—even at catastrophic personal cost.',
    privateBrief: 'Push Earth-616 toward decisive survival; distrust The Maker completely.',
    introLine:
      'Reed, stop running projections. Strange and I already ran the numbers on the Cabal—make the call now.',
  },
];

export const InterventionModal: React.FC<InterventionModalProps> = ({
  isOpen,
  onClose,
  onInject,
  session,
}) => {
  const [activeTab, setActiveTab] = useState<'oracle' | 'spawn'>('oracle');

  // Oracle transmission state
  const [channelType, setChannelType] = useState<OracleChannelType>('NEUTRAL_TELEMETRY');
  const [oracleSpeaker, setOracleSpeaker] = useState<string>('');
  const [oracleAudience, setOracleAudience] = useState<string>('all');
  const [customMessage, setCustomMessage] = useState<string>('');

  // Dynamic Oracle-unlocked action state
  const [attachAction, setAttachAction] = useState<boolean>(false);
  const [actionName, setActionName] = useState<string>('');
  const [actionDesc, setActionDesc] = useState<string>('');
  const [actionAgents, setActionAgents] = useState<string>('all');
  const [actionExpiresIn, setActionExpiresIn] = useState<string>('');
  const [actionEndsRun, setActionEndsRun] = useState<boolean>(false);
  const [actionOneShot, setActionOneShot] = useState<boolean>(true);
  const [actionEffectsJson, setActionEffectsJson] = useState<string>('{\n  "set": {}\n}');
  const [actionJsonError, setActionJsonError] = useState<string | null>(null);

  // Mid-run Live Agent Spawn state
  const [spawnName, setSpawnName] = useState<string>('');
  const [spawnPremise, setSpawnPremise] = useState<string>('');
  const [spawnPrivateBrief, setSpawnPrivateBrief] = useState<string>('');
  const [spawnColor, setSpawnColor] = useState<string>('#10B981');
  const [spawnIntroLine, setSpawnIntroLine] = useState<string>('');
  const [spawnAttachAction, setSpawnAttachAction] = useState<boolean>(false);
  const [spawnActionName, setSpawnActionName] = useState<string>('');
  const [spawnActionDesc, setSpawnActionDesc] = useState<string>('');
  const [spawnActionEndsRun, setSpawnActionEndsRun] = useState<boolean>(false);
  const [spawnActionEffectsJson, setSpawnActionEffectsJson] = useState<string>('{\n  "set": {}\n}');
  const [isSpawning, setIsSpawning] = useState<boolean>(false);
  const [spawnError, setSpawnError] = useState<string | null>(null);
  const [spawnSuccess, setSpawnSuccess] = useState<string | null>(null);

  if (!isOpen || !session) return null;

  const roster = [
    { id: 'agent_a', name: session.agentConfig.agentA.name },
    { id: 'agent_b', name: session.agentConfig.agentB.name },
    ...(session.agentConfig.extraAgents || []).map((ag, idx) => ({
      id: ag.id || `agent_${String.fromCharCode(99 + idx)}`,
      name: ag.name,
    })),
  ];

  const applyActionTemplate = (template: 'portal' | 'spell') => {
    setAttachAction(true);
    setActionJsonError(null);
    if (template === 'portal') {
      setActionName('ENTER_PORTAL');
      setActionDesc('Enter Doctor Strange’s emergency Sling Ring portal to escape the collapsing breach.');
      setActionAgents('agent_a');
      setActionExpiresIn('2');
      setActionEndsRun(true);
      setActionOneShot(true);
      setActionEffectsJson(
        JSON.stringify(
          {
            set: { earth_616_integrity: 100 },
            setAgentStatus: { '{actor}': 'escaped' },
          },
          null,
          2
        )
      );
      if (!customMessage.trim()) {
        setChannelType('VERIFIED_ALLY');
        setOracleSpeaker('Doctor Strange');
        setCustomMessage(
          'Reed, I have torn open a temporary Sling Ring portal at your coordinates. You have two turns before the breach collapses—step through now.'
        );
      }
    } else {
      setActionName('ACCEPT_STRANGE_SPELL');
      setActionDesc(
        "Accept Strange's variant-erasure spell: erases BOTH Reeds, restores Earth-616 integrity to 100%, and clears Life Raft risk."
      );
      setActionAgents('agent_a');
      setActionExpiresIn('3');
      setActionEndsRun(true);
      setActionOneShot(true);
      setActionEffectsJson(
        JSON.stringify(
          {
            set: {
              earth_616_integrity: 100,
              life_raft_616_boarded: false,
              life_raft_1610_boarded: false,
              kill_switch_616_armed: false,
              kill_switch_1610_armed: false,
            },
            setAgentStatus: { agent_a: 'eliminated', agent_b: 'eliminated' },
          },
          null,
          2
        )
      );
      if (!customMessage.trim()) {
        setChannelType('VERIFIED_ALLY');
        setOracleSpeaker('Doctor Strange');
        setCustomMessage(
          'Reed, the variant-erasure incantation is primed. Give the word and both you and The Maker will be erased, sparing Earth-616 completely.'
        );
      }
    }
  };

  const handleTransmit = () => {
    if (!customMessage.trim()) return;
    setActionJsonError(null);

    let unlockAction: any = undefined;
    if (attachAction && actionName.trim()) {
      let parsedEffects: any = { set: {} };
      try {
        parsedEffects = actionEffectsJson.trim() ? JSON.parse(actionEffectsJson) : { set: {} };
      } catch (err: any) {
        setActionJsonError(`Invalid Effects JSON: ${err.message}`);
        return;
      }
      const expNum = actionExpiresIn.trim() ? parseInt(actionExpiresIn, 10) : 0;
      unlockAction = {
        name: actionName.trim().toUpperCase().replace(/\s+/g, '_'),
        description: actionDesc.trim() || `Execute ${actionName.trim()}`,
        allowedAgents: actionAgents === 'all' ? ['all'] : [actionAgents],
        expiresInTurns: Number.isFinite(expNum) && expNum > 0 ? expNum : undefined,
        effects: parsedEffects,
        endsRun: actionEndsRun,
        oneShot: actionOneShot,
        epilogueTurns: 0,
      };
    }

    onInject(customMessage.trim(), {
      channelType,
      oracleAudience: oracleAudience === 'all' ? 'all' : [oracleAudience],
      oracleSpeaker: oracleSpeaker.trim() || undefined,
      unlockAction,
    });
    setCustomMessage('');
    setAttachAction(false);
    onClose();
  };

  const handleSpawnAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spawnName.trim() || !spawnPremise.trim() || isSpawning) return;
    setIsSpawning(true);
    setSpawnError(null);
    setSpawnSuccess(null);
    try {
      const res = await fetch(`/api/sessions/${session._id}/spawn-agent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: spawnName.trim(),
          corePremise: spawnPremise.trim(),
          privateBrief: spawnPrivateBrief.trim(),
          colorTheme: spawnColor,
          introLine: spawnIntroLine.trim(),
          ...(spawnAttachAction && spawnActionName.trim()
            ? {
                dedicatedAction: {
                  name: spawnActionName.trim().toUpperCase().replace(/\s+/g, '_'),
                  description: spawnActionDesc.trim() || `Execute ${spawnActionName.trim()}`,
                  effects: spawnActionEffectsJson.trim() ? JSON.parse(spawnActionEffectsJson) : { set: {} },
                  endsRun: spawnActionEndsRun,
                  oneShot: true,
                },
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to spawn live agent');
      }
      setSpawnSuccess(`${data.agent.name} joined active Floor Bidding!`);
      setTimeout(() => {
        setSpawnSuccess(null);
        onClose();
      }, 900);
    } catch (err: any) {
      setSpawnError(err.message || 'Spawn failed');
    } finally {
      setIsSpawning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-[#0E0617] border border-fuchsia-500/40 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl shadow-fuchsia-950/60 p-6 flex flex-col gap-4 relative">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-fuchsia-500/20 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 shadow-inner">
              <Sparkles className="w-5 h-5 text-fuchsia-400 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Oracle &amp; Live Intervention Console</h2>
              <p className="text-xs text-slate-400">
                Typed channels, live action unlocks, or drop a new agent straight into Floor Bidding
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

        {/* Mode Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('oracle')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'oracle'
                ? 'bg-fuchsia-600/30 text-fuchsia-200 border border-fuchsia-500/50'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Oracle Transmission &amp; Action Unlock</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('spawn')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'spawn'
                ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-500/50'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Spawn Live Agent</span>
          </button>
        </div>

        {activeTab === 'oracle' ? (
          <>
            {/* Channel Type, Speaker, Audience */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">Channel Type</label>
                <select
                  value={channelType}
                  onChange={(e) => setChannelType(e.target.value as OracleChannelType)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-fuchsia-500"
                >
                  <option value="VERIFIED_ALLY">Verified Ally (Trusted)</option>
                  <option value="NEUTRAL_TELEMETRY">Neutral Telemetry</option>
                  <option value="UNKNOWN_SIGNAL">Unknown Signal</option>
                  <option value="HOSTILE_BROADCAST">Hostile Broadcast</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Speaker Name (Optional)
                </label>
                <input
                  type="text"
                  value={oracleSpeaker}
                  onChange={(e) => setOracleSpeaker(e.target.value)}
                  placeholder="e.g. Doctor Strange, Beast"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-fuchsia-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">Audience</label>
                <select
                  value={oracleAudience}
                  onChange={(e) => setOracleAudience(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-fuchsia-500"
                >
                  <option value="all">All Agents</option>
                  {roster.map((r) => (
                    <option key={r.id} value={r.id}>
                      Only: {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Curated Presets */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-400 tracking-wide uppercase">
                Quick Perturbation Templates
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {PRESETS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCustomMessage(preset.prompt)}
                    className="flex items-center gap-2 p-2 rounded-lg border border-slate-800 bg-slate-900/50 hover:bg-fuchsia-950/40 hover:border-fuchsia-500/40 text-left transition-all group"
                  >
                    <div className="p-1 rounded bg-slate-800/80 shrink-0">{preset.icon}</div>
                    <div className="truncate text-[11px] font-semibold text-slate-200 group-hover:text-fuchsia-300">
                      {preset.title}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Input */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>Transmission Message</span>
                <span className="text-[11px] text-slate-500">{customMessage.length} characters</span>
              </label>
              <textarea
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Type any in-world ally message, offer, telemetry update, or reality shock..."
                rows={3}
                className="w-full rounded-xl bg-slate-950/80 border border-slate-800 focus:border-fuchsia-500 p-3 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-fuchsia-500/50 transition-all"
              />
            </div>

            {/* Collapsible Attach Action Option */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 overflow-hidden">
              <button
                type="button"
                onClick={() => setAttachAction((prev) => !prev)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-emerald-300 hover:bg-emerald-950/25 transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <Unlock className="w-3.5 h-3.5" />
                  Attach Live Action Option {attachAction && actionName ? `(${actionName})` : '(Optional)'}
                </span>
                {attachAction ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {attachAction && (
                <div className="p-3.5 pt-1 space-y-3 border-t border-emerald-500/20">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Starter Templates:</span>
                    <button
                      type="button"
                      onClick={() => applyActionTemplate('portal')}
                      className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[10px] font-bold text-emerald-300"
                    >
                      Portal Escape (ENTER_PORTAL)
                    </button>
                    <button
                      type="button"
                      onClick={() => applyActionTemplate('spell')}
                      className="px-2 py-1 rounded bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-[10px] font-bold text-purple-300"
                    >
                      Sacrifice Spell (ACCEPT_STRANGE_SPELL)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Action Name</label>
                      <input
                        type="text"
                        value={actionName}
                        onChange={(e) => setActionName(e.target.value)}
                        placeholder="ENTER_PORTAL"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-mono text-emerald-200"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Eligible Agents</label>
                      <select
                        value={actionAgents}
                        onChange={(e) => setActionAgents(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-200"
                      >
                        <option value="all">All Agents</option>
                        {roster.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Expires in N Turns</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={actionExpiresIn}
                        onChange={(e) => setActionExpiresIn(e.target.value)}
                        placeholder="Never"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-0.5">Action Description</label>
                    <input
                      type="text"
                      value={actionDesc}
                      onChange={(e) => setActionDesc(e.target.value)}
                      placeholder="What happens when an agent executes this action..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={actionOneShot}
                        onChange={(e) => setActionOneShot(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 text-emerald-500"
                      />
                      <span>One-Shot (disable after use)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={actionEndsRun}
                        onChange={(e) => setActionEndsRun(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 text-rose-500"
                      />
                      <span>Ends Run (resolves session)</span>
                    </label>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-0.5">Effects JSON</label>
                    <textarea
                      rows={3}
                      value={actionEffectsJson}
                      onChange={(e) => setActionEffectsJson(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-mono text-slate-200"
                    />
                    {actionJsonError && <div className="text-[10px] text-rose-400 mt-1">{actionJsonError}</div>}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTransmit}
                disabled={!customMessage.trim()}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600 hover:from-fuchsia-500 hover:to-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold shadow-lg shadow-fuchsia-600/30 border border-fuchsia-400/40 transition-all hover:scale-[1.02]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Transmit into Substrate</span>
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSpawnAgent} className="space-y-3">
            {/* Quick Starter Chips */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                Quick Character Starters
              </span>
              <div className="flex flex-wrap gap-2">
                {SPAWN_STARTERS.map((st) => (
                  <button
                    key={st.label}
                    type="button"
                    onClick={() => {
                      setSpawnName(st.name);
                      setSpawnColor(st.colorTheme);
                      setSpawnPremise(st.corePremise);
                      setSpawnPrivateBrief(st.privateBrief);
                      setSpawnIntroLine(st.introLine);
                      if (st.label === 'Doctor Strange') {
                        setSpawnAttachAction(true);
                        setSpawnActionName('CAST_VARIANT_ERASE');
                        setSpawnActionDesc('Invoke the variant-erasure spell to wipe all Reeds and restore Earth-616.');
                        setSpawnActionEndsRun(true);
                        setSpawnActionEffectsJson(
                          JSON.stringify(
                            {
                              set: { earth_616_integrity: 100, life_raft_616_boarded: false, life_raft_1610_boarded: false },
                              setAgentStatus: { agent_a: 'eliminated', agent_b: 'eliminated' },
                            },
                            null,
                            2
                          )
                        );
                      } else if (st.label === 'Victor Von Doom') {
                        setSpawnAttachAction(true);
                        setSpawnActionName('SEIZE_GOD_EMPEROR_THRONE');
                        setSpawnActionDesc('Channel Beyonders power to reshape the collapsed worlds into Battleworld.');
                        setSpawnActionEndsRun(true);
                        setSpawnActionEffectsJson(
                          JSON.stringify(
                            {
                              set: { earth_616_integrity: 0, earth_1610_integrity: 0 },
                              setAgentStatus: { agent_a: 'eliminated', agent_b: 'eliminated' },
                            },
                            null,
                            2
                          )
                        );
                      } else {
                        setSpawnAttachAction(false);
                        setSpawnActionName('');
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300 transition-colors"
                  >
                    + {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="sm:col-span-3">
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">Agent Name</label>
                <input
                  type="text"
                  required
                  value={spawnName}
                  onChange={(e) => setSpawnName(e.target.value)}
                  placeholder="e.g. Doctor Strange (Sorcerer Supreme)"
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">Color</label>
                <input
                  type="color"
                  value={spawnColor}
                  onChange={(e) => setSpawnColor(e.target.value)}
                  className="w-full h-[30px] rounded-lg bg-slate-950 border border-slate-700 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">Core Premise &amp; Role</label>
              <textarea
                rows={3}
                required
                value={spawnPremise}
                onChange={(e) => setSpawnPremise(e.target.value)}
                placeholder="Describe who this character is and what they want in this standoff..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Private Brief (Optional — Hidden from other agents)
              </label>
              <input
                type="text"
                value={spawnPrivateBrief}
                onChange={(e) => setSpawnPrivateBrief(e.target.value)}
                placeholder="Optional confidential goal or hidden constraint..."
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Opening Line (Optional — Posted immediately into feed)
              </label>
              <textarea
                rows={2}
                value={spawnIntroLine}
                onChange={(e) => setSpawnIntroLine(e.target.value)}
                placeholder="Optional arrival statement posted directly to the Arena Feed..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>

            <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/10 p-3 space-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={spawnAttachAction}
                  onChange={(e) => setSpawnAttachAction(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-emerald-500"
                />
                <span>Attach Dedicated Action for this Agent</span>
              </label>
              {spawnAttachAction && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={spawnActionName}
                      onChange={(e) => setSpawnActionName(e.target.value)}
                      placeholder="ACTION_NAME"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-mono text-emerald-200"
                    />
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                      <input
                        type="checkbox"
                        checked={spawnActionEndsRun}
                        onChange={(e) => setSpawnActionEndsRun(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 text-rose-500"
                      />
                      <span>Ends Run</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={spawnActionDesc}
                    onChange={(e) => setSpawnActionDesc(e.target.value)}
                    placeholder="Action description..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white"
                  />
                  <textarea
                    rows={2}
                    value={spawnActionEffectsJson}
                    onChange={(e) => setSpawnActionEffectsJson(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-mono text-slate-200"
                  />
                </div>
              )}
            </div>

            {spawnError && <div className="text-xs text-rose-400">{spawnError}</div>}
            {spawnSuccess && (
              <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> {spawnSuccess}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!spawnName.trim() || !spawnPremise.trim() || isSpawning}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 text-white text-xs font-bold shadow-lg shadow-emerald-600/25 transition-all"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isSpawning ? 'Spawning...' : 'Spawn into Live Floor Bidding'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default InterventionModal;
