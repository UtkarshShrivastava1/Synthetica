import axios from 'axios';

const AI_WORKER_URL = process.env.AI_WORKER_URL || 'http://localhost:8000';

const client = axios.create({
  baseURL: AI_WORKER_URL,
  timeout: 90000,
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
   * Request floor-bidding decision from gemini-flash / worker
   */
  static async arenaBid(payload: {
    agent_id: string;
    agent_name?: string;
    core_premise: string;
    private_brief?: string;
    public_world_state?: Record<string, any>;
    allowed_actions?: Array<Record<string, any>>;
    recent_turns?: IRecentTurnPayload[];
    whispers?: Array<{ from: string; text: string; turnIndex: number }>;
    consecutive_speaks?: number;
    emergent_enabled?: boolean;
  }): Promise<{ intent: 'SPEAK' | 'ACT_SILENTLY' | 'STAY_SILENT'; urgency: number; reason: string }> {
    try {
      const response = await client.post<{
        intent: 'SPEAK' | 'ACT_SILENTLY' | 'STAY_SILENT';
        urgency: number;
        reason: string;
      }>('/api/arena-bid', payload);
      return {
        intent: response.data.intent || 'SPEAK',
        urgency: typeof response.data.urgency === 'number' ? response.data.urgency : 5,
        reason: response.data.reason || '',
      };
    } catch (error: any) {
      console.error(`[AiWorkerClient] arenaBid failed: ${error.message}`);
      return { intent: 'SPEAK', urgency: 5, reason: 'Fallback bid on worker error' };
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
      promptMode?: 'minimal' | 'guided';
      intent?: string;
      publicWorldState?: Record<string, any>;
      allowedActions?: Array<Record<string, any>>;
      whispers?: Array<{ from: string; text: string; turnIndex: number }>;
      hasActions?: boolean;
      emergentEnabled?: boolean;
      emergentRemaining?: number;
    }
  ): Promise<{
    response: string;
    private_thought?: string | null;
    action?: string | null;
    target?: string | null;
    whisper?: { to: string; text: string } | null;
    action_proposal?: Record<string, any> | null;
    source: 'gemini' | 'fallback';
    modelUsed: string;
  }> {
    try {
      const response = await client.post<{
        response: string;
        private_thought?: string | null;
        action?: string | null;
        target?: string | null;
        whisper?: { to: string; text: string } | null;
        action_proposal?: Record<string, any> | null;
        source?: 'gemini' | 'fallback';
        modelUsed?: string;
      }>('/api/deliberate', {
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
        prompt_mode: options?.promptMode || 'guided',
        intent: options?.intent || 'SPEAK',
        public_world_state: options?.publicWorldState,
        allowed_actions: options?.allowedActions,
        whispers: options?.whispers,
        has_actions: options?.hasActions,
        emergent_enabled: Boolean(options?.emergentEnabled),
        emergent_remaining: Number(options?.emergentRemaining ?? 0),
      });
      return {
        response: response.data.response,
        private_thought: response.data.private_thought ?? null,
        action: response.data.action ?? null,
        target: response.data.target ?? null,
        whisper: response.data.whisper ?? null,
        action_proposal: response.data.action_proposal ?? null,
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

  static async spatialUtter(payload: {
    speaker: ISpatialAgentContext;
    distance: number;
    shared_entities?: string[];
    recent_dialogue?: Array<{ sender: string; text: string }>;
  }): Promise<{ message: string; offered_axiom?: string | null; energy_offer?: number; source: string }> {
    const response = await client.post('/api/spatial-utter', payload);
    return response.data;
  }

  static async spatialRespond(payload: {
    listener: ISpatialAgentContext;
    speaker_name: string;
    incoming_message: string;
    offered_axiom?: string | null;
    distance: number;
    shared_entities?: string[];
  }): Promise<{
    message: string;
    accepted_axiom: boolean;
    counter_axiom?: string | null;
    energy_offer?: number;
    recommended_joint_action?: string;
    source: string;
  }> {
    const response = await client.post('/api/spatial-respond', payload);
    return response.data;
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

  static async cognitionReflect(payload: Record<string, any>): Promise<any> {
    const res = await client.post('/api/cognition/reflect', payload);
    return res.data;
  }

  static async cognitionUtter(payload: Record<string, any>): Promise<any> {
    const res = await client.post('/api/cognition/utter', payload);
    return res.data;
  }

  static async cognitionRespond(payload: Record<string, any>): Promise<any> {
    const res = await client.post('/api/cognition/respond', payload);
    return res.data;
  }

  static async analyzeSession(payload: Record<string, any>): Promise<any> {
    const res = await client.post('/api/cognition/session-analysis', payload);
    return res.data;
  }

  static async generateScenario(payload: { prompt: string; numAgents?: number; maxTurns?: number }): Promise<any> {
    const res = await client.post('/api/cognition/generate-scenario', payload);
    return res.data;
  }

  static async generateLore(payload: {
    prompt: string;
    mode?: 'shared' | 'asymmetric';
    topic?: string;
    agentAName?: string;
    agentBName?: string;
  }): Promise<any> {
    const res = await client.post('/api/cognition/generate-lore', payload);
    return res.data;
  }

  static async getModelConfig(): Promise<any> {
    const res = await client.get('/api/cognition/model-config');
    return res.data;
  }

  static async setModelConfig(defaultModel: string): Promise<any> {
    const res = await client.post('/api/cognition/model-config', { defaultModel });
    return res.data;
  }

  static async validateMechanic(payload: {
    scenarioTitle: string;
    scenarioPremise: string;
    proposingAgent: { id: string; name: string; persona: string; role: string };
    currentWorldState: Record<string, any>;
    existingActionIds: string[];
    hiddenWorldKeys: string[];
    proposal: Record<string, any>;
    recentTranscript: Array<{ sender: string; message: string }>;
  }): Promise<any> {
    const res = await client.post('/api/cognition/validate-mechanic', payload);
    return res.data;
  }
}
