import mongoose, { Schema, Document } from 'mongoose';

export interface IWorldManifest {
  seed: number;
  width: number;
  height: number;
  promptMode: 'minimal' | 'guided';
  signalingMode: 'natural' | 'symbolic';
  symbolicAlphabet?: string[];
  topology: 'spatial_proximity' | 'all_to_all' | 'ring' | 'star' | 'bottleneck';
  maxWordsPerMessage: number;
  channelNoiseRate: number;
  cognitiveEnergyCost: number;
  memoryEnabled: boolean;
  reflectionEnabled: boolean;
  reproductionEnabled: boolean;
  artifactWriteEnabled: boolean;
  resourceRegenRate: number;
  shockSchedule: Array<{ tick: number; message: string; effect?: 'drought' | 'hazard' | 'noise_spike' }>;
}

export interface IWorld extends Document {
  name: string;
  status: 'INITIALIZING' | 'RUNNING' | 'PAUSED' | 'EXTINCT' | 'COMPLETED';
  tick: number;
  ticksPerSecond: number;
  manifest: IWorldManifest;
  parentWorldId?: string | null;
  forkedAtTick?: number | null;
  summaryMetrics: {
    aliveCount: number;
    totalBorn: number;
    totalDied: number;
    meanPredictionError: number;
    cooperationEvents: number;
    artifactCount: number;
    avgBeliefConfidence: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const WorldManifestSchema = new Schema<IWorldManifest>(
  {
    seed: { type: Number, default: 42 },
    width: { type: Number, default: 1100 },
    height: { type: Number, default: 700 },
    promptMode: { type: String, enum: ['minimal', 'guided'], default: 'guided' },
    signalingMode: { type: String, enum: ['natural', 'symbolic'], default: 'natural' },
    symbolicAlphabet: { type: [String], default: ['A0', 'A1', 'B0', 'B1', 'C0', 'C1'] },
    topology: {
      type: String,
      enum: ['spatial_proximity', 'all_to_all', 'ring', 'star', 'bottleneck'],
      default: 'spatial_proximity',
    },
    maxWordsPerMessage: { type: Number, default: 50 },
    channelNoiseRate: { type: Number, default: 0 },
    cognitiveEnergyCost: { type: Number, default: 2.0 },
    memoryEnabled: { type: Boolean, default: true },
    reflectionEnabled: { type: Boolean, default: true },
    reproductionEnabled: { type: Boolean, default: true },
    artifactWriteEnabled: { type: Boolean, default: true },
    resourceRegenRate: { type: Number, default: 0.02 },
    shockSchedule: {
      type: [
        new Schema(
          {
            tick: { type: Number, required: true },
            message: { type: String, required: true },
            effect: { type: String, enum: ['drought', 'hazard', 'noise_spike'] },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
  },
  { _id: false }
);

const WorldSchema = new Schema<IWorld>(
  {
    name: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['INITIALIZING', 'RUNNING', 'PAUSED', 'EXTINCT', 'COMPLETED'],
      default: 'INITIALIZING',
    },
    tick: { type: Number, default: 0 },
    ticksPerSecond: { type: Number, default: 10 },
    manifest: { type: WorldManifestSchema, required: true },
    parentWorldId: { type: String, default: null },
    forkedAtTick: { type: Number, default: null },
    summaryMetrics: {
      aliveCount: { type: Number, default: 0 },
      totalBorn: { type: Number, default: 0 },
      totalDied: { type: Number, default: 0 },
      meanPredictionError: { type: Number, default: 0 },
      cooperationEvents: { type: Number, default: 0 },
      artifactCount: { type: Number, default: 0 },
      avgBeliefConfidence: { type: Number, default: 0.6 },
    },
  },
  { timestamps: true, collection: 'worlds' }
);

export const World = mongoose.model<IWorld>('World', WorldSchema);
