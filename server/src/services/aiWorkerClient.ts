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
  sender: string;
  message: string;
}

export interface IAxiomChallengeResult {
  targetTurnIndex: number;
  action: 'challenge' | 'deprecate' | 'none';
  reason: string;
}

export interface IReflectionResult {
  insight: string;
  deltaStance: string;
  convergenceScore: number;
  noveltyScore?: number;
  rigorScore?: number;
  ruleCompliance?: boolean;
  refereeCritique?: string;
  axiomChallenge?: IAxiomChallengeResult | null;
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

export interface ISpatialAgentContext {
  id: string;
  name: string;
  species?: string;
  color_theme?: string;
  position: { x: number; y: number };
  health: number;
  energy: number;
  sapience: number;
  curiosity: number;
  fear: number;
  stability: number;
  known_axioms: string[];
  discovered_entities: string[];
  intent: string;
  core_premise?: string;
}

export interface ISpatialInteractPayload {
  speaker: ISpatialAgentContext;
  listener: ISpatialAgentContext;
  distance: number;
  shared_entities?: string[];
  recent_dialogue?: Array<{ sender: string; text: string }>;
}

export interface ISpatialInteractResult {
  speaker_message: string;
  listener_response: string;
  transferred_axioms: string[];
  shared_insight: string;
  synergy_score: number;
  recommended_joint_action?: string;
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
    agentId: string,
    corePremise: string,
    retrievedMemories: string[],
    recentTurns: IRecentTurnPayload[],
    turnIndex?: number,
    options?: {
      privateBrief?: string;
      epistemicRules?: Record<string, any>;
      roster?: Array<{ id: string; name: string }>;
      activeAxioms?: Array<{ turnIndex: number; agentId: string; insight: string; axiomStatus?: string }>;
      modelName?: string;
      temperature?: number;
    }
  ): Promise<{ response: string; source: 'gemini' | 'fallback'; modelUsed: string }> {
    try {
      const response = await client.post<{ response: string; source?: 'gemini' | 'fallback'; modelUsed?: string }>('/api/deliberate', {
        agent_id: agentId,
        core_premise: corePremise,
        retrieved_memories: retrievedMemories,
        recent_turns: recentTurns,
        turn_index: turnIndex,
        private_brief: options?.privateBrief,
        epistemic_rules: options?.epistemicRules,
        roster: options?.roster,
        active_axioms: options?.activeAxioms,
        model_name: options?.modelName || undefined,
        temperature: options?.temperature,
      });
      return {
        response: response.data.response,
        source: response.data.source || 'gemini',
        modelUsed: response.data.modelUsed || '',
      };
    } catch (error: any) {
      console.error(`[AiWorkerClient] deliberate failed: ${error.message}`);
      throw new Error(`Failed to deliberate: ${error.response?.data?.detail || error.message}`);
    }
  }

  /**
   * Request metacognitive reflection from gemini-flash / worker
   */
  static async reflect(
    agentId: string,
    corePremise: string,
    incomingMessage: string,
    agentResponse: string,
    options?: {
      epistemicRules?: Record<string, any>;
      activeAxioms?: Array<{ turnIndex: number; agentId: string; insight: string; axiomStatus?: string }>;
    }
  ): Promise<IReflectionResult> {
    try {
      const response = await client.post<IReflectionResult>('/api/reflect', {
        agent_id: agentId,
        core_premise: corePremise,
        incoming_message: incomingMessage,
        agent_response: agentResponse,
        epistemic_rules: options?.epistemicRules,
        active_axioms: options?.activeAxioms,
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
   * Request inter-agent communication & knowledge exchange
   */
  static async spatialInteract(payload: ISpatialInteractPayload): Promise<ISpatialInteractResult> {
    try {
      const response = await client.post<ISpatialInteractResult>('/api/spatial-interact', payload);
      return response.data;
    } catch (error: any) {
      console.error(`[AiWorkerClient] spatialInteract failed: ${error.message}`);
      throw new Error(`Failed to spatial interact: ${error.response?.data?.detail || error.message}`);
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
