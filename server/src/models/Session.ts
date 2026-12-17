import mongoose, { Schema, Document } from 'mongoose';

export type SessionStatus = 'INITIALIZING' | 'RUNNING' | 'PAUSED' | 'CONVERGED' | 'EXHAUSTED' | 'FAILED';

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

export interface IDialecticSession extends Document {
  topic: string;
  maxTurns: number;
  currentTurn: number;
  status: SessionStatus;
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
    status: {
      type: String,
      enum: ['INITIALIZING', 'RUNNING', 'PAUSED', 'CONVERGED', 'EXHAUSTED', 'FAILED'],
      default: 'INITIALIZING',
    },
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
