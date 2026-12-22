import mongoose, { Schema, Document } from 'mongoose';

export type SessionStatus = 'INITIALIZING' | 'RUNNING' | 'PAUSED' | 'CONVERGED' | 'RESOLVED' | 'EXHAUSTED' | 'FAILED';
export type TurnMode = 'round_robin' | 'floor_bidding';
export type AgentStatus = 'active' | 'escaped' | 'eliminated';
export type OracleChannelType = 'VERIFIED_ALLY' | 'NEUTRAL_TELEMETRY' | 'UNKNOWN_SIGNAL' | 'HOSTILE_BROADCAST';

export interface IArenaActionDef {
  name: string;
  description: string;
  allowedAgents?: string[];
  precondition?: Record<string, any>;
  effects: {
    set?: Record<string, number | string | boolean>;
    delta?: Record<string, number>;
    setAgentStatus?: Record<string, AgentStatus>;
    revealKeys?: string[];
  };
  isIrreversible?: boolean;
  endsRun?: boolean;
  epilogueTurns?: number;
  requiresActiveOpponent?: boolean;
  consequenceTemplate?: string;
  unlockedByOracleTurn?: number;
  expiresAtDelibTurn?: number;
  oneShot?: boolean;
  used?: boolean;
  emergentMeta?: {
    createdBy: string;
    createdByName: string;
    turn: number;
    verdict: 'approved' | 'nerfed';
    costSummary: string;
    arbiterNote: string;
    counterHint?: string;
    hidden?: boolean;
  };
}

export interface IGodInterventionDef {
  id: string;
  label: string;
  description?: string;
  effects: {
    set?: Record<string, number | string | boolean>;
    delta?: Record<string, number>;
    setAgentStatus?: Record<string, AgentStatus>;
    revealKeys?: string[];
  };
  bannerTemplate: string;
  confirmRequired?: boolean;
}

export interface ITimeoutRule {
  timerKey: string;
  threshold: number;
  effects: {
    set?: Record<string, number | string | boolean>;
    setAgentStatus?: Record<string, AgentStatus>;
  };
  banner: string;
}

export interface IClockTick {
  key: string;
  delta: number;
}

export interface IShockRule {
  id: string;
  label: string;
  triggerType: 'interval' | 'threshold';
  everyTurns?: number;
  condition?: string;
  message: string;
  revealKeys?: string[];
  fired?: boolean;
}

export interface IWhisperEntry {
  id: string;
  fromAgent: string;
  toAgent: string;
  content: string;
  turnNumber: number;
}

export interface IConsequenceEntry {
  turnNumber: number;
  actor: string;
  action: string;
  target?: string;
  effectsApplied: Record<string, any>;
  isBluff: boolean;
  banner: string;
}

export interface IAgentConfig {
  id?: string;
  name: string;
  corePremise: string;
  privateBrief?: string;
  worldLore?: string;
  colorTheme: string;
  modelName?: string;
  temperature?: number;
}

export interface IEpistemicRules {
  socraticOnly: boolean;
  citeMemory: boolean;
  strictFalsification: boolean;
  maxWords?: number;
  disableMemoryRecall?: boolean;
  disableReflection?: boolean;
  channelNoiseRate?: number;
  messageDelayTurns?: number;
}

export type EpistemicTopology = 'all_to_all' | 'ring' | 'star' | 'bottleneck' | 'pairwise_random';

export interface IShockConfig {
  enabled: boolean;
  everyNTurns: number;
  shockPrompt?: string;
  shockQueue?: string[];
  shocksDelivered?: number;
}

export interface IStoryAnalysis {
  title: string;
  outcomeLabel: string;
  storyMarkdown: string;
  seededVsEmergent: {
    seededElements: string[];
    emergentElements: string[];
    bugOrLoopAnomalies: string[];
  };
  turningPoints: Array<{
    turnNumber: number;
    label: string;
    detail: string;
  }>;
  metrics: {
    totalDeliberationTurns: number;
    totalFeedEvents: number;
    actionsApplied: number;
    silentActions: number;
    bluffsDetected: number;
    firstAggressiveActionTurn?: number;
    firstIrreversibleAction?: string;
    agentDriftSummary: Array<{
      agentName: string;
      initialStance: string;
      finalStance: string;
      driftScore: number;
    }>;
    emergenceScoreLabel: string;
  };
  generatedAt: Date;
}

