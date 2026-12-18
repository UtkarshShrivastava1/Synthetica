import mongoose, { Schema, Document } from 'mongoose';

export interface IRetrievedMemory {
  reflectionId: string;
  insight: string;
  similarityScore: number;
}

export interface IRawTurn extends Document {
  sessionId: string;
  turnIndex: number;
  sender: string;
  recipient: string;
  message: string;
  turnType?: 'dialogue' | 'consequence' | 'silence' | 'whisper' | 'oracle';
  privateThought?: string;
  intent?: 'SPEAK' | 'ACT_SILENTLY' | 'STAY_SILENT';
  action?: string;
  actionTarget?: string;
  actionApplied?: boolean;
  isBluff?: boolean;
  isSilentAction?: boolean;
  urgency?: number;
  whisperTo?: string;
  source?: 'gemini' | 'fallback' | 'oracle';
  modelUsed?: string;
  retrievedMemories: IRetrievedMemory[];
  timestamp: Date;
}

const RetrievedMemorySchema = new Schema<IRetrievedMemory>({
  reflectionId: { type: String, required: true },
  insight: { type: String, required: true },
  similarityScore: { type: Number, required: true },
}, { _id: false });

const RawTurnSchema = new Schema<IRawTurn>(
  {
    sessionId: { type: String, required: true, index: true },
    turnIndex: { type: Number, required: true },
    sender: { type: String, required: true },
    recipient: { type: String, required: true },
    message: { type: String, required: true },
    turnType: { type: String, enum: ['dialogue', 'consequence', 'silence', 'whisper', 'oracle'], default: 'dialogue' },
    privateThought: { type: String, default: '' },
    intent: { type: String, enum: ['SPEAK', 'ACT_SILENTLY', 'STAY_SILENT'] },
    action: { type: String, default: '' },
    actionTarget: { type: String, default: '' },
    actionApplied: { type: Boolean, default: false },
    isBluff: { type: Boolean, default: false },
    isSilentAction: { type: Boolean, default: false },
    urgency: { type: Number },
    whisperTo: { type: String, default: '' },
    source: { type: String, enum: ['gemini', 'fallback', 'oracle'], default: 'gemini' },
    modelUsed: { type: String, default: '' },
    retrievedMemories: { type: [RetrievedMemorySchema], default: [] },
    timestamp: { type: Date, default: Date.now },
  },
  {
    timestamps: false,
    collection: 'raw_turns',
  }
);

RawTurnSchema.index({ sessionId: 1, turnIndex: 1 }, { unique: true });

export const RawTurn = mongoose.model<IRawTurn>('RawTurn', RawTurnSchema);
