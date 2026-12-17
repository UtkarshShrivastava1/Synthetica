import mongoose, { Schema, Document } from 'mongoose';

export interface IWorldArtifact extends Document {
  worldId: string;
  authorId: string;
  authorGeneration: number;
  position: { x: number; y: number };
  title: string;
  content: string;
  createdAtTick: number;
  readByOrganismIds: string[];
  embedding: number[];
}

const WorldArtifactSchema = new Schema<IWorldArtifact>(
  {
    worldId: { type: String, required: true, index: true },
    authorId: { type: String, required: true },
    authorGeneration: { type: Number, default: 1 },
    position: {
      x: { type: Number, required: true },
      y: { type: Number, required: true },
    },
    title: { type: String, required: true },
    content: { type: String, required: true },
    createdAtTick: { type: Number, required: true },
    readByOrganismIds: { type: [String], default: [] },
    embedding: { type: [Number], default: [] },
  },
  { collection: 'world_artifacts' }
);

export const WorldArtifact = mongoose.model<IWorldArtifact>('WorldArtifact', WorldArtifactSchema);
