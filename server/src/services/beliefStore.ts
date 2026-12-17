import { Belief, IBelief } from '../models';
import { AiWorkerClient } from './aiWorkerClient';
import { cosineSimilarity } from './vectorStore';

export interface RecalledBeliefItem {
  id: string;
  text: string;
  confidence: number;
  source: string;
  score: number;
}

export class BeliefStore {
  /**
   * Write-through persistence for a newly created / heard / inherited / artifact belief.
   */
  static async createBelief(params: {
    worldId: string;
    organismId: string;
    tickCreated: number;
    text: string;
    source: 'observed' | 'heard' | 'inherited' | 'artifact' | 'oracle';
    originOrganismId?: string;
    sourceBeliefId?: string;
    discoveredAtPos?: { x: number; y: number };
    confidence?: number;
  }): Promise<IBelief | null> {
    const cleanText = params.text.trim();
    if (!cleanText) return null;

    let embedding: number[] = [];
    try {
      embedding = await AiWorkerClient.embed(cleanText);
    } catch {
      embedding = [];
    }

    const doc = await Belief.create({
      worldId: params.worldId,
      organismId: params.organismId,
      tickCreated: params.tickCreated,
      text: cleanText,
      source: params.source,
      originOrganismId: params.originOrganismId || params.organismId,
      sourceBeliefId: params.sourceBeliefId,
      discoveredAtPos: params.discoveredAtPos,
      confidence: params.confidence ?? 0.6,
      supportCount: 0,
      contradictionCount: 0,
      lastRecalledTick: params.tickCreated,
      status: 'active',
      embedding,
      createdAt: new Date(),
    });
    return doc;
  }

  /**
   * Strictly subjective per-organism recall: never queries another organism's beliefs.
   * recallScore = 0.60 * cosine + 0.25 * confidence + 0.15 * exp(-age/200)
   */
  static async recallForOrganism(
    worldId: string,
    organismId: string,
    queryText: string,
    currentTick: number,
    limit: number = 4
  ): Promise<RecalledBeliefItem[]> {
    const owned = await Belief.find({
      worldId,
      organismId,
      status: { $ne: 'deprecated' },
    })
      .sort({ tickCreated: -1 })
      .limit(40)
      .lean();

    if (owned.length === 0) return [];

    let queryVec: number[] = [];
    try {
      queryVec = await AiWorkerClient.embed(queryText);
    } catch {
      queryVec = [];
    }

    const scored = owned.map((b) => {
      const cos =
        queryVec.length > 0 && b.embedding?.length === queryVec.length
          ? Math.max(0, cosineSimilarity(queryVec, b.embedding))
          : 0.5;
      const age = Math.max(0, currentTick - (b.lastRecalledTick ?? b.tickCreated));
      const recency = Math.exp(-age / 200);
      const score = 0.6 * cos + 0.25 * (b.confidence ?? 0.6) + 0.15 * recency;
      return {
        id: b._id.toString(),
        text: b.text,
        confidence: b.confidence ?? 0.6,
        source: b.source,
        score,
      };
    });

    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, limit);

    if (top.length > 0) {
      await Belief.updateMany(
        { _id: { $in: top.map((t) => t.id) } },
        { $set: { lastRecalledTick: currentTick } }
      ).catch(() => {});
    }

    return top;
  }

  /**
   * Update belief confidence from closed-loop prediction error.
   */
  static async updateFromPrediction(beliefId: string, absError: number): Promise<number | null> {
    const belief = await Belief.findById(beliefId);
    if (!belief) return null;

    const delta = absError < 8 ? 0.08 : -0.15;
    belief.confidence = Number(Math.max(0.05, Math.min(1.0, belief.confidence + delta)).toFixed(2));
    if (absError < 8) {
      belief.supportCount += 1;
    } else {
      belief.contradictionCount += 1;
    }
    if (belief.confidence < 0.2 || belief.contradictionCount >= 3) {
      belief.status = 'deprecated';
    }
    await belief.save();
    return belief.confidence;
  }
}
