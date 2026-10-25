import axios from 'axios';

const AI_WORKER_URL = process.env.AI_WORKER_URL || 'http://localhost:8005';

const client = axios.create({
  baseURL: AI_WORKER_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface IRecentTurnPayload {
  sender: 'agent_a' | 'agent_b' | 'oracle';
  message: string;
}

export interface IReflectionResult {
  insight: string;
  deltaStance: string;
  convergenceScore: number;
}

export interface ISpatialReflectPayload {
  agent_id?: string;
  core_premise?: string;
  position?: { x: number; y: number };
  perceived_objects: Array<{
    id: string;
    name: string;
    type: string;
    distance: number;
    bearing: number;
    signature: string;
  }>;
  internal_state?: { curiosity: number; fear: number; stability: number };
  recent_axioms?: string[];
}

export interface ISpatialReflectResult {
  monologue: string;
  new_axiom: string;
  delta_state: { curiosity: number; fear: number; stability: number };
  recommended_action: { action: string; target_name?: string; reason?: string };
}

export class AiWorkerClient {
  /**
   * Request embedding vector from inference worker
   */
  static async embed(text: string): Promise<number[]> {
    try {
      const response = await client.post<{ embedding: number[] }>('/api/embed', { text });
      return response.data.embedding;
    } catch (error: any) {
      console.error(`[AiWorkerClient] embed failed: ${error.message}`);
      throw new Error(`Failed to generate embedding: ${error.response?.data?.detail || error.message}`);
    }
  }

  /**
   * Request deliberate response generation from gemini-pro / worker
   */
  static async deliberate(
    agentId: 'agent_a' | 'agent_b',
    corePremise: string,
    retrievedMemories: string[],
    recentTurns: IRecentTurnPayload[],
    turnIndex?: number
  ): Promise<string> {
    try {
      const response = await client.post<{ response: string }>('/api/deliberate', {
        agent_id: agentId,
        core_premise: corePremise,
        retrieved_memories: retrievedMemories,
        recent_turns: recentTurns,
        turn_index: turnIndex,
      });
      return response.data.response;
    } catch (error: any) {
      console.error(`[AiWorkerClient] deliberate failed: ${error.message}`);
      throw new Error(`Failed to deliberate: ${error.response?.data?.detail || error.message}`);
    }
  }

  /**
   * Request metacognitive reflection from gemini-flash / worker
   */
  static async reflect(
    agentId: 'agent_a' | 'agent_b',
    corePremise: string,
    incomingMessage: string,
    agentResponse: string
  ): Promise<IReflectionResult> {
    try {
      const response = await client.post<IReflectionResult>('/api/reflect', {
        agent_id: agentId,
        core_premise: corePremise,
        incoming_message: incomingMessage,
        agent_response: agentResponse,
      });
      return response.data;
    } catch (error: any) {
      console.error(`[AiWorkerClient] reflect failed: ${error.message}`);
      throw new Error(`Failed to reflect: ${error.response?.data?.detail || error.message}`);
    }
  }

  /**
   * Request spatial sensory reflection for 2D Arena
   */
  static async spatialReflect(payload: ISpatialReflectPayload): Promise<ISpatialReflectResult> {
    try {
      const response = await client.post<ISpatialReflectResult>('/api/spatial-reflect', payload);
      return response.data;
    } catch (error: any) {
      console.error(`[AiWorkerClient] spatialReflect failed: ${error.message}`);
      throw new Error(`Failed to spatial reflect: ${error.response?.data?.detail || error.message}`);
    }
  }

  /**
   * Health check for inference microservice
   */
  static async checkHealth(): Promise<boolean> {
    try {
      const res = await client.get('/api/health');
      return res.status === 200;
    } catch {
      return false;
    }
  }
}
