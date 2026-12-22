import mongoose, { Schema, Document } from 'mongoose';

export interface IScenarioPreset extends Document {
  title: string;
  config: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const ScenarioPresetSchema: Schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    config: { type: Schema.Types.Mixed, required: true },
  },
  {
    timestamps: true,
    collection: 'scenario_presets',
  }
);

ScenarioPresetSchema.index({ createdAt: -1 });

export const ScenarioPreset = mongoose.model<IScenarioPreset>('ScenarioPreset', ScenarioPresetSchema);
