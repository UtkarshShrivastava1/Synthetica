import mongoose, { Schema, Document } from 'mongoose';

export interface ICouncilTurn {
  turnIndex: number;
  speakerId: string;
  listenerIds: string[];
  message: string;
  rawMessage: string;
  offeredBeliefId?: string;
  energyTransferred?: number;
  embedding?: number[];
  timestamp: Date;
}

export interface ICouncilEvent extends Document {
  worldId: string;
  type: 'ENCOUNTER' | 'CRISIS_COUNCIL' | 'ORACLE_SHOCK';
  location: { x: number; y: number };
  participantIds: string[];
  startedAtTick: number;
  endedAtTick?: number;
  turns: ICouncilTurn[];
  metrics: {
    semanticConvergence: number;
    noveltyScore: number;
    beliefsTransferred: number;
    totalEnergyTransferred: number;
  };
}

const CouncilEventSchema = new Schema<ICouncilEvent>(
  {
    worldId: { type: String, required: true, index: true },
    type: { type: String, enum: ['ENCOUNTER', 'CRISIS_COUNCIL', 'ORACLE_SHOCK'], default: 'ENCOUNTER' },
    location: { x: Number, y: Number },
    participantIds: { type: [String], default: [] },
    startedAtTick: { type: Number, required: true },
    endedAtTick: { type: Number },
    turns: {
      type: [
        new Schema<ICouncilTurn>(
          {
            turnIndex: Number,
            speakerId: String,
            listenerIds: [String],
            message: String,
            rawMessage: String,
            offeredBeliefId: String,
            energyTransferred: Number,
            embedding: [Number],
            timestamp: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    metrics: {
      semanticConvergence: { type: Number, default: 0 },
      noveltyScore: { type: Number, default: 0 },
      beliefsTransferred: { type: Number, default: 0 },
      totalEnergyTransferred: { type: Number, default: 0 },
    },
  },
  { collection: 'council_events' }
);

export const CouncilEvent = mongoose.model<ICouncilEvent>('CouncilEvent', CouncilEventSchema);
