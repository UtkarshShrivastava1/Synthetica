import mongoose, { Schema, Document } from 'mongoose';

export interface IWorldBeacon extends Document {
  worldId: string;
  authorId: string;
  position: { x: number; y: number };
  symbol: string;
  strength: number;
  decayPerTick: number;
  radius: number;
  createdAtTick: number;
}

const WorldBeaconSchema = new Schema<IWorldBeacon>(
  {
    worldId: { type: String, required: true, index: true },
    authorId: { type: String, required: true },
    position: {
      x: { type: Number, required: true },
      y: { type: Number, required: true },
    },
    symbol: { type: String, required: true },
    strength: { type: Number, default: 1.0 },
    decayPerTick: { type: Number, default: 0.004 },
    radius: { type: Number, default: 170 },
    createdAtTick: { type: Number, required: true },
  },
  { collection: 'world_beacons' }
);

export const WorldBeacon = mongoose.model<IWorldBeacon>('WorldBeacon', WorldBeaconSchema);
