import { AgentReflection, IAgentReflection } from '../models';

export interface ISimilarMemory {
  reflectionId: string;
  insight: string;
  similarityScore: number;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export class VectorStoreService {
  /**
   * Search for top K similar reflections using Atlas Vector Search with local fallback
   */
  static async findSimilarReflections(
    sessionId: string,
    agentId: string,
    queryVector: number[],
    limit: number = 3,
    currentTurn: number = 0
  ): Promise<ISimilarMemory[]> {
    // 1. Try MongoDB Atlas $vectorSearch aggregation pipeline
    try {
      const pipeline: any[] = [
        {
          $vectorSearch: {
            index: 'vector_memory_index',
            path: 'embedding',
            queryVector: queryVector,
            numCandidates: Math.max(limit * 5, 20),
            limit: limit,
            filter: {
              sessionId: { $eq: sessionId },
              agentId: { $in: [agentId, 'oracle'] },
            },
          },
        },
        {
          $project: {
            _id: 1,
            insight: 1,
            similarityScore: { $meta: 'vectorSearchScore' },
          },
        },
      ];

      const results = await AgentReflection.aggregate(pipeline).exec();
      if (results && results.length > 0) {
        return results.map((r) => ({
          reflectionId: r._id.toString(),
          insight: r.insight,
          similarityScore: Number((r.similarityScore || 0).toFixed(4)),
        }));
      }
    } catch (atlasErr: any) {
      // Atlas $vectorSearch may fail if index is still indexing or when running against local standalone Mongo
      // Fallback seamlessly to in-memory cosine ranking
      console.warn(`[VectorStore] Atlas $vectorSearch not available or failed (${atlasErr.message}). Using local cosine similarity fallback.`);
    }

    // 2. Local cosine similarity + confidence + recency decay ranking
    try {
      const priorReflections = await AgentReflection.find({
        sessionId,
        agentId: { $in: [agentId, 'oracle'] },
        axiomStatus: { $ne: 'deprecated' },
        $or: [{ confidence: { $gte: 0.25 } }, { confidence: { $exists: false } }],
      })
        .select('_id insight embedding confidence turnIndex lastRecalledTurn')
        .lean();

      if (!priorReflections || priorReflections.length === 0) {
        return [];
      }

      const scored = priorReflections.map((ref) => {
        const cos = cosineSimilarity(queryVector, ref.embedding);
        const conf = typeof ref.confidence === 'number' ? ref.confidence : 0.6;
        const age = Math.max(0, currentTurn - Math.max(0, ref.turnIndex ?? 0));
        const recencyDecay = Math.exp(-age / 12);
        const recallScore = 0.65 * cos + 0.20 * conf + 0.15 * recencyDecay;
        return {
          reflectionId: (ref._id as any).toString(),
          insight: ref.insight,
          similarityScore: Number(cos.toFixed(4)),
          _recallScore: recallScore,
        };
      });

      scored.sort((a, b) => b._recallScore - a._recallScore);
      const top = scored.slice(0, limit);

      // Update lastRecalledTurn on recalled memories
      if (top.length > 0 && currentTurn >= 0) {
        await AgentReflection.updateMany(
          { _id: { $in: top.map((m) => m.reflectionId) } },
          { $set: { lastRecalledTurn: currentTurn } }
        ).catch(() => {});
      }

      return top.map(({ reflectionId, insight, similarityScore }) => ({
        reflectionId,
        insight,
        similarityScore,
      }));
    } catch (err: any) {
      console.error(`[VectorStore] Local similarity fallback failed: ${err.message}`);
      return [];
    }
  }
}
