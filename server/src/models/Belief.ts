import mongoose, { Schema, Document } from 'mongoose';

export interface IBelief extends Document {
  worldId: string;
  organismId: string;
  tickCreated: number;
  text: string;
  source: 'observed' | 'heard' | 'inherited' | 'artifact' | 'oracle';
  originOrganismId?: string;
  sourceBeliefId?: string;
  discoveredAtPos?: { x: number; y: number };
  confidence: number;
  supportCount: number;
  contradictionCount: number;
  lastRecalledTick: number;
  status: 'active' | 'challenged' | 'deprecated' | 'consolidated';
  embedding: number[];
  createdAt: Date;
}

const BeliefSchema = new Schema<IBelief>(
  {
    worldId: { type: String, required: true, index: true },
    organismId: { type: String, required: true, index: true },
    tickCreated: { type: Number, required: true },
    text: { type: String, required: true },
    source: {
      type: String,
      enum: ['observed', 'heard', 'inherited', 'artifact', 'oracle'],
      default: 'observed',
    },
    originOrganismId: { type: String },
    sourceBeliefId: { type: String },
    discoveredAtPos: { x: Number, y: Number },
    confidence: { type: Number, min: 0, max: 1, default: 0.6 },
    supportCount: { type: Number, default: 0 },
    contradictionCount: { type: Number, default: 0 },
    lastRecalledTick: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['active', 'challenged', 'deprecated', 'consolidated'],
      default: 'active',
    },
    embedding: { type: [Number], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: 'beliefs' }
);

BeliefSchema.index({ worldId: 1, organismId: 1, status: 1 });

export const Belief = mongoose.model<IBelief>('Belief', BeliefSchema);
