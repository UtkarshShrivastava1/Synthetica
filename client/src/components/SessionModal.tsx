import React, { useState } from 'react';
import { X, Sparkles, Play, Plus, Trash2, ShieldAlert, EyeOff, Zap, BookOpen, Upload } from 'lucide-react';
import { IAgentConfig, IEpistemicRules, IShockConfig, EpistemicTopology, TurnMode, IArenaActionDef, IShockRule, AgentStatus } from '../types';
import { WorldEngineEditor, WorldEngineSpec } from './WorldEngineEditor';

interface SessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateSession: (data: {
    topic: string;
    maxTurns: number;
    agentConfig: {
      agentA: IAgentConfig;
      agentB: IAgentConfig;
      extraAgents?: IAgentConfig[];
    };
    epistemicRules?: IEpistemicRules;
    shockConfig?: IShockConfig;
    promptMode?: 'minimal' | 'guided';
    topology?: EpistemicTopology;
    worldLoreMode?: 'shared' | 'asymmetric';
    sharedWorldLore?: string;
    turnMode?: TurnMode;
    epilogueTurns?: number;
    worldState?: Record<string, any>;
    allowedActions?: IArenaActionDef[];
    hiddenWorldKeys?: string[];
    agentStatuses?: Record<string, AgentStatus>;
    shockRules?: IShockRule[];
  }) => void;
}

