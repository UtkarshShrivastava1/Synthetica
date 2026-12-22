import mongoose, { Schema, Document } from 'mongoose';
import { OracleChannelType } from './Session';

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
  turnType?: 'dialogue' | 'consequence' | 'silence' | 'whisper' | 'oracle' | 'emergent_forged' | 'emergent_rejected';
  privateThought?: string;
  intent?: 'SPEAK' | 'ACT_SILENTLY' | 'STAY_SILENT';
  action?: string;
  actionTarget?: string;
  actionApplied?: boolean;
  isBluff?: boolean;
  isSilentAction?: boolean;
  urgency?: number;
  whisperTo?: string;
  channelType?: OracleChannelType;
  oracleAudience?: 'all' | string[];
  oracleSpeaker?: string;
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
    turnType: { type: String, enum: ['dialogue', 'consequence', 'silence', 'whisper', 'oracle', 'emergent_forged', 'emergent_rejected'], default: 'dialogue' },
    privateThought: { type: String, default: '' },
    intent: { type: String, enum: ['SPEAK', 'ACT_SILENTLY', 'STAY_SILENT'] },
    action: { type: String, default: '' },
    actionTarget: { type: String, default: '' },
    actionApplied: { type: Boolean, default: false },
    isBluff: { type: Boolean, default: false },
    isSilentAction: { type: Boolean, default: false },
    urgency: { type: Number },
    whisperTo: { type: String, default: '' },
    channelType: { type: String, enum: ['VERIFIED_ALLY', 'NEUTRAL_TELEMETRY', 'UNKNOWN_SIGNAL', 'HOSTILE_BROADCAST'] },
    oracleAudience: { type: Schema.Types.Mixed, default: 'all' },
    oracleSpeaker: { type: String, default: '' },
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