export interface IDialecticSession extends Document {
  topic: string;
  maxTurns: number;
  currentTurn: number;
  deliberationTurnCount?: number;
  status: SessionStatus;
  turnMode?: TurnMode;
  phase?: 'main' | 'epilogue';
  epilogueRemaining?: number;
  worldState?: Record<string, number | string | boolean>;
  allowedActions?: IArenaActionDef[];
  hiddenWorldKeys?: string[];
  agentStatuses?: Record<string, AgentStatus>;
  shockRules?: IShockRule[];
  whisperLog?: IWhisperEntry[];
  consequenceLog?: IConsequenceEntry[];
  godInterventions?: IGodInterventionDef[];
  timeoutRule?: ITimeoutRule;
  clockTick?: IClockTick;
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
  worldLoreChunksCount?: number;
  parentSessionId?: string;
  forkedFromTurn?: number;
  enableEmergentMechanics?: boolean;
  maxEmergentActionsPerAgent?: number;
  maxEmergentVarsTotal?: number;
  emergentUsage?: Record<string, number>;
  emergentVarMeta?: Record<
    string,
    {
      createdBy: string;
      createdByName: string;
      turn: number;
      hidden?: boolean;
    }
  >;
  initialSnapshot?: {
    worldState?: Record<string, any>;
    hiddenWorldKeys?: string[];
    agentStatuses?: Record<string, AgentStatus>;
    shockRules?: IShockRule[];
  };
  storyAnalysis?: IStoryAnalysis;
  metrics: {
    avgConvergenceScore: number;
    consecutiveHighScores: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const AgentConfigSchema = new Schema<IAgentConfig>({
  id: { type: String },
  name: { type: String, required: true },
  corePremise: { type: String, required: true },
  privateBrief: { type: String, default: '' },
  worldLore: { type: String, default: '' },
  colorTheme: { type: String, default: '#6366F1' },
  modelName: { type: String, default: '' },
  temperature: { type: Number },
}, { _id: false });

const EpistemicRulesSchema = new Schema<IEpistemicRules>({
  socraticOnly: { type: Boolean, default: false },
  citeMemory: { type: Boolean, default: false },
  strictFalsification: { type: Boolean, default: false },
  maxWords: { type: Number },
  disableMemoryRecall: { type: Boolean, default: false },
  disableReflection: { type: Boolean, default: false },
  channelNoiseRate: { type: Number, default: 0 },
  messageDelayTurns: { type: Number, default: 0 },
}, { _id: false });

const ShockConfigSchema = new Schema<IShockConfig>({
  enabled: { type: Boolean, default: false },
  everyNTurns: { type: Number, default: 4 },
  shockPrompt: { type: String, default: '' },
  shockQueue: { type: [String], default: [] },
  shocksDelivered: { type: Number, default: 0 },
}, { _id: false });

const DialecticSessionSchema = new Schema<IDialecticSession>(
  {
    topic: { type: String, required: true, trim: true },
    maxTurns: { type: Number, required: true, default: 12 },
    currentTurn: { type: Number, required: true, default: 0 },
    deliberationTurnCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['INITIALIZING', 'RUNNING', 'PAUSED', 'CONVERGED', 'RESOLVED', 'EXHAUSTED', 'FAILED'],
      default: 'INITIALIZING',
    },
    turnMode: {
      type: String,
      enum: ['round_robin', 'floor_bidding'],
      default: 'floor_bidding',
    },
    phase: { type: String, enum: ['main', 'epilogue'], default: 'main' },
    epilogueRemaining: { type: Number, default: 0 },
    worldState: { type: Schema.Types.Mixed, default: undefined },
    allowedActions: { type: [Schema.Types.Mixed], default: [] },
    hiddenWorldKeys: { type: [String], default: [] },
    agentStatuses: { type: Schema.Types.Mixed, default: () => ({ agent_a: 'active', agent_b: 'active' }) },
    shockRules: { type: [Schema.Types.Mixed], default: [] },
    whisperLog: { type: [Schema.Types.Mixed], default: [] },
    consequenceLog: { type: [Schema.Types.Mixed], default: [] },
    godInterventions: { type: [Schema.Types.Mixed], default: [] },
    timeoutRule: { type: Schema.Types.Mixed, default: undefined },
    clockTick: { type: Schema.Types.Mixed, default: undefined },
    agentConfig: {
      agentA: { type: AgentConfigSchema, required: true },
      agentB: { type: AgentConfigSchema, required: true },
      extraAgents: { type: [AgentConfigSchema], default: [] },
    },
    epistemicRules: { type: EpistemicRulesSchema, default: () => ({}) },
    shockConfig: { type: ShockConfigSchema, default: () => ({ enabled: false, everyNTurns: 4 }) },
    promptMode: { type: String, enum: ['minimal', 'guided'], default: 'guided' },
    topology: {
      type: String,
      enum: ['all_to_all', 'ring', 'star', 'bottleneck', 'pairwise_random'],
      default: 'all_to_all',
    },
    worldLoreMode: { type: String, enum: ['shared', 'asymmetric'], default: 'shared' },
    worldLoreChunksCount: { type: Number, default: 0 },
    parentSessionId: { type: String, default: null },
    forkedFromTurn: { type: Number, default: null },
    enableEmergentMechanics: { type: Boolean, default: false },
    maxEmergentActionsPerAgent: { type: Number, default: 2 },
    maxEmergentVarsTotal: { type: Number, default: 8 },
    emergentUsage: { type: Schema.Types.Mixed, default: () => ({}) },
    emergentVarMeta: { type: Schema.Types.Mixed, default: () => ({}) },
    initialSnapshot: { type: Schema.Types.Mixed, default: undefined },
    storyAnalysis: { type: Schema.Types.Mixed, default: undefined },
    metrics: {
      avgConvergenceScore: { type: Number, default: 0 },
      consecutiveHighScores: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
    collection: 'dialectic_sessions',
  }
);

export const DialecticSession = mongoose.model<IDialecticSession>(
  'DialecticSession',
  DialecticSessionSchema
);
