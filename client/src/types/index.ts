export type SessionStatus = 'INITIALIZING' | 'RUNNING' | 'PAUSED' | 'CONVERGED' | 'RESOLVED' | 'EXHAUSTED' | 'FAILED';
export type TurnMode = 'round_robin' | 'floor_bidding';
export type AgentStatus = 'active' | 'escaped' | 'eliminated';

export interface IArenaActionDef {
  name: string;
  description: string;
  allowedAgents?: string[];
  precondition?: Record<string, any>;
  effects: {
    set?: Record<string, number | string | boolean>;
    delta?: Record<string, number>;
    setAgentStatus?: Record<string, AgentStatus>;
    revealKeys?: string[];
  };
  isIrreversible?: boolean;
  endsRun?: boolean;
  epilogueTurns?: number;
  consequenceTemplate?: string;
}

export interface IShockRule {
  id: string;
  label: string;
  triggerType: 'interval' | 'threshold';
  everyTurns?: number;
  condition?: string;
  message: string;
  revealKeys?: string[];
  fired?: boolean;
}

export interface IConsequenceEntry {
  turnNumber: number;
  actor: string;
  action: string;
  target?: string;
  effectsApplied: Record<string, any>;
  isBluff: boolean;
  banner: string;
}

export interface IAgentConfig {
  id?: string;
  name: string;
  corePremise: string;
  privateBrief?: string;
  worldLore?: string;
  colorTheme: string;
  modelName?: string;
  temperature?: number;
}

export interface IEpistemicRules {
  socraticOnly: boolean;
  citeMemory: boolean;
  strictFalsification: boolean;
  maxWords?: number;
  disableMemoryRecall?: boolean;
  disableReflection?: boolean;
  channelNoiseRate?: number;
  messageDelayTurns?: number;
}

export type EpistemicTopology = 'all_to_all' | 'ring' | 'star' | 'bottleneck' | 'pairwise_random';

export interface IShockConfig {
  enabled: boolean;
  everyNTurns: number;
  shockPrompt?: string;
  shockQueue?: string[];
  shocksDelivered?: number;
}

export interface ISession {
  _id: string;
  topic: string;
  maxTurns: number;
  currentTurn: number;
  deliberationTurnCount?: number;
  status: SessionStatus;
  turnMode?: TurnMode;
  phase?: 'main' | 'epilogue';
  worldState?: Record<string, number | string | boolean>;
  allowedActions?: IArenaActionDef[];
  hiddenWorldKeys?: string[];
  agentStatuses?: Record<string, AgentStatus>;
  shockRules?: IShockRule[];
  consequenceLog?: IConsequenceEntry[];
  agentConfig: {
    agentA: IAgentConfig;
    agentB: IAgentConfig;
    extraAgents?: IAgentConfig[];
  };
  epistemicRules?: IEpistemicRules;
  shockConfig?: IShockConfig;
  promptMode?: 'minimal' | 'guided';
  topology?: EpistemicTopology;
  worldLoreMode?: 'shared' | 'asymmetric';
  worldLoreChunksCount?: number;
  parentSessionId?: string | null;
  forkedFromTurn?: number | null;
  metrics: {
    avgConvergenceScore: number;
    consecutiveHighScores: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface IRetrievedMemory {
  reflectionId: string;
  insight: string;
  similarityScore: number;
}

export interface IRawTurn {
  _id?: string;
  turnId?: string;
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
  timestamp: string;
}

export type AxiomStatus = 'active' | 'challenged' | 'deprecated';

export interface IAgentReflection {
  reflectionId: string;
  sessionId: string;
  agentId: string;
  turnIndex: number;
  insight: string;
  deltaStance: string;
  convergenceScore: number;
  noveltyScore?: number;
  rigorScore?: number;
  ruleCompliance?: boolean;
  refereeCritique?: string;
  axiomStatus?: AxiomStatus;
  challengedBy?: string;
  challengeReason?: string;
  isLoreMemory?: boolean;
  confidence?: number;
  semanticAlignment?: number;
  selfNovelty?: number;
  stanceDrift?: number;
  createdAt: string;
}

export interface IThinkingState {
  agentId: string;
  step: 'retrieving' | 'deliberating' | 'reflecting' | null;
  turnIndex?: number;
}

export interface IAxiomItem {
  turnNumber: number;
  insight: string;
  deltaStance: string;
  convergenceScore: number;
  createdAt: string;
}

export interface IRecalledMemoryItem extends IRetrievedMemory {
  recalledInTurn: number;
}

export interface IAgentKnowledgeDossier {
  agentId: 'agent_a' | 'agent_b';
  config: IAgentConfig;
  totalTurnsSpoken: number;
  totalAxiomsFormulated: number;
  currentStance: string;
  latestAxiom: string;
  latestConvergenceResonance: number;
  axioms: IAxiomItem[];
  recalledMemories: IRecalledMemoryItem[];
  interventionsWitnessed: number;
}
