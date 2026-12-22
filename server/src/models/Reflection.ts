import mongoose, { Schema, Document } from 'mongoose';
import { OracleChannelType } from './Session';

export type AxiomStatus = 'active' | 'challenged' | 'deprecated';
export type ReflectionVisibility = 'private' | 'shared' | 'public';

export interface IAgentReflection extends Document {
  sessionId: string;
  agentId: string;
  turnIndex: number;
  insight: string;
  deltaStance: string;
  convergenceScore: number;
  noveltyScore?: number;
  rigorScore?: number;
  ruleCompliance?: boolean;
  refereeCritique?: string;
  axiomStatus?: AxiomStatus;
  challengedBy?: string;
  challengeReason?: string;
  isLoreMemory?: boolean;
  visibility?: ReflectionVisibility;
  knownBy?: string[];
  channelType?: OracleChannelType;
  oracleAudience?: 'all' | string[];
  oracleSpeaker?: string;
  confidence?: number;
  supportCount?: number;
  contradictionCount?: number;
  lastRecalledTurn?: number;
  semanticAlignment?: number;
  selfNovelty?: number;
  stanceDrift?: number;
  embedding: number[];
  createdAt: Date;
}

const AgentReflectionSchema = new Schema<IAgentReflection>(
  {
    sessionId: { type: String, required: true, index: true },
    agentId: { type: String, required: true, index: true },
    turnIndex: { type: Number, required: true },
    insight: { type: String, required: true },
    deltaStance: { type: String, required: true },
    convergenceScore: { type: Number, required: true, min: 0.0, max: 1.0 },
    noveltyScore: { type: Number, min: 0.0, max: 1.0, default: 0.7 },
    rigorScore: { type: Number, min: 0.0, max: 1.0, default: 0.7 },
    ruleCompliance: { type: Boolean, default: true },
    refereeCritique: { type: String, default: '' },
    axiomStatus: { type: String, enum: ['active', 'challenged', 'deprecated'], default: 'active' },
    challengedBy: { type: String, default: '' },
    challengeReason: { type: String, default: '' },
    isLoreMemory: { type: Boolean, default: false },
    visibility: { type: String, enum: ['private', 'shared', 'public'], default: 'private' },
    knownBy: { type: [String], default: [] },
    channelType: { type: String, enum: ['VERIFIED_ALLY', 'NEUTRAL_TELEMETRY', 'UNKNOWN_SIGNAL', 'HOSTILE_BROADCAST'] },
    oracleAudience: { type: Schema.Types.Mixed, default: 'all' },
    oracleSpeaker: { type: String, default: '' },
    confidence: { type: Number, min: 0.0, max: 1.0, default: 0.6 },
    supportCount: { type: Number, default: 0 },
    contradictionCount: { type: Number, default: 0 },
    lastRecalledTurn: { type: Number, default: 0 },
    semanticAlignment: { type: Number, min: 0.0, max: 1.0, default: 0.5 },
    selfNovelty: { type: Number, min: 0.0, max: 1.0, default: 0.8 },
    stanceDrift: { type: Number, min: 0.0, max: 1.0, default: 0.2 },
    embedding: {
      type: [Number],
      required: true,
      validate: {
        validator: function (v: number[]) {
          return Array.isArray(v) && v.length > 0;
        },
        message: 'Embedding must be a non-empty array of numbers',
      },
    },
    createdAt: { type: Date, default: Date.now },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'agent_reflections',
  }
);

// Compound index for querying reflections per session and agent
AgentReflectionSchema.index({ sessionId: 1, agentId: 1, turnIndex: 1 });

export const AgentReflection = mongoose.model<IAgentReflection>(
  'AgentReflection',
  AgentReflectionSchema
);
