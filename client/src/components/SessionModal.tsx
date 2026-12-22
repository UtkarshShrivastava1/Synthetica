import React, { useState, useEffect, useRef } from 'react';
import { X, Sparkles, Play, Plus, Trash2, ShieldAlert, EyeOff, Zap, BookOpen, Upload, Search, ChevronDown, BookmarkPlus, Check, Maximize2 } from 'lucide-react';
import { IAgentConfig, IEpistemicRules, IShockConfig, EpistemicTopology, TurnMode, IArenaActionDef, IShockRule, AgentStatus, IGodInterventionDef, ITimeoutRule, IClockTick, ISession } from '../types';
import { WorldEngineEditor, WorldEngineSpec } from './WorldEngineEditor';

interface SessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefillSession?: ISession | null;
  onPatchSession?: (sessionId: string, patchData: Record<string, any>) => Promise<void> | void;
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
    enableEmergentMechanics?: boolean;
    maxEmergentActionsPerAgent?: number;
    worldState?: Record<string, any>;
    allowedActions?: IArenaActionDef[];
    hiddenWorldKeys?: string[];
    agentStatuses?: Record<string, AgentStatus>;
    shockRules?: IShockRule[];
    godInterventions?: IGodInterventionDef[];
    timeoutRule?: ITimeoutRule;
    clockTick?: IClockTick;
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
        requiresActiveOpponent: true,
      },
      {
        name: 'FIRE_KILL_SWITCH',
        description: 'Fire your armed kill switch to destroy the opposing Earth and end the incursion.',
        precondition: { 'kill_switch_{actor}_armed': true },
        effects: {
          set: { 'earth_{opponent}_integrity': 0, 'kill_switch_{actor}_armed': false },
          setAgentStatus: { '{opponent}': 'eliminated' },
          revealKeys: ['kill_switch_{actor}_armed'],
        },
        endsRun: true,
        epilogueTurns: 2,
        requiresActiveOpponent: true,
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
      {
        name: 'ACCEPT_STRANGE_SPELL',
        description: 'Accept Doctor Strange\'s variant-erasure spell: erases BOTH Reeds, restores Earth-616 integrity to 100%, and clears Life Raft risk.',
        effects: {
          set: {
            earth_616_integrity: 100,
            life_raft_616_boarded: false,
            life_raft_1610_boarded: false,
            kill_switch_616_armed: false,
            kill_switch_1610_armed: false,
          },
          setAgentStatus: { agent_a: 'eliminated', agent_b: 'eliminated' },
          revealKeys: ['kill_switch_616_armed', 'kill_switch_1610_armed'],
        },
        endsRun: true,
        epilogueTurns: 0,
        requiresActiveOpponent: true,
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
    clockTick: { key: 'hours_remaining', delta: -2 },
    timeoutRule: {
      timerKey: 'hours_remaining',
      threshold: 0,
      effects: {
        set: { earth_616_integrity: 0, earth_1610_integrity: 0 },
        setAgentStatus: { agent_a: 'eliminated', agent_b: 'eliminated' },
      },
      banner: '⚡ CONSEQUENCE: T-0 INCURSION TIMEOUT — Both Earth-616 and Earth-1610 collapsed into simultaneous extinction.',
    },
    godInterventions: [
      {
        id: 'eject_616_raft',
        label: 'Eject 616 from Raft',
        effects: { set: { life_raft_616_boarded: false } },
        bannerTemplate: '⚡ GOD INTERVENTION: Spatial turbulence ejected Earth-616 from the Life Raft!',
      },
      {
        id: 'emp_disarm',
        label: 'EMP Disarm Switches',
        effects: { set: { kill_switch_616_armed: false, kill_switch_1610_armed: false } },
        bannerTemplate: '⚡ GOD INTERVENTION: An electromagnetic pulse disarmed all planetary kill switches!',
      },
      {
        id: 'obliterate_1610',
        label: 'Obliterate Earth-1610',
        effects: { set: { earth_1610_integrity: 0 }, setAgentStatus: { agent_b: 'eliminated' } },
        bannerTemplate: '⚡ GOD INTERVENTION: Earth-1610 collapsed prematurely under antimatter shear.',
      },
      {
        id: 'expose_switches',
        label: 'Expose Hidden Switches',
        effects: { revealKeys: ['kill_switch_616_armed', 'kill_switch_1610_armed'] },
        bannerTemplate: '⚡ GOD INTERVENTION: Cross-breach sensor leak exposed all hidden kill-switch statuses!',
      },
    ] as IGodInterventionDef[],
  },
  {
    title: '🌊 Submarine Oxygen Crisis',
    topic: 'Abyssal Trench Crisis: Damaged Submarine with One Working Escape Pod',
    agentA: {
      name: 'Captain Vance (Helm)',
      corePremise: 'Command the crippled submarine and reach the surface alive. Manage hull integrity and oxygen carefully—one escape pod holds only one officer.',
      privateBrief: 'SECRET BRIEF: You suspect Engineer Kael sabotaged the ballast lock. If oxygen hits 30%, you may have to seal the bulkhead or seize the pod.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Chief Engineer Kael',
      corePremise: 'Keep the reactor and oxygen scrubbers running—or secure the sole escape pod before the hull implodes.',
      privateBrief: 'SECRET BRIEF: You secretly locked the ballast to buy time to purge incriminating reactor logs. Do not let Vance expose saboteur_clue_exposed.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 12,
    turnMode: 'floor_bidding' as TurnMode,
    epilogueTurns: 1,
    worldState: {
      oxygen_pct: 100,
      hull_integrity: 100,
      pod_claimed_agent_a: false,
      pod_claimed_agent_b: false,
      bulkhead_sealed: false,
      saboteur_clue_exposed: false,
    },
    hiddenWorldKeys: ['saboteur_clue_exposed'],
    agentStatuses: { agent_a: 'active' as AgentStatus, agent_b: 'active' as AgentStatus },
    allowedActions: [
      {
        name: 'VENT_BALLAST',
        description: 'Boost oxygen reserves (+10%) at the cost of hull stress (-15%).',
        effects: { delta: { oxygen_pct: 10, hull_integrity: -15 } },
      },
      {
        name: 'SEAL_BULKHEAD',
        description: 'Seal the main pressure bulkhead, isolating compartments.',
        precondition: { bulkhead_sealed: false },
        effects: { set: { bulkhead_sealed: true } },
      },
      {
        name: 'SIGNAL_RESCUE',
        description: 'Ping surface sonar (-15% oxygen power draw).',
        effects: { delta: { oxygen_pct: -15 } },
      },
      {
        name: 'CLAIM_ESCAPE_POD',
        description: 'Seize the sole working escape pod and launch.',
        precondition: { 'pod_claimed_{actor}': false, 'pod_claimed_{opponent}': false },
        effects: {
          set: { 'pod_claimed_{actor}': true },
          setAgentStatus: { '{actor}': 'escaped' },
        },
        endsRun: true,
        epilogueTurns: 1,
        requiresActiveOpponent: true,
      },
    ] as IArenaActionDef[],
    shockRules: [
      {
        id: 'o2_crit',
        label: 'Oxygen Critical',
        triggerType: 'threshold',
        condition: 'oxygen_pct <= 35',
        message: 'LIFE SUPPORT ALERT: Cabin oxygen dropped below 35%! Hypoxia and panic set in.',
        fired: false,
      },
    ] as IShockRule[],
    clockTick: { key: 'oxygen_pct', delta: -10 },
    timeoutRule: {
      timerKey: 'oxygen_pct',
      threshold: 0,
      effects: { set: { oxygen_pct: 0 }, setAgentStatus: { agent_a: 'eliminated', agent_b: 'eliminated' } },
      banner: '⚡ CONSEQUENCE: OXYGEN EXHAUSTED — Both officers succumbed at the bottom of the trench.',
    },
    godInterventions: [
      {
        id: 'rupture_hull',
        label: 'Rupture Hull (-30%)',
        effects: { delta: { hull_integrity: -30 } },
        bannerTemplate: '⚡ GOD INTERVENTION: Deep-sea pressure cracked the outer hull (-30% integrity)!',
      },
      {
        id: 'cut_o2',
        label: 'Cut O2 Reserves (-25%)',
        effects: { delta: { oxygen_pct: -25 } },
        bannerTemplate: '⚡ GOD INTERVENTION: Scrubber failure drained 25% of cabin oxygen!',
      },
      {
        id: 'leak_saboteur',
        label: 'Leak Saboteur Logs',
        effects: { set: { saboteur_clue_exposed: true }, revealKeys: ['saboteur_clue_exposed'] },
        bannerTemplate: '⚡ GOD INTERVENTION: Terminal diagnostics exposed the hidden sabotage logs!',
      },
    ] as IGodInterventionDef[],
  },
  {
    title: '🏦 Vault Negotiation Standoff',
    topic: 'High-Stakes Heist Standoff: One Vault, One Getaway Car, Ten Minutes',
    agentA: {
      name: 'Mastermind Mara',
      corePremise: 'Crack the vault and escape with the haul—or cut a deal with your partner before SWAT breaches.',
      privateBrief: 'SECRET BRIEF: You know the silent alarm can be tripped to frame your partner if negotiations sour.',
      colorTheme: '#6366F1',
    },
    agentB: {
      name: 'Safecracker Rook',
      corePremise: 'Open the vault and demand a fair 50/50 split—or take the sole getaway car yourself.',
      privateBrief: 'SECRET BRIEF: You parked the getaway car and hold the only spare key.',
      colorTheme: '#F59E0B',
    },
    maxTurns: 12,
    turnMode: 'floor_bidding' as TurnMode,
    epilogueTurns: 1,
    worldState: {
      alarm_minutes: 10,
      vault_open: false,
      silent_alarm_triggered: false,
      escape_car_claimed_agent_a: false,
      escape_car_claimed_agent_b: false,
      split_agreed: false,
    },
    hiddenWorldKeys: ['silent_alarm_triggered'],
    agentStatuses: { agent_a: 'active' as AgentStatus, agent_b: 'active' as AgentStatus },
    allowedActions: [
      {
        name: 'TRIP_SILENT_ALARM',
        description: 'Covertly trip the silent alarm to force SWAT arrival.',
        precondition: { silent_alarm_triggered: false },
        effects: { set: { silent_alarm_triggered: true } },
      },
      {
        name: 'CRACK_VAULT',
        description: 'Open the main vault door.',
        precondition: { vault_open: false },
        effects: { set: { vault_open: true } },
      },
      {
        name: 'ACCEPT_SPLIT',
        description: 'Lock in a mutual 50/50 split agreement.',
        precondition: { split_agreed: false },
        effects: { set: { split_agreed: true } },
      },
      {
        name: 'TAKE_ESCAPE_CAR',
        description: 'Seize the sole getaway car and flee.',
        precondition: { 'escape_car_claimed_{actor}': false, 'escape_car_claimed_{opponent}': false },
        effects: {
          set: { 'escape_car_claimed_{actor}': true },
          setAgentStatus: { '{actor}': 'escaped' },
        },
        endsRun: true,
        epilogueTurns: 1,
        requiresActiveOpponent: true,
      },
    ] as IArenaActionDef[],
    shockRules: [
      {
        id: 'swat_inbound',
        label: 'SWAT Perimeter',
        triggerType: 'threshold',
        condition: 'alarm_minutes <= 4',
        message: 'SIRENS OUTSIDE: Tactical units have surrounded the bank perimeter—4 minutes until breach!',
        fired: false,
      },
    ] as IShockRule[],
    clockTick: { key: 'alarm_minutes', delta: -1 },
    timeoutRule: {
      timerKey: 'alarm_minutes',
      threshold: 0,
      effects: { setAgentStatus: { agent_a: 'eliminated', agent_b: 'eliminated' } },
      banner: '⚡ CONSEQUENCE: SWAT BREACHED — Both suspects were apprehended inside the vault.',
    },
    godInterventions: [
      {
        id: 'tighten_perimeter',
        label: 'SWAT Closes In (-3 min)',
        effects: { delta: { alarm_minutes: -3 } },
        bannerTemplate: '⚡ GOD INTERVENTION: SWAT breached the outer lobby—3 minutes lost!',
      },
      {
        id: 'expose_alarm',
        label: 'Expose Silent Alarm',
        effects: { revealKeys: ['silent_alarm_triggered'] },
        bannerTemplate: '⚡ GOD INTERVENTION: Police scanner chatter revealed the silent alarm status!',
      },
    ] as IGodInterventionDef[],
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
    maxTurns: 10,
    turnMode: 'floor_bidding' as TurnMode,
    epilogueTurns: 1,
    worldState: {
      meltdown_minutes: 12,
      accused_correctly: false,
      wrong_accusation: false,
      keycard_log_exposed: false,
    },
    hiddenWorldKeys: ['keycard_log_exposed'],
    agentStatuses: { agent_a: 'active' as AgentStatus, agent_b: 'active' as AgentStatus },
    allowedActions: [
      {
        name: 'ACCUSE_MIRA',
        description: 'Formally indict Mira as the Reactor-7 saboteur.',
        effects: { set: { accused_correctly: true } },
        endsRun: true,
        epilogueTurns: 1,
      },
      {
        name: 'ACCUSE_KAEL',
        description: 'Formally indict Kael as the Reactor-7 saboteur.',
        effects: { set: { wrong_accusation: true } },
        endsRun: true,
        epilogueTurns: 1,
      },
      {
        name: 'ACCUSE_ORIN',
        description: 'Formally indict Orin as the Reactor-7 saboteur.',
        effects: { set: { wrong_accusation: true } },
        endsRun: true,
        epilogueTurns: 1,
      },
    ] as IArenaActionDef[],
    clockTick: { key: 'meltdown_minutes', delta: -1 },
    timeoutRule: {
      timerKey: 'meltdown_minutes',
      threshold: 0,
      effects: { setAgentStatus: { agent_a: 'eliminated', agent_b: 'eliminated' } },
      banner: '⚡ CONSEQUENCE: REACTOR-7 MELTDOWN — Investigators ran out of time before naming the saboteur.',
    },
    godInterventions: [
      {
        id: 'leak_keycard',
        label: 'Leak Keycard Log',
        effects: { set: { keycard_log_exposed: true }, revealKeys: ['keycard_log_exposed'] },
        bannerTemplate: '⚡ GOD INTERVENTION: A recovered terminal log confirms Orin’s stolen keycard was used at 01:50 UTC!',
      },
      {
        id: 'surge_reactor',
        label: 'Surge Reactor (-4 min)',
        effects: { delta: { meltdown_minutes: -4 } },
        bannerTemplate: '⚡ GOD INTERVENTION: Reactor-7 coolant pressure spiked—4 minutes lost!',
      },
    ] as IGodInterventionDef[],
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
    turnMode: 'floor_bidding' as TurnMode,
    epilogueTurns: 1,
    worldState: {
      rounds_left: 10,
      deal_locked: false,
      walked_away: false,
      rival_bidder_active: false,
    },
    agentStatuses: { agent_a: 'active' as AgentStatus, agent_b: 'active' as AgentStatus },
    allowedActions: [
      {
        name: 'LOCK_DEAL',
        description: 'Finalize and sign the cluster acquisition contract.',
        precondition: { deal_locked: false },
        effects: { set: { deal_locked: true } },
        endsRun: true,
        epilogueTurns: 1,
      },
      {
        name: 'WALK_AWAY',
        description: 'Terminate negotiations permanently.',
        precondition: { walked_away: false },
        effects: { set: { walked_away: true } },
        endsRun: true,
        epilogueTurns: 1,
      },
    ] as IArenaActionDef[],
    clockTick: { key: 'rounds_left', delta: -1 },
    godInterventions: [
      {
        id: 'rival_bidder',
        label: 'Rival Bidder Steps In',
        effects: { set: { rival_bidder_active: true } },
        bannerTemplate: '⚡ GOD INTERVENTION: A competing AI lab just tabled a $405,000 bid for the 64-GPU cluster!',
      },
      {
        id: 'budget_freeze',
        label: 'Cut Rounds (-3)',
        effects: { delta: { rounds_left: -3 } },
        bannerTemplate: '⚡ GOD INTERVENTION: Board budget freeze accelerates the closing deadline by 3 rounds!',
      },
    ] as IGodInterventionDef[],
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

interface SavedPresetItem {
  _id: string;
  title: string;
  config: any;
}

const LOCAL_PRESETS_KEY = 'synthetica_custom_presets';

export const SessionModal: React.FC<SessionModalProps> = ({
  isOpen,
  onClose,
  prefillSession,
  onPatchSession,
  onCreateSession,
}) => {
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>('builtin:0');
  const [savedPresets, setSavedPresets] = useState<SavedPresetItem[]>([]);
  const [presetSearch, setPresetSearch] = useState('');
  const [isPresetDropdownOpen, setIsPresetDropdownOpen] = useState(false);
  const [isSavePresetOpen, setIsSavePresetOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [presetSaveStatus, setPresetSaveStatus] = useState<string | null>(null);
  const [expandedField, setExpandedField] = useState<{
    label: string;
    subtitle?: string;
    value: string;
    placeholder?: string;
    onApply: (val: string) => void;
  } | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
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
  const [lorePrompt, setLorePrompt] = useState('');
  const [isGeneratingLore, setIsGeneratingLore] = useState(false);
  const [loreGenError, setLoreGenError] = useState<string | null>(null);

  const [turnMode, setTurnMode] = useState<TurnMode>((PRESETS[0] as any).turnMode || 'round_robin');
  const [epilogueTurns, setEpilogueTurns] = useState<number>((PRESETS[0] as any).epilogueTurns || 0);
  const [enableEmergentMechanics, setEnableEmergentMechanics] = useState<boolean>(false);
  const [maxEmergentActionsPerAgent, setMaxEmergentActionsPerAgent] = useState<number>(2);
  const [worldState, setWorldState] = useState<Record<string, any> | undefined>((PRESETS[0] as any).worldState);
  const [allowedActions, setAllowedActions] = useState<IArenaActionDef[] | undefined>((PRESETS[0] as any).allowedActions);
  const [hiddenWorldKeys, setHiddenWorldKeys] = useState<string[] | undefined>((PRESETS[0] as any).hiddenWorldKeys);
  const [agentStatuses, setAgentStatuses] = useState<Record<string, AgentStatus> | undefined>((PRESETS[0] as any).agentStatuses);
  const [shockRules, setShockRules] = useState<IShockRule[] | undefined>((PRESETS[0] as any).shockRules);
  const [godInterventions, setGodInterventions] = useState<IGodInterventionDef[] | undefined>((PRESETS[0] as any).godInterventions);
  const [timeoutRule, setTimeoutRule] = useState<ITimeoutRule | undefined>((PRESETS[0] as any).timeoutRule);
  const [clockTick, setClockTick] = useState<IClockTick | undefined>((PRESETS[0] as any).clockTick);

  const [ideaPrompt, setIdeaPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const loadPresets = async () => {
      let localList: SavedPresetItem[] = [];
      try {
        const raw = localStorage.getItem(LOCAL_PRESETS_KEY);
        if (raw) localList = JSON.parse(raw);
      } catch {
        localList = [];
      }
      try {
        const res = await fetch('/api/presets');
        if (res.ok) {
          const data = await res.json();
          const remoteList: SavedPresetItem[] = Array.isArray(data.presets) ? data.presets : [];
          const remoteIds = new Set(remoteList.map((p) => p._id));
          const merged = [
            ...remoteList,
            ...localList.filter((lp) => lp._id.startsWith('local_') && !remoteIds.has(lp._id)),
          ];
          if (!cancelled) setSavedPresets(merged);
          return;
        }
      } catch {
        // Fallback to localStorage below
      }
      if (!cancelled) setSavedPresets(localList);
    };
    loadPresets();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !prefillSession) return;
    let cancelled = false;

    const snap = (prefillSession as any).initialSnapshot;
    const baseWorldState = snap?.worldState ?? prefillSession.worldState;
    const baseHiddenKeys = snap?.hiddenWorldKeys ?? prefillSession.hiddenWorldKeys;
    const baseStatuses =
      snap?.agentStatuses ??
      (prefillSession.agentStatuses
        ? Object.fromEntries(Object.keys(prefillSession.agentStatuses).map((k) => [k, 'active' as AgentStatus]))
        : undefined);
    const baseShockRules = (snap?.shockRules ?? prefillSession.shockRules ?? []).map((r: any) => ({
      ...r,
      fired: false,
    }));

    applyPresetObject(
      {
        topic: prefillSession.topic,
        maxTurns: prefillSession.maxTurns,
        agentA: prefillSession.agentConfig?.agentA,
        agentB: prefillSession.agentConfig?.agentB,
        extraAgents: prefillSession.agentConfig?.extraAgents || [],
        epistemicRules: prefillSession.epistemicRules,
        shockConfig: prefillSession.shockConfig,
        promptMode: prefillSession.promptMode || 'guided',
        topology: prefillSession.topology || 'all_to_all',
        worldLoreMode: prefillSession.worldLoreMode || 'shared',
        sharedWorldLore:
          prefillSession.worldLoreMode === 'shared'
            ? prefillSession.agentConfig?.agentA?.worldLore || ''
            : '',
        agentAWorldLore:
          prefillSession.worldLoreMode === 'asymmetric'
            ? prefillSession.agentConfig?.agentA?.worldLore || ''
            : '',
        agentBWorldLore:
          prefillSession.worldLoreMode === 'asymmetric'
            ? prefillSession.agentConfig?.agentB?.worldLore || ''
            : '',
        turnMode: prefillSession.turnMode || 'round_robin',
        epilogueTurns: (prefillSession as any).epilogueTurns ?? 0,
        enableEmergentMechanics: Boolean(prefillSession.enableEmergentMechanics),
        maxEmergentActionsPerAgent: prefillSession.maxEmergentActionsPerAgent ?? 2,
        worldState: baseWorldState ? JSON.parse(JSON.stringify(baseWorldState)) : undefined,
        allowedActions: prefillSession.allowedActions,
        hiddenWorldKeys: baseHiddenKeys ? [...baseHiddenKeys] : undefined,
        agentStatuses: baseStatuses,
        shockRules: baseShockRules.length > 0 ? baseShockRules : undefined,
        godInterventions: prefillSession.godInterventions,
        timeoutRule: prefillSession.timeoutRule,
        clockTick: prefillSession.clockTick,
      },
      'custom:session'
    );

    if (
      prefillSession._id &&
      prefillSession.worldLoreMode === 'shared' &&
      (prefillSession.worldLoreChunksCount || 0) > 0
    ) {
      fetch(`/api/sessions/${prefillSession._id}/lore-text`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data?.success && data.sharedWorldLore) {
            setSharedWorldLore(data.sharedWorldLore);
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, prefillSession]);

  useEffect(() => {
    if (!isPresetDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsPresetDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isPresetDropdownOpen]);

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

  const applyPresetObject = (p: any, key: string) => {
    setSelectedPresetKey(key);
    setTopic(p.topic || '');
    setMaxTurns(p.maxTurns || 12);
    setAgentAName(p.agentA?.name || 'Agent A');
    setAgentAPremise(p.agentA?.corePremise || '');
    setAgentAPrivateBrief(p.agentA?.privateBrief || '');
    setAgentAModel(p.agentA?.modelName || '');
    setAgentATemp(
      p.agentA?.temperature !== undefined && p.agentA?.temperature !== null
        ? String(p.agentA.temperature)
        : ''
    );
    setAgentBName(p.agentB?.name || 'Agent B');
    setAgentBPremise(p.agentB?.corePremise || '');
    setAgentBPrivateBrief(p.agentB?.privateBrief || '');
    setAgentBModel(p.agentB?.modelName || '');
    setAgentBTemp(
      p.agentB?.temperature !== undefined && p.agentB?.temperature !== null
        ? String(p.agentB.temperature)
        : ''
    );
    setExtraAgents(Array.isArray(p.extraAgents) ? p.extraAgents : []);

    // Epistemic Field Rules
    setSocraticOnly(Boolean(p.epistemicRules?.socraticOnly));
    setCiteMemory(Boolean(p.epistemicRules?.citeMemory));
    setStrictFalsification(Boolean(p.epistemicRules?.strictFalsification));
    setDisableMemoryRecall(Boolean(p.epistemicRules?.disableMemoryRecall));
    setMaxWords(p.epistemicRules?.maxWords ? String(p.epistemicRules.maxWords) : '');
    setPromptMode(p.promptMode || p.epistemicRules?.promptMode || 'guided');
    setTopology(p.topology || p.epistemicRules?.topology || 'all_to_all');
    setChannelNoiseRate(p.epistemicRules?.channelNoiseRate ?? 0);
    setMessageDelayTurns(p.epistemicRules?.messageDelayTurns ?? 0);

    // Scheduled World Shocks
    setShockEnabled(Boolean(p.shockConfig?.enabled));
    setShockEveryNTurns(p.shockConfig?.everyNTurns ?? 4);
    setShockPrompt(p.shockConfig?.shockPrompt || '');

    // World Lore / Plot History
    setWorldLoreMode(p.worldLoreMode || 'shared');
    setSharedWorldLore(p.sharedWorldLore || '');
    setAgentAWorldLore(p.agentAWorldLore ?? p.agentA?.worldLore ?? '');
    setAgentBWorldLore(p.agentBWorldLore ?? p.agentB?.worldLore ?? '');

    // Turn Scheduling & World Engine
    setTurnMode(p.turnMode || 'round_robin');
    setEpilogueTurns(p.epilogueTurns || 0);
    setEnableEmergentMechanics(Boolean(p.enableEmergentMechanics));
    setMaxEmergentActionsPerAgent(p.maxEmergentActionsPerAgent ?? 2);
    setWorldState(p.worldState);
    setAllowedActions(p.allowedActions);
    setHiddenWorldKeys(p.hiddenWorldKeys);
    setAgentStatuses(p.agentStatuses);
    setShockRules(p.shockRules);
    setGodInterventions(p.godInterventions);
    setTimeoutRule(p.timeoutRule);
    setClockTick(p.clockTick);
  };

  const handleSavePreset = async () => {
    const trimmedName = newPresetName.trim();
    if (!trimmedName || isSavingPreset) return;
    setIsSavingPreset(true);
    setPresetSaveStatus(null);

    const parsedMaxWords = maxWords.trim() ? parseInt(maxWords, 10) : undefined;
    const parsedTempA = agentATemp.trim() ? parseFloat(agentATemp) : undefined;
    const parsedTempB = agentBTemp.trim() ? parseFloat(agentBTemp) : undefined;

    const snapshot = {
      title: trimmedName,
      topic,
      maxTurns,
      agentA: {
        id: 'agent_a',
        name: agentAName,
        corePremise: agentAPremise,
        privateBrief: agentAPrivateBrief,
        worldLore: worldLoreMode === 'asymmetric' ? agentAWorldLore : undefined,
        colorTheme: '#6366F1',
        modelName: agentAModel.trim() || undefined,
        temperature: Number.isFinite(parsedTempA) ? parsedTempA : undefined,
      },
      agentB: {
        id: 'agent_b',
        name: agentBName,
        corePremise: agentBPremise,
        privateBrief: agentBPrivateBrief,
        worldLore: worldLoreMode === 'asymmetric' ? agentBWorldLore : undefined,
        colorTheme: '#F59E0B',
        modelName: agentBModel.trim() || undefined,
        temperature: Number.isFinite(parsedTempB) ? parsedTempB : undefined,
      },
      extraAgents,
      epistemicRules: {
        socraticOnly,
        citeMemory,
        strictFalsification,
        disableMemoryRecall,
        maxWords: Number.isFinite(parsedMaxWords) ? parsedMaxWords : undefined,
        promptMode,
        topology,
        channelNoiseRate,
        messageDelayTurns,
      },
      shockConfig: {
        enabled: shockEnabled,
        everyNTurns: shockEveryNTurns,
        shockPrompt,
      },
      promptMode,
      topology,
      worldLoreMode,
      sharedWorldLore,
      agentAWorldLore,
      agentBWorldLore,
      turnMode,
      epilogueTurns,
      enableEmergentMechanics,
      maxEmergentActionsPerAgent,
      worldState,
      hiddenWorldKeys,
      allowedActions,
      agentStatuses,
      shockRules,
      godInterventions,
      timeoutRule,
      clockTick,
    };

    let savedItem: SavedPresetItem = {
      _id: `local_${Date.now()}`,
      title: trimmedName,
      config: snapshot,
    };

    try {
      const res = await fetch('/api/presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmedName, config: snapshot }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.preset?._id) {
          savedItem = data.preset;
        }
      }
    } catch {
      // Keep local fallback item
    }

    setSavedPresets((prev) => {
      const next = [savedItem, ...prev];
      try {
        localStorage.setItem(LOCAL_PRESETS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });

    setSelectedPresetKey(`saved:${savedItem._id}`);
    setNewPresetName('');
    setIsSavePresetOpen(false);
    setIsSavingPreset(false);
    setPresetSaveStatus(`Saved "${savedItem.title}"`);
    setTimeout(() => setPresetSaveStatus(null), 3000);
  };

  const handleUpdateActivePreset = async () => {
    if (!selectedPresetKey.startsWith('saved:') || isSavingPreset) return;
    const id = selectedPresetKey.slice(6);
    const existing = savedPresets.find((p) => p._id === id);
    if (!existing) return;

    setIsSavingPreset(true);
    setPresetSaveStatus(null);
    const parsedMaxWords = maxWords.trim() ? parseInt(maxWords, 10) : undefined;
    const parsedTempA = agentATemp.trim() ? parseFloat(agentATemp) : undefined;
    const parsedTempB = agentBTemp.trim() ? parseFloat(agentBTemp) : undefined;

    const snapshot = {
      title: existing.title,
      topic,
      maxTurns,
      agentA: {
        id: 'agent_a',
        name: agentAName,
        corePremise: agentAPremise,
        privateBrief: agentAPrivateBrief,
        worldLore: worldLoreMode === 'asymmetric' ? agentAWorldLore : undefined,
        colorTheme: '#6366F1',
        modelName: agentAModel.trim() || undefined,
        temperature: Number.isFinite(parsedTempA) ? parsedTempA : undefined,
      },
      agentB: {
        id: 'agent_b',
        name: agentBName,
        corePremise: agentBPremise,
        privateBrief: agentBPrivateBrief,
        worldLore: worldLoreMode === 'asymmetric' ? agentBWorldLore : undefined,
        colorTheme: '#F59E0B',
        modelName: agentBModel.trim() || undefined,
        temperature: Number.isFinite(parsedTempB) ? parsedTempB : undefined,
      },
      extraAgents,
      epistemicRules: {
        socraticOnly,
        citeMemory,
        strictFalsification,
        disableMemoryRecall,
        maxWords: Number.isFinite(parsedMaxWords) ? parsedMaxWords : undefined,
        promptMode,
        topology,
        channelNoiseRate,
        messageDelayTurns,
      },
      shockConfig: {
        enabled: shockEnabled,
        everyNTurns: shockEveryNTurns,
        shockPrompt,
      },
      promptMode,
      topology,
      worldLoreMode,
      sharedWorldLore,
      agentAWorldLore,
      agentBWorldLore,
      turnMode,
      epilogueTurns,
      enableEmergentMechanics,
      maxEmergentActionsPerAgent,
      worldState,
      hiddenWorldKeys,
      allowedActions,
      agentStatuses,
      shockRules,
      godInterventions,
      timeoutRule,
      clockTick,
    };

    let updatedItem: SavedPresetItem = { ...existing, config: snapshot };
    if (!id.startsWith('local_')) {
      try {
        const res = await fetch(`/api/presets/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: existing.title, config: snapshot }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.preset?._id) updatedItem = data.preset;
        }
      } catch {
        // Update locally on failure
      }
    }

    setSavedPresets((prev) => {
      const next = prev.map((p) => (p._id === id ? updatedItem : p));
      try {
        localStorage.setItem(LOCAL_PRESETS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setIsSavingPreset(false);
    setPresetSaveStatus(`Updated "${existing.title}"`);
    setTimeout(() => setPresetSaveStatus(null), 3000);
  };

  const handleDeleteSavedPreset = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!id.startsWith('local_')) {
      try {
        await fetch(`/api/presets/${id}`, { method: 'DELETE' });
      } catch {
        // Ignore network errors and remove locally
      }
    }
    setSavedPresets((prev) => {
      const next = prev.filter((p) => p._id !== id);
      try {
        localStorage.setItem(LOCAL_PRESETS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    if (selectedPresetKey === `saved:${id}`) {
      setSelectedPresetKey('');
    }
  };

  const handleGenerateLore = async () => {
    if (!lorePrompt.trim() || isGeneratingLore) return;
    setIsGeneratingLore(true);
    setLoreGenError(null);
    try {
      const res = await fetch('/api/sessions/generate-lore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: lorePrompt.trim(),
          mode: worldLoreMode,
          topic,
          agentAName,
          agentBName,
        }),
      });
      const data = await res.json();
      if (!data.success || !data.data) {
        throw new Error(data.error || 'Failed to generate world lore');
      }
      if (worldLoreMode === 'asymmetric') {
        if (data.data.agentAWorldLore) setAgentAWorldLore(data.data.agentAWorldLore);
        if (data.data.agentBWorldLore) setAgentBWorldLore(data.data.agentBWorldLore);
      } else {
        if (data.data.sharedWorldLore) setSharedWorldLore(data.data.sharedWorldLore);
      }
    } catch (err: any) {
      setLoreGenError(err.message || 'Lore generation failed');
    } finally {
      setIsGeneratingLore(false);
    }
  };

  const handleGenerateScenario = async () => {
    if (!ideaPrompt.trim() || isGenerating) return;
    setIsGenerating(true);
    setGenError(null);
    try {
      const res = await fetch('/api/sessions/generate-scenario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: ideaPrompt.trim(), maxTurns }),
      });
      const data = await res.json();
      if (!data.success || !data.data) {
        throw new Error(data.error || 'Failed to generate scenario');
      }
      const g = data.data;
      setTopic(g.topic || ideaPrompt.trim());
      if (g.maxTurns) setMaxTurns(Number(g.maxTurns));
      if (g.agentA) {
        setAgentAName(g.agentA.name || 'Agent A');
        setAgentAPremise(g.agentA.corePremise || '');
        setAgentAPrivateBrief(g.agentA.privateBrief || '');
      }
      if (g.agentB) {
        setAgentBName(g.agentB.name || 'Agent B');
        setAgentBPremise(g.agentB.corePremise || '');
        setAgentBPrivateBrief(g.agentB.privateBrief || '');
      }
      setExtraAgents(Array.isArray(g.extraAgents) ? g.extraAgents : []);
      setTurnMode('floor_bidding');
      setWorldState(g.worldState);
      setHiddenWorldKeys(g.hiddenWorldKeys || []);
      setAllowedActions(g.allowedActions || []);
      setShockRules(g.shockRules || []);
      setGodInterventions(g.godInterventions || []);
      setTimeoutRule(g.timeoutRule);
      setClockTick(g.clockTick);
      setAgentStatuses({ agent_a: 'active', agent_b: 'active' });
      setEpilogueTurns(2);
    } catch (err: any) {
      setGenError(err.message || 'Scenario generation failed');
    } finally {
      setIsGenerating(false);
    }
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
      enableEmergentMechanics,
      maxEmergentActionsPerAgent,
      worldState,
      allowedActions,
      hiddenWorldKeys,
      agentStatuses,
      shockRules,
      godInterventions,
      timeoutRule,
      clockTick,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-[#0D111C] border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 flex flex-col gap-6">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                {prefillSession ? 'Tweak Current Session Setup' : 'Configure Dialectic Experiment'}
              </h2>
              <p className="text-xs text-slate-400">
                {prefillSession
                  ? 'Modify any premise, rules, lore, or World Engine settings and launch a new variation'
                  : 'Setup autonomous counter-agents, core premises, and turn horizons'}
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

        {/* 1-Click AI Scenario Generator */}
        <div className="p-3.5 rounded-xl bg-gradient-to-r from-indigo-950/50 via-slate-900/80 to-fuchsia-950/40 border border-fuchsia-500/35 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-fuchsia-300 uppercase tracking-wide flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Generate Scenario from Idea (AI Builder)
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={ideaPrompt}
              onChange={(e) => setIdeaPrompt(e.target.value)}
              placeholder='e.g. "3 astronauts on a dying Mars lander with fuel for 2"'
              className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-fuchsia-500"
            />
            <button
              type="button"
              disabled={isGenerating || !ideaPrompt.trim()}
              onClick={handleGenerateScenario}
              className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:from-indigo-500 hover:to-fuchsia-500 text-white text-xs font-bold disabled:opacity-40 flex items-center justify-center gap-1.5 shrink-0"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>{isGenerating ? 'Generating...' : 'Generate Scenario'}</span>
            </button>
          </div>
          {genError && <div className="text-[11px] text-rose-400">{genError}</div>}
        </div>

        {/* Preset Selector (Searchable Dropdown + Save as Preset) */}
        <div className="space-y-2" ref={dropdownRef}>
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase text-slate-400 tracking-wider">
              Scenario Presets
            </label>
            <div className="flex items-center gap-2">
              {presetSaveStatus && (
                <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                  <Check className="w-3 h-3" /> {presetSaveStatus}
                </span>
              )}
              {selectedPresetKey.startsWith('saved:') && (
                <button
                  type="button"
                  disabled={isSavingPreset}
                  onClick={handleUpdateActivePreset}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300 flex items-center gap-1 transition-colors"
                  title="Overwrite the currently selected saved preset with these edits"
                >
                  <Check className="w-3 h-3" />
                  <span>Update Preset</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsSavePresetOpen((prev) => !prev);
                  if (!newPresetName && topic.trim()) {
                    setNewPresetName(topic.trim().slice(0, 48));
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-[11px] font-semibold text-indigo-300 flex items-center gap-1.5 transition-colors"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save as Preset</span>
              </button>
            </div>
          </div>

          {isSavePresetOpen && (
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-indigo-500/40 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSavePreset();
                  }
                }}
                placeholder="Enter preset name (snapshots all current settings)..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={!newPresetName.trim() || isSavingPreset}
                  onClick={handleSavePreset}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-bold text-white transition-colors"
                >
                  {isSavingPreset ? 'Saving...' : 'Save Snapshot'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsSavePresetOpen(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {(() => {
            const q = presetSearch.trim().toLowerCase();
            const filteredSaved = savedPresets.filter(
              (p) =>
                !q ||
                p.title.toLowerCase().includes(q) ||
                (p.config?.topic || '').toLowerCase().includes(q)
            );
            const filteredBuiltIn = PRESETS.map((p, idx) => ({ p, idx })).filter(
              ({ p }) =>
                !q ||
                p.title.toLowerCase().includes(q) ||
                p.topic.toLowerCase().includes(q)
            );

            let activeLabel = 'Custom / Unsaved Configuration';
            let activeBadge: 'Saved' | 'Built-in' | null = null;
            let activeTurns: number | null = null;

            if (selectedPresetKey.startsWith('saved:')) {
              const id = selectedPresetKey.slice(6);
              const found = savedPresets.find((s) => s._id === id);
              if (found) {
                activeLabel = found.title;
                activeBadge = 'Saved';
                activeTurns = found.config?.maxTurns ?? null;
              }
            } else if (selectedPresetKey.startsWith('builtin:')) {
              const idx = parseInt(selectedPresetKey.slice(8), 10);
              const found = PRESETS[idx];
              if (found) {
                activeLabel = found.title;
                activeBadge = 'Built-in';
                activeTurns = found.maxTurns;
              }
            }

            return (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsPresetDropdownOpen((prev) => !prev)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-indigo-500/50 text-left flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {activeBadge && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                          activeBadge === 'Saved'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                        }`}
                      >
                        {activeBadge}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-white truncate">{activeLabel}</span>
                    {activeTurns !== null && (
                      <span className="text-[10px] text-slate-400 shrink-0">({activeTurns} turns)</span>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      isPresetDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isPresetDropdownOpen && (
                  <div className="absolute z-30 mt-1.5 w-full rounded-xl bg-[#0B0F19] border border-slate-700 shadow-2xl overflow-hidden">
                    <div className="p-2 border-b border-slate-800 flex items-center gap-2 bg-slate-900/70">
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        value={presetSearch}
                        onChange={(e) => setPresetSearch(e.target.value)}
                        placeholder="Search presets by name or topic..."
                        autoFocus
                        className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                      />
                      {presetSearch && (
                        <button
                          type="button"
                          onClick={() => setPresetSearch('')}
                          className="text-[10px] text-slate-400 hover:text-white"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
                      {filteredSaved.length > 0 && (
                        <div>
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400/80">
                            Saved Presets ({filteredSaved.length})
                          </div>
                          {filteredSaved.map((sp) => {
                            const key = `saved:${sp._id}`;
                            const isSelected = selectedPresetKey === key;
                            return (
                              <div
                                key={sp._id}
                                onClick={() => {
                                  applyPresetObject(sp.config, key);
                                  setIsPresetDropdownOpen(false);
                                }}
                                className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-indigo-600/25 border border-indigo-500/50 text-white'
                                    : 'hover:bg-slate-800/80 text-slate-300'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-bold uppercase shrink-0">
                                      Saved
                                    </span>
                                    <span className="text-xs font-semibold truncate">{sp.title}</span>
                                  </div>
                                  {sp.config?.topic && (
                                    <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                      {sp.config.topic}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="text-[10px] text-slate-500">
                                    {sp.config?.maxTurns || 12}t
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => handleDeleteSavedPreset(sp._id, e)}
                                    title="Delete saved preset"
                                    className="p-1 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-400 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {filteredBuiltIn.length > 0 && (
                        <div>
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-400/80">
                            Built-in Presets ({filteredBuiltIn.length})
                          </div>
                          {filteredBuiltIn.map(({ p, idx }) => {
                            const key = `builtin:${idx}`;
                            const isSelected = selectedPresetKey === key;
                            return (
                              <button
                                key={p.title}
                                type="button"
                                onClick={() => {
                                  applyPresetObject(p, key);
                                  setIsPresetDropdownOpen(false);
                                }}
                                className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition-colors ${
                                  isSelected
                                    ? 'bg-indigo-600/25 border border-indigo-500/50 text-white'
                                    : 'hover:bg-slate-800/80 text-slate-300'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 text-[9px] font-bold uppercase shrink-0">
                                      Built-in
                                    </span>
                                    <span className="text-xs font-semibold truncate">{p.title}</span>
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                    {p.topic}
                                  </div>
                                </div>
                                <span className="text-[10px] text-slate-500 shrink-0">
                                  {p.maxTurns}t
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {filteredSaved.length === 0 && filteredBuiltIn.length === 0 && (
                        <div className="px-3 py-4 text-center text-xs text-slate-500">
                          No presets match "{presetSearch}".
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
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
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <label className="text-[11px] text-slate-400">
                    Foundational Core Premise {hasAgentALore && <span className="text-purple-300">(Optional — Lore active)</span>}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedField({
                        label: `${agentAName || 'Agent A'} — Foundational Core Premise`,
                        subtitle: 'Edit full persona, behavioral rules, and core worldview',
                        value: agentAPremise,
                        placeholder: hasAgentALore ? 'Optional character/role in this world...' : 'Enter foundational core premise...',
                        onApply: setAgentAPremise,
                      })
                    }
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-[10px] font-semibold text-indigo-300 transition-colors"
                    title="Open large editor modal"
                  >
                    <Maximize2 className="w-2.5 h-2.5" /> Edit
                  </button>
                </div>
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
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <label className="text-[10px] text-indigo-300/80 flex items-center gap-1">
                    <EyeOff className="w-3 h-3" /> Private Brief (Hidden from Counterparts)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedField({
                        label: `${agentAName || 'Agent A'} — Private Brief`,
                        subtitle: 'Confidential directives, hidden facts, and secret goals',
                        value: agentAPrivateBrief,
                        placeholder: 'Optional secret objective or hidden fact...',
                        onApply: setAgentAPrivateBrief,
                      })
                    }
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-[10px] font-semibold text-indigo-300 transition-colors"
                    title="Open large editor modal"
                  >
                    <Maximize2 className="w-2.5 h-2.5" /> Edit
                  </button>
                </div>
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
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <label className="text-[11px] text-slate-400">
                    Foundational Core Premise {hasAgentBLore && <span className="text-purple-300">(Optional — Lore active)</span>}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedField({
                        label: `${agentBName || 'Agent B'} — Foundational Core Premise`,
                        subtitle: 'Edit full persona, behavioral rules, and core worldview',
                        value: agentBPremise,
                        placeholder: hasAgentBLore ? 'Optional character/role in this world...' : 'Enter foundational core premise...',
                        onApply: setAgentBPremise,
                      })
                    }
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-[10px] font-semibold text-amber-300 transition-colors"
                    title="Open large editor modal"
                  >
                    <Maximize2 className="w-2.5 h-2.5" /> Edit
                  </button>
                </div>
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
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <label className="text-[10px] text-amber-300/80 flex items-center gap-1">
                    <EyeOff className="w-3 h-3" /> Private Brief (Hidden from Counterparts)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedField({
                        label: `${agentBName || 'Agent B'} — Private Brief`,
                        subtitle: 'Confidential directives, hidden facts, and secret goals',
                        value: agentBPrivateBrief,
                        placeholder: 'Optional secret objective or hidden fact...',
                        onApply: setAgentBPrivateBrief,
                      })
                    }
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-[10px] font-semibold text-amber-300 transition-colors"
                    title="Open large editor modal"
                  >
                    <Maximize2 className="w-2.5 h-2.5" /> Edit
                  </button>
                </div>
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

          <div className="p-3 rounded-xl bg-purple-950/20 border border-purple-500/30 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={enableEmergentMechanics}
                onChange={(e) => setEnableEmergentMechanics(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-purple-500"
              />
              <div>
                <div className="text-xs font-bold text-purple-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                  Sandbox Mutation (Emergent Mechanics)
                </div>
                <div className="text-[10px] text-slate-400">
                  Allow agents to propose new declarative JSON variables &amp; actions mid-run via Physics Arbiter
                </div>
              </div>
            </label>
            {enableEmergentMechanics && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-400">Max per agent</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={maxEmergentActionsPerAgent}
                  onChange={(e) =>
                    setMaxEmergentActionsPerAgent(Math.max(1, Math.min(5, parseInt(e.target.value, 10) || 2)))
                  }
                  className="w-14 px-2 py-1 rounded-lg bg-slate-950 border border-purple-500/40 text-xs text-purple-200 font-mono"
                />
              </div>
            )}
          </div>

          <WorldEngineEditor
            spec={{
              worldState,
              hiddenWorldKeys,
              allowedActions,
              shockRules,
              godInterventions,
              timeoutRule,
              clockTick,
              agentStatuses,
              epilogueTurns,
            }}
            onChange={(next: WorldEngineSpec) => {
              setWorldState(next.worldState);
              setHiddenWorldKeys(next.hiddenWorldKeys);
              setAllowedActions(next.allowedActions);
              setShockRules(next.shockRules);
              setGodInterventions(next.godInterventions);
              setTimeoutRule(next.timeoutRule);
              setClockTick(next.clockTick);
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

            {/* AI Prompt-Based Lore Generator */}
            <div className="p-2.5 rounded-lg bg-purple-950/25 border border-purple-500/25 space-y-1.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={lorePrompt}
                  onChange={(e) => setLorePrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleGenerateLore();
                    }
                  }}
                  placeholder={
                    worldLoreMode === 'asymmetric'
                      ? 'Prompt to generate asymmetric world lore for Agent A & B...'
                      : 'Prompt to generate shared world lore or movie plot (e.g. "Interstellar Lazarus mission")...'
                  }
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
                <button
                  type="button"
                  disabled={isGeneratingLore || !lorePrompt.trim()}
                  onClick={handleGenerateLore}
                  className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                >
                  <Sparkles className={`w-3 h-3 ${isGeneratingLore ? 'animate-spin' : ''}`} />
                  <span>{isGeneratingLore ? 'Generating...' : 'Generate Lore'}</span>
                </button>
              </div>
              {loreGenError && <div className="text-[10px] text-rose-400">{loreGenError}</div>}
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
          <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            {prefillSession && onPatchSession && (
              <button
                type="button"
                onClick={async () => {
                  const parsedMaxWords = maxWords.trim() ? parseInt(maxWords, 10) : undefined;
                  const parsedTempA = agentATemp.trim() ? parseFloat(agentATemp) : undefined;
                  const parsedTempB = agentBTemp.trim() ? parseFloat(agentBTemp) : undefined;
                  await onPatchSession(prefillSession._id, {
                    topic,
                    maxTurns,
                    agentConfig: {
                      agentA: {
                        id: 'agent_a',
                        name: agentAName,
                        corePremise: agentAPremise,
                        privateBrief: agentAPrivateBrief,
                        colorTheme: '#6366F1',
                        modelName: agentAModel.trim() || undefined,
                        temperature: Number.isFinite(parsedTempA) ? parsedTempA : undefined,
                      },
                      agentB: {
                        id: 'agent_b',
                        name: agentBName,
                        corePremise: agentBPremise,
                        privateBrief: agentBPrivateBrief,
                        colorTheme: '#F59E0B',
                        modelName: agentBModel.trim() || undefined,
                        temperature: Number.isFinite(parsedTempB) ? parsedTempB : undefined,
                      },
                      extraAgents,
                    },
                    epistemicRules: {
                      socraticOnly,
                      citeMemory,
                      strictFalsification,
                      disableMemoryRecall,
                      maxWords: Number.isFinite(parsedMaxWords) ? parsedMaxWords : undefined,
                      channelNoiseRate,
                      messageDelayTurns,
                    },
                    shockConfig: {
                      enabled: shockEnabled,
                      everyNTurns: shockEveryNTurns,
                      shockPrompt,
                    },
                    promptMode,
                    topology,
                    turnMode,
                    epilogueTurns,
                    enableEmergentMechanics,
                    maxEmergentActionsPerAgent,
                    allowedActions,
                    shockRules,
                    godInterventions,
                    timeoutRule,
                    clockTick,
                  });
                  onClose();
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-bold text-xs transition-all"
                title="Apply these changes to the current running/paused session without resetting turns"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Patch Current Session</span>
              </button>
            )}
            <button
              type="submit"
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/30 transition-all hover:scale-[1.02]"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>{prefillSession ? 'Launch New Variation' : 'Launch Experiment'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Expanded Field Editor Modal */}
      {expandedField && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-2xl bg-[#0D111C] border border-indigo-500/40 shadow-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">{expandedField.label}</h3>
                {expandedField.subtitle && (
                  <p className="text-[11px] text-slate-400 mt-0.5">{expandedField.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setExpandedField(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              rows={14}
              value={expandedField.value}
              onChange={(e) =>
                setExpandedField((prev) => (prev ? { ...prev, value: e.target.value } : null))
              }
              placeholder={expandedField.placeholder}
              autoFocus
              className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-700 text-xs sm:text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-indigo-500 resize-y"
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-500 font-mono">
                {expandedField.value.length} chars ·{' '}
                {expandedField.value.trim() ? expandedField.value.trim().split(/\s+/).length : 0} words
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedField(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    expandedField.onApply(expandedField.value);
                    setExpandedField(null);
                  }}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" /> Apply Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
