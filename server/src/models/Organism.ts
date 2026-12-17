import mongoose, { Schema, Document } from 'mongoose';

export interface IOrganismTraits {
  fovRadius: number;
  moveSpeed: number;
  metabolicRate: number;
  curiosityBias: number;
  socialBias: number;
  riskAversion: number;
}

export interface ITrustEdge {
  targetOrganismId: string;
  score: number;
  interactions: number;
  verifiedHelpful: number;
  verifiedHarmful: number;
}

export interface IPrediction {
  createdAtTick: number;
  targetType: 'entity' | 'action' | 'organism';
  targetId?: string;
  metric: 'energy' | 'health';
  expectedDelta: number;
  baselineValue: number;
  beliefIdUsed?: string;
}

export interface IOrganism extends Document {
  worldId: string;
  name: string;
  colorTheme: string;
  status: 'ALIVE' | 'DECEASED';
  generation: number;
  parentId?: string | null;
  birthTick: number;
  deathTick?: number | null;
  deathCause?: 'starvation' | 'hazard' | 'old_age' | null;
  position: { x: number; y: number };
  velocity: { dx: number; dy: number };
  headingRad: number;
  vitals: {
    energy: number;
    health: number;
    ageTicks: number;
    maxAgeTicks: number;
    carriedFood: number;
  };
  traits: IOrganismTraits;
  currentGoal: {
    actionType: 'FORAGE' | 'FLEE' | 'REST' | 'EXPLORE' | 'SEEK_BEACON' | 'SEEK_ARTIFACT' | 'APPROACH_ORGANISM';
    targetPos?: { x: number; y: number };
    targetEntityId?: string;
    expiresAtTick: number;
  };
  pendingPrediction?: IPrediction | null;
  lastPredictionError?: number | null;
  lastCognitiveTick: number;
  trustMap: ITrustEdge[];
  corePremise: string;
}

const OrganismSchema = new Schema<IOrganism>(
  {
    worldId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    colorTheme: { type: String, default: '#10B981' },
    status: { type: String, enum: ['ALIVE', 'DECEASED'], default: 'ALIVE' },
    generation: { type: Number, default: 1 },
    parentId: { type: String, default: null },
    birthTick: { type: Number, default: 0 },
    deathTick: { type: Number, default: null },
    deathCause: { type: String, enum: ['starvation', 'hazard', 'old_age', null], default: null },
    position: {
      x: { type: Number, required: true },
      y: { type: Number, required: true },
    },
    velocity: {
      dx: { type: Number, default: 0 },
      dy: { type: Number, default: 0 },
    },
    headingRad: { type: Number, default: 0 },
    vitals: {
      energy: { type: Number, default: 80 },
      health: { type: Number, default: 100 },
      ageTicks: { type: Number, default: 0 },
      maxAgeTicks: { type: Number, default: 3000 },
      carriedFood: { type: Number, default: 0 },
    },
    traits: {
      fovRadius: { type: Number, default: 210 },
      moveSpeed: { type: Number, default: 3.2 },
      metabolicRate: { type: Number, default: 0.14 },
      curiosityBias: { type: Number, default: 0.5 },
      socialBias: { type: Number, default: 0.6 },
      riskAversion: { type: Number, default: 0.5 },
    },
    currentGoal: {
      actionType: {
        type: String,
        enum: ['FORAGE', 'FLEE', 'REST', 'EXPLORE', 'SEEK_BEACON', 'SEEK_ARTIFACT', 'APPROACH_ORGANISM'],
        default: 'EXPLORE',
      },
      targetPos: { x: Number, y: Number },
      targetEntityId: String,
      expiresAtTick: { type: Number, default: 30 },
    },
    pendingPrediction: { type: Schema.Types.Mixed, default: null },
    lastPredictionError: { type: Number, default: null },
    lastCognitiveTick: { type: Number, default: -100 },
    trustMap: {
      type: [
        new Schema<ITrustEdge>(
          {
            targetOrganismId: { type: String, required: true },
            score: { type: Number, default: 0 },
            interactions: { type: Number, default: 0 },
            verifiedHelpful: { type: Number, default: 0 },
            verifiedHarmful: { type: Number, default: 0 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    corePremise: { type: String, default: '' },
  },
  { timestamps: true, collection: 'organisms' }
);

export const Organism = mongoose.model<IOrganism>('Organism', OrganismSchema);