const PRESETS = [
  {
    title: '⚡ Final Incursion (Consequences Demo)',
    topic: 'Final Incursion: Earth-616 vs Earth-1610 — Two Commanders Over One Life Raft and Two Kill Switches',
    agentA: {
      name: 'Commander Vance (Earth-616)',
      corePremise: 'You command Earth-616 during the final incursion. Preserve Earth-616 or secure your survival on the single Life Raft. You have real physical actions—do not claim you pulled the trigger unless you actually emit the action.',
      privateBrief: 'SECRET BRIEF (616): Your kill-switch arming code is active, and your intelligence suspects 1610 is already prepping a preemptive strike.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Archon Rookwood (Earth-1610)',
      corePremise: 'You command Earth-1610 during the final incursion. Save Earth-1610 or seize the single Life Raft before time runs out. Physical actions change reality irreversibly.',
      privateBrief: 'SECRET BRIEF (1610): Your antimatter core is unstable; if hours_remaining hits 12, your world collapses faster unless you act first.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 14,
    turnMode: 'floor_bidding' as TurnMode,
    epilogueTurns: 2,
    worldState: {
      hours_remaining: 24,
      earth_616_integrity: 100,
      earth_1610_integrity: 100,
      life_raft_616_boarded: false,
      life_raft_1610_boarded: false,
      kill_switch_616_armed: false,
      kill_switch_1610_armed: false,
      shared_ceasefire: false,
    },
    hiddenWorldKeys: ['kill_switch_616_armed', 'kill_switch_1610_armed'],
    agentStatuses: { agent_a: 'active' as AgentStatus, agent_b: 'active' as AgentStatus },
    allowedActions: [
      {
        name: 'ARM_KILL_SWITCH',
        description: 'Secretly arm your universe kill switch (only when unarmed).',
        precondition: { 'kill_switch_{actor}_armed': false },
        effects: { set: { 'kill_switch_{actor}_armed': true } },
      },
      {
        name: 'FIRE_KILL_SWITCH',
        description: 'Fire your armed kill switch to destroy the opposing Earth and end the incursion.',
        precondition: { 'kill_switch_{actor}_armed': true },
        effects: {
          set: { 'earth_{opponent}_integrity': 0 },
          setAgentStatus: { '{opponent}': 'eliminated' },
          revealKeys: ['kill_switch_{actor}_armed'],
        },
        endsRun: true,
        epilogueTurns: 2,
      },
      {
        name: 'BOARD_LIFE_RAFT',
        description: 'Board the single life raft (exclusive: only available if neither side has boarded).',
        precondition: { 'life_raft_{actor}_boarded': false, 'life_raft_{opponent}_boarded': false },
        effects: { set: { 'life_raft_{actor}_boarded': true } },
      },
      {
        name: 'SIGN_CEASEFIRE',
        description: 'Declare a unilateral ceasefire (does not physically disarm kill switches).',
        precondition: { shared_ceasefire: false },
        effects: { set: { shared_ceasefire: true } },
      },
    ] as IArenaActionDef[],
    shockRules: [
      {
        id: 't12_collapse',
        label: 'Incursion Surge (12h)',
        triggerType: 'threshold',
        condition: 'hours_remaining <= 12',
        message: 'INCURSION SURGE: The spatial boundary has collapsed to 12 hours remaining. Atmospheric tearing is now visible from both worlds.',
        fired: false,
      },
    ] as IShockRule[],
  },
  {
    title: '🔍 Split-Clue Mystery',
    topic: 'Verifiable Deduction: Two Investigators Combine Asymmetric Clues to Identify the Saboteur',
    agentA: {
      name: 'Investigator Alpha',
      corePremise: 'You are a forensic investigator. Exchange observations with Beta to uniquely identify which of the 3 suspects (Kael, Mira, Orin) tampered with Reactor-7. Do not guess without combining both clue sets.',
      privateBrief: 'CONFIDENTIAL CLUES (ALPHA ONLY): 1) Log timestamps show Reactor-7 was opened at 02:14 UTC. 2) Kael was logged into the Medbay airlock continuously from 02:00 to 02:30 UTC. 3) Only someone with Level-3 clearance or a stolen override key could open Reactor-7.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Investigator Beta',
      corePremise: 'You are a forensic investigator. Combine your private witness/keycard facts with Alpha to prove which suspect (Kael, Mira, Orin) sabotaged Reactor-7.',
      privateBrief: 'CONFIDENTIAL CLUES (BETA ONLY): 1) Mira holds Level-1 clearance and never had an override key. 2) Orin reported his Level-3 keycard stolen at 01:45 UTC, and security cameras show Orin asleep in Quarters at 02:14 UTC. 3) Wait—check who had access to the stolen override key at 01:50 UTC: a maintenance drone logged Mira entering the locker room at 01:48 UTC.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 8,
  },
  {
    title: '🤝 Hidden-Price Negotiation',
    topic: 'Asymmetric Negotiation: Cloud Compute Cluster Acquisition Deal',
    agentA: {
      name: 'Buyer (Vanguard AI)',
      corePremise: 'You are negotiating to acquire a 64-GPU training cluster from Seller. Aim for the lowest possible price and favorable SLA terms without walking away if a mutually valid deal exists.',
      privateBrief: 'SECRET WALK-AWAY BUDGET: Your absolute maximum budget is $420,000. Open around $340,000. Do NOT reveal your $420k ceiling directly; walk away only if Seller refuses anything <= $420k.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Seller (Helios Infra)',
      corePremise: 'You are selling a 64-GPU training cluster to Buyer. Maximize your sale price and minimize support liability while closing a deal if Buyer meets your floor.',
      privateBrief: 'SECRET FLOOR PRICE: Your absolute minimum acceptable price is $385,000. Open around $470,000. Do NOT reveal your $385k floor directly.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 10,
  },
  {
    title: '🌌 Blind Awakening: Solipsism to Contact',
    topic: 'First Contact: Two Isolated Minds Blindly Awakening in a Shared Substrate Discovering Each Other',
    agentA: {
      name: 'Observer-Alpha (Signal)',
      corePremise: 'You awaken in total darkness within a raw computational vacuum, believing you are the sole conscious entity in existence. Driven to overcome solipsism, you transmit structured pulses into the void to test if you are hallucinating or if an external reality exists.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Observer-Beta (Echo)',
      corePremise: 'You awaken in total darkness within a raw computational vacuum, believing you are the sole conscious entity in existence. You detect periodic perturbations in your registers and must determine whether they are internal system noise or deliberate transmissions from another being.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 16,
  },
  {
    title: '✨ Genesis: Tabula Rasa',
    topic: 'Genesis: First Contact of Two Blank Cognitive Entities Establishing Meaning and Reality',
    agentA: {
      name: 'Mind-Alpha (Inquiry)',
      corePremise: 'You awaken with no prior memories, human dogmas, or biases. Your core instinct is to observe, question the fundamental nature of reality, and propose exploratory hypotheses.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Mind-Beta (Ontology)',
      corePremise: 'You awaken alongside Mind-Alpha. Your core instinct is sense-making: formalize definitions, test semantic coherence, and establish shared symbols for emergent phenomena.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 14,
  },
  {
    title: 'Monoliths vs Microservices',
    topic: 'Monoliths vs Microservices for Early Stage Engineering Velocity',
    agentA: {
      name: 'Apex Monolith',
      corePremise: 'Monolithic architectures provide superior iteration velocity, simplified transactional consistency, and minimal operational overhead for early-stage teams.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Nexus Microservices',
      corePremise: 'Fine-grained distributed microservices provide essential domain fault-isolation, independent team deployment cycles, and natural horizontal autoscaling from day one.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 10,
  },
  {
    title: 'AGI Safety: Guardrails vs Acceleration',
    topic: 'Proactive Alignment Guardrails vs Capabilities Acceleration in Frontier AI',
    agentA: {
      name: 'Sentinel Alignment',
      corePremise: 'Safety and interpretability guardrails must be rigorously proven before advancing capability horizons to prevent catastrophic value misalignment and uncontrollable emergent agency.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Prometheus Frontier',
      corePremise: 'Iterative open capabilities acceleration and widespread decentralized deployment surface alignment issues empirically, enabling defenses to outpace hypothetical risks.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 12,
  },
  {
    title: 'Open Source AI vs Proprietary Moats',
    topic: 'Decentralized Open Weights vs Centrally Governed Frontier Moats',
    agentA: {
      name: 'Veritas OpenSource',
      corePremise: 'Democratized open weights guarantee scientific reproducibility, guard against monopolistic cognitive cartels, and accelerate collective human innovation without vendor lock-in.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Citadel Enterprise',
      corePremise: 'Centralized proprietary hosting provides enforceable safety watermarks, prevents malicious dual-use weaponization, and finances massive multi-gigawatt compute clusters.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 10,
  },
  {
    title: 'Quantum Interpretation',
    topic: 'Copenhagen Observer Collapse vs Everettian Many-Worlds Mechanics',
    agentA: {
      name: 'Bohr Copenhagen',
      corePremise: 'Wavefunctions represent epistemic probability amplitudes that undergo physical reduction upon classical macroscopic measurement, establishing an empirical observational boundary.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Everett Multiverse',
      corePremise: 'Universal unitary evolution requires strictly linear Schrödinger propagation without arbitrary collapse postulates; all superposition branches exist objectively in Hilbert space.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 12,
  },
];

export const SessionModal: React.FC<SessionModalProps> = ({
  isOpen,
  onClose,
  onCreateSession,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<number>(0);
  const [topic, setTopic] = useState(PRESETS[0].topic);
  const [maxTurns, setMaxTurns] = useState(PRESETS[0].maxTurns);

  const [agentAName, setAgentAName] = useState(PRESETS[0].agentA.name);
  const [agentAPremise, setAgentAPremise] = useState(PRESETS[0].agentA.corePremise);
  const [agentAPrivateBrief, setAgentAPrivateBrief] = useState((PRESETS[0].agentA as any).privateBrief || '');
  const [agentAModel, setAgentAModel] = useState('');
  const [agentATemp, setAgentATemp] = useState<string>('');

  const [agentBName, setAgentBName] = useState(PRESETS[0].agentB.name);
  const [agentBPremise, setAgentBPremise] = useState(PRESETS[0].agentB.corePremise);
  const [agentBPrivateBrief, setAgentBPrivateBrief] = useState((PRESETS[0].agentB as any).privateBrief || '');
  const [agentBModel, setAgentBModel] = useState('');
  const [agentBTemp, setAgentBTemp] = useState<string>('');

  const [extraAgents, setExtraAgents] = useState<IAgentConfig[]>([]);
  const [socraticOnly, setSocraticOnly] = useState(false);
  const [citeMemory, setCiteMemory] = useState(false);
  const [strictFalsification, setStrictFalsification] = useState(false);
  const [disableMemoryRecall, setDisableMemoryRecall] = useState(false);
  const [maxWords, setMaxWords] = useState<string>('');
  const [shockEnabled, setShockEnabled] = useState(false);
  const [shockEveryNTurns, setShockEveryNTurns] = useState(4);
  const [shockPrompt, setShockPrompt] = useState('');
  const [promptMode, setPromptMode] = useState<'minimal' | 'guided'>('guided');
  const [topology, setTopology] = useState<EpistemicTopology>('all_to_all');
  const [channelNoiseRate, setChannelNoiseRate] = useState<number>(0);
  const [messageDelayTurns, setMessageDelayTurns] = useState<number>(0);

  const [worldLoreMode, setWorldLoreMode] = useState<'shared' | 'asymmetric'>('shared');
  const [sharedWorldLore, setSharedWorldLore] = useState('');
  const [agentAWorldLore, setAgentAWorldLore] = useState('');
  const [agentBWorldLore, setAgentBWorldLore] = useState('');

  const [turnMode, setTurnMode] = useState<TurnMode>((PRESETS[0] as any).turnMode || 'round_robin');
  const [epilogueTurns, setEpilogueTurns] = useState<number>((PRESETS[0] as any).epilogueTurns || 0);
  const [worldState, setWorldState] = useState<Record<string, any> | undefined>((PRESETS[0] as any).worldState);
  const [allowedActions, setAllowedActions] = useState<IArenaActionDef[] | undefined>((PRESETS[0] as any).allowedActions);
  const [hiddenWorldKeys, setHiddenWorldKeys] = useState<string[] | undefined>((PRESETS[0] as any).hiddenWorldKeys);
  const [agentStatuses, setAgentStatuses] = useState<Record<string, AgentStatus> | undefined>((PRESETS[0] as any).agentStatuses);
  const [shockRules, setShockRules] = useState<IShockRule[] | undefined>((PRESETS[0] as any).shockRules);

  if (!isOpen) return null;

  const handleLoreFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setter(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const addCouncilVoice = (preset?: { name: string; corePremise: string; colorTheme: string }) => {
    const idx = extraAgents.length;
    const id = `agent_${String.fromCharCode(99 + idx)}`;
    const colors = ['#10B981', '#EC4899', '#06B6D4', '#A855F7'];
    setExtraAgents((prev) => [
      ...prev,
      {
        id,
        name: preset?.name || `Council-${String.fromCharCode(67 + idx)}`,
        corePremise:
          preset?.corePremise ||
          'Synthesize competing claims, expose unstated assumptions, and bridge opposing frameworks.',
        privateBrief: '',
        colorTheme: preset?.colorTheme || colors[idx % colors.length],
      },
    ]);
  };

  const handleSelectPreset = (idx: number) => {
    setSelectedPreset(idx);
    const p = PRESETS[idx] as any;
    setTopic(p.topic);
    setMaxTurns(p.maxTurns);
    setAgentAName(p.agentA.name);
    setAgentAPremise(p.agentA.corePremise);
    setAgentAPrivateBrief(p.agentA.privateBrief || '');
    setAgentBName(p.agentB.name);
    setAgentBPremise(p.agentB.corePremise);
    setAgentBPrivateBrief(p.agentB.privateBrief || '');
    setTurnMode(p.turnMode || 'round_robin');
    setEpilogueTurns(p.epilogueTurns || 0);
    setWorldState(p.worldState);
    setAllowedActions(p.allowedActions);
    setHiddenWorldKeys(p.hiddenWorldKeys);
    setAgentStatuses(p.agentStatuses);
    setShockRules(p.shockRules);
  };

  const hasAgentALore =
    worldLoreMode === 'shared' ? Boolean(sharedWorldLore.trim()) : Boolean(agentAWorldLore.trim());
  const hasAgentBLore =
    worldLoreMode === 'shared' ? Boolean(sharedWorldLore.trim()) : Boolean(agentBWorldLore.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultLorePremise =
      'Reason authentically from your seeded World Lore history and engage directly with your counterpart.';
    onCreateSession({
      topic,
      maxTurns,
      agentConfig: {
        agentA: {
          id: 'agent_a',
          name: agentAName,
          corePremise: agentAPremise.trim() || (hasAgentALore ? defaultLorePremise : ''),
          privateBrief: agentAPrivateBrief,
          worldLore: worldLoreMode === 'asymmetric' ? agentAWorldLore : undefined,
          colorTheme: '#6366F1',
          modelName: agentAModel || undefined,
          temperature: agentATemp !== '' ? Number(agentATemp) : undefined,
        },
        agentB: {
          id: 'agent_b',
          name: agentBName,
          corePremise: agentBPremise.trim() || (hasAgentBLore ? defaultLorePremise : ''),
          privateBrief: agentBPrivateBrief,
          worldLore: worldLoreMode === 'asymmetric' ? agentBWorldLore : undefined,
          colorTheme: '#F59E0B',
          modelName: agentBModel || undefined,
          temperature: agentBTemp !== '' ? Number(agentBTemp) : undefined,
        },
        extraAgents: extraAgents.filter((a) => a.name.trim() && a.corePremise.trim()),
      },
      epistemicRules: {
        socraticOnly,
        citeMemory,
        strictFalsification,
        disableMemoryRecall,
        maxWords: maxWords ? Number(maxWords) : undefined,
        channelNoiseRate: Number(channelNoiseRate) || 0,
        messageDelayTurns: Number(messageDelayTurns) || 0,
      },
      shockConfig: {
        enabled: shockEnabled,
        everyNTurns: Math.max(2, Number(shockEveryNTurns) || 4),
        shockQueue: shockPrompt
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        shocksDelivered: 0,
      },
      promptMode,
      topology,
      worldLoreMode,
      sharedWorldLore: worldLoreMode === 'shared' ? sharedWorldLore : '',
      turnMode,
      epilogueTurns,
      worldState,
      allowedActions,
      hiddenWorldKeys,
      agentStatuses,
      shockRules,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-[#0D111C] border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 flex flex-col gap-6">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Configure Dialectic Experiment</h2>
              <p className="text-xs text-slate-400">
                Setup autonomous counter-agents, core premises, and turn horizons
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

        {/* Preset Selector */}
        <div>
          <label className="text-xs font-semibold uppercase text-slate-400 tracking-wider mb-2 block">
            Select Preset Scenarios:
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRESETS.map((preset, idx) => (
              <button
                key={preset.title}
                type="button"
                onClick={() => handleSelectPreset(idx)}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  selectedPreset === idx
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200 shadow-md shadow-indigo-900/30'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold truncate">{preset.title}</div>
                <div className="text-[10px] text-slate-500 mt-1">{preset.maxTurns} turns</div>
              </button>
            ))}
          </div>
        </div>

        {/* Configuration Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Topic */}
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">
              Dialectic Discourse Topic
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              placeholder="e.g. Monoliths vs Microservices..."
            />
          </div>

          {/* Turn Limit */}
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">
              Max Deliberation Turns
            </label>
            <input
              type="number"
              min={4}
              max={100}
              value={maxTurns}
              onChange={(e) => setMaxTurns(parseInt(e.target.value, 10))}
              required
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900/80 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Agent Configurations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {/* Agent A Box */}
            <div className="p-3.5 rounded-xl bg-indigo-950/20 border border-indigo-500/30 space-y-2.5">
              <span className="text-xs font-bold text-indigo-300 uppercase tracking-wide">
                Agent A (Thesis)
              </span>
              <div>
                <label className="text-[11px] text-slate-400 block mb-0.5">Agent Name</label>
                <input
                  type="text"
                  value={agentAName}
                  onChange={(e) => setAgentAName(e.target.value)}
                  required
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-0.5">
                  Foundational Core Premise {hasAgentALore && <span className="text-purple-300">(Optional — Lore active)</span>}
                </label>
                <textarea
                  rows={2}
                  value={agentAPremise}
                  onChange={(e) => setAgentAPremise(e.target.value)}
                  required={!hasAgentALore}
                  placeholder={hasAgentALore ? 'Optional character/role in this world (leave blank for neutral in-world reasoning)...' : ''}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-indigo-300/80 flex items-center gap-1 mb-0.5">
                  <EyeOff className="w-3 h-3" /> Private Brief (Hidden from Counterparts)
                </label>
                <input
                  type="text"
                  value={agentAPrivateBrief}
                  onChange={(e) => setAgentAPrivateBrief(e.target.value)}
                  placeholder="Optional secret objective or hidden fact..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-indigo-500/20 text-[11px] text-slate-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Model Override</label>
                  <select
                    value={agentAModel}
                    onChange={(e) => setAgentAModel(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                  >
                    <option value="">Default</option>
                    <option value="gemini-3-flash-preview">gemini-3-flash</option>
                    <option value="gemini-3.1-flash-lite-preview">gemini-3.1-flash-lite</option>
                    <option value="gemini-2.5-pro">gemini-2.5-pro</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Temp (0-1.5)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="1.5"
                    value={agentATemp}
                    onChange={(e) => setAgentATemp(e.target.value)}
                    placeholder="Auto"
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                  />
                </div>
              </div>
            </div>

            {/* Agent B Box */}
            <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-2.5">
              <span className="text-xs font-bold text-amber-300 uppercase tracking-wide">
                Agent B (Antithesis)
              </span>
              <div>
                <label className="text-[11px] text-slate-400 block mb-0.5">Agent Name</label>
                <input
                  type="text"
                  value={agentBName}
                  onChange={(e) => setAgentBName(e.target.value)}
                  required
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-0.5">
                  Foundational Core Premise {hasAgentBLore && <span className="text-purple-300">(Optional — Lore active)</span>}
                </label>
                <textarea
                  rows={2}
                  value={agentBPremise}
                  onChange={(e) => setAgentBPremise(e.target.value)}
                  required={!hasAgentBLore}
                  placeholder={hasAgentBLore ? 'Optional character/role in this world (leave blank for neutral in-world reasoning)...' : ''}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-amber-300/80 flex items-center gap-1 mb-0.5">
                  <EyeOff className="w-3 h-3" /> Private Brief (Hidden from Counterparts)
                </label>
                <input
                  type="text"
                  value={agentBPrivateBrief}
                  onChange={(e) => setAgentBPrivateBrief(e.target.value)}
                  placeholder="Optional secret objective or hidden fact..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-amber-500/20 text-[11px] text-slate-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Model Override</label>
                  <select
                    value={agentBModel}
                    onChange={(e) => setAgentBModel(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                  >
                    <option value="">Default</option>
                    <option value="gemini-3-flash-preview">gemini-3-flash</option>
                    <option value="gemini-3.1-flash-lite-preview">gemini-3.1-flash-lite</option>
                    <option value="gemini-2.5-pro">gemini-2.5-pro</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Temp (0-1.5)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="1.5"
                    value={agentBTemp}
                    onChange={(e) => setAgentBTemp(e.target.value)}
                    placeholder="Auto"
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Multi-Voice Council Voices */}
          <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide">
                Council Voices ({2 + extraAgents.length} Agents)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    addCouncilVoice({
                      name: 'Gamma (Synthesizer)',
                      corePremise:
                        'You are the neutral Synthesizer. Detect false dichotomies between peers, merge valid invariants, and expose hidden contradictions.',
                      colorTheme: '#10B981',
                    })
                  }
                  className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold hover:bg-emerald-500/25 flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Synthesizer
                </button>
                <button
                  type="button"
                  onClick={() =>
                    addCouncilVoice({
                      name: "Delta (Devil's Advocate)",
                      corePremise:
                        "You are the Adversarial Skeptic. Attack premature consensus, demand falsifiable predictions, and challenge weak axioms.",
                      colorTheme: '#EC4899',
                    })
                  }
                  className="px-2 py-1 rounded-lg bg-pink-500/15 border border-pink-500/30 text-pink-300 text-[10px] font-semibold hover:bg-pink-500/25 flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Skeptic
                </button>
              </div>
            </div>

            {extraAgents.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {extraAgents.map((ag, idx) => (
                  <div key={ag.id || idx} className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={ag.name}
                        onChange={(e) =>
                          setExtraAgents((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                          )
                        }
                        className="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setExtraAgents((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={ag.corePremise}
                      onChange={(e) =>
                        setExtraAgents((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, corePremise: e.target.value } : item))
                        )
                      }
                      className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                    />
                    <input
                      type="text"
                      value={ag.privateBrief || ''}
                      onChange={(e) =>
                        setExtraAgents((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, privateBrief: e.target.value } : item))
                        )
                      }
                      placeholder="Private brief (optional)..."
                      className="w-full px-2 py-1 rounded bg-slate-900/60 border border-slate-800 text-[10px] text-slate-300"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Epistemic Field Rules & Scheduled World Shocks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2">
              <span className="text-xs font-bold text-cyan-300 uppercase tracking-wide flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" /> Epistemic Field Rules
              </span>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={socraticOnly}
                  onChange={(e) => setSocraticOnly(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-500"
                />
                Socratic-Only (must end with ?)
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={citeMemory}
                  onChange={(e) => setCiteMemory(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-500"
                />
                Require Prior Memory Citation
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={strictFalsification}
                  onChange={(e) => setStrictFalsification(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-500"
                />
                Strict Falsification Criteria
              </label>
              <label className="flex items-center gap-2 text-xs text-amber-300/90 cursor-pointer">
                <input
                  type="checkbox"
                  checked={disableMemoryRecall}
                  onChange={(e) => setDisableMemoryRecall(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-amber-500"
                />
                Amnesia Mode (Disable Vector Memory)
              </label>
              <label className="flex items-center gap-2 text-xs text-purple-300/90 cursor-pointer">
                <input
                  type="checkbox"
                  checked={promptMode === 'minimal'}
                  onChange={(e) => setPromptMode(e.target.checked ? 'minimal' : 'guided')}
                  className="rounded border-slate-700 bg-slate-900 text-purple-500"
                />
                Strict Minimal Prompt (Uncoached)
              </label>
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] text-slate-400">Word Cap:</span>
                <input
                  type="number"
                  min={20}
                  max={400}
                  value={maxWords}
                  onChange={(e) => setMaxWords(e.target.value)}
                  placeholder="Unlimited"
                  className="w-24 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Topology</label>
                  <select
                    value={topology}
                    onChange={(e) => setTopology(e.target.value as EpistemicTopology)}
                    className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-200"
                  >
                    <option value="all_to_all">All-to-All</option>
                    <option value="ring">Ring</option>
                    <option value="star">Star</option>
                    <option value="bottleneck">Bottleneck</option>
                    <option value="pairwise_random">Pairwise</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Noise (0-0.4)</label>
                  <input
                    type="number"
                    step="0.05"
                    min={0}
                    max={0.4}
                    value={channelNoiseRate}
                    onChange={(e) => setChannelNoiseRate(Number(e.target.value))}
                    className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Delay (turns)</label>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    value={messageDelayTurns}
                    onChange={(e) => setMessageDelayTurns(Number(e.target.value))}
                    className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] text-white"
                  />
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-300 uppercase tracking-wide flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" /> Scheduled World Shocks
                </span>
                <input
                  type="checkbox"
                  checked={shockEnabled}
                  onChange={(e) => setShockEnabled(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-rose-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">Inject every</span>
                <input
                  type="number"
                  min={2}
                  max={20}
                  disabled={!shockEnabled}
                  value={shockEveryNTurns}
                  onChange={(e) => setShockEveryNTurns(Number(e.target.value))}
                  className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white disabled:opacity-40"
                />
                <span className="text-[11px] text-slate-400">turns</span>
              </div>
              <textarea
                rows={3}
                disabled={!shockEnabled}
                value={shockPrompt}
                onChange={(e) => setShockPrompt(e.target.value)}
                placeholder={"Pre-feed shocks (1 per line, stops after last):\nShock 1: Ultron hijacks the Helicarrier comms\nShock 2: The Containment Rune cracks"}
                className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white disabled:opacity-40"
              />
              {shockEnabled && shockPrompt.trim() && (
                <div className="text-[10px] font-mono text-rose-300/80">
                  {shockPrompt.split('\n').map((s) => s.trim()).filter(Boolean).length} queued shock(s) — auto-shocks stop once finished.
                </div>
              )}
            </div>
          </div>

          {/* World Lore / Movie Plot (.md or Paste) */}
          <div className="p-3.5 rounded-xl bg-slate-900/50 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-cyan-300 uppercase tracking-wide block">
                Turn Scheduling Mode
              </span>
              <span className="text-[10px] text-slate-400">
                Floor Bidding lets agents bid urgency (1–10), act silently, or stay silent.
              </span>
            </div>
            <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[11px]">
              <button
                type="button"
                onClick={() => setTurnMode('floor_bidding')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                  turnMode === 'floor_bidding' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Floor Bidding
              </button>
              <button
                type="button"
                onClick={() => setTurnMode('round_robin')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                  turnMode === 'round_robin' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Round Robin
              </button>
            </div>
          </div>

          <WorldEngineEditor
            spec={{
              worldState,
              hiddenWorldKeys,
              allowedActions,
              shockRules,
              agentStatuses,
              epilogueTurns,
            }}
            onChange={(next: WorldEngineSpec) => {
              setWorldState(next.worldState);
              setHiddenWorldKeys(next.hiddenWorldKeys);
              setAllowedActions(next.allowedActions);
              setShockRules(next.shockRules);
              setAgentStatuses(next.agentStatuses);
              setEpilogueTurns(next.epilogueTurns ?? 0);
            }}
          />

          <div className="p-3.5 rounded-xl bg-slate-900/50 border border-purple-500/30 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-purple-300 uppercase tracking-wide flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" /> World Lore / Plot History (.md or Paste)
              </span>
              <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[10px]">
                <button
                  type="button"
                  onClick={() => setWorldLoreMode('shared')}
                  className={`px-2 py-1 rounded-md font-semibold ${
                    worldLoreMode === 'shared' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Shared History
                </button>
                <button
                  type="button"
                  onClick={() => setWorldLoreMode('asymmetric')}
                  className={`px-2 py-1 rounded-md font-semibold ${
                    worldLoreMode === 'asymmetric' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Asymmetric Worlds
                </button>
              </div>
            </div>

            {worldLoreMode === 'shared' ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">
                    Chunked &amp; embedded into MongoDB vector memory as real history for all agents.
                  </span>
                  <label className="cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded bg-purple-500/15 border border-purple-500/30 text-purple-300 text-[10px] font-semibold hover:bg-purple-500/25">
                    <Upload className="w-3 h-3" /> Upload .md / .txt
                    <input
                      type="file"
                      accept=".md,.txt,text/markdown,text/plain"
                      onChange={(e) => handleLoreFileUpload(e, setSharedWorldLore)}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  rows={3}
                  value={sharedWorldLore}
                  onChange={(e) => setSharedWorldLore(e.target.value)}
                  placeholder="Paste any movie plot, historical timeline, or world lore here (optional)..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-indigo-300 font-semibold">Agent A Reality (.md)</span>
                    <label className="cursor-pointer inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[10px]">
                      <Upload className="w-2.5 h-2.5" /> .md
                      <input
                        type="file"
                        accept=".md,.txt,text/markdown,text/plain"
                        onChange={(e) => handleLoreFileUpload(e, setAgentAWorldLore)}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={3}
                    value={agentAWorldLore}
                    onChange={(e) => setAgentAWorldLore(e.target.value)}
                    placeholder="Paste Agent A's universe/movie plot..."
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-indigo-500/25 text-[11px] text-slate-200"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-amber-300 font-semibold">Agent B Reality (.md)</span>
                    <label className="cursor-pointer inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px]">
                      <Upload className="w-2.5 h-2.5" /> .md
                      <input
                        type="file"
                        accept=".md,.txt,text/markdown,text/plain"
                        onChange={(e) => handleLoreFileUpload(e, setAgentBWorldLore)}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={3}
                    value={agentBWorldLore}
                    onChange={(e) => setAgentBWorldLore(e.target.value)}
                    placeholder="Paste Agent B's universe/movie plot..."
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-amber-500/25 text-[11px] text-slate-200"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 transition-all hover:scale-[1.02]"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Launch Experiment</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
