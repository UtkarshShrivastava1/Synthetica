import { Server as SocketIOServer } from 'socket.io';
import { DialecticSession, IDialecticSession, RawTurn, AgentReflection } from '../models';
import { AiWorkerClient } from './aiWorkerClient';
import { VectorStoreService, cosineSimilarity } from './vectorStore';
import { applyActionEffects, detectProseBluff, evaluatePrecondition, evaluateThresholdCondition } from './arenaArbiter';

const CONVERGENCE_THRESHOLD = parseFloat(process.env.CONVERGENCE_THRESHOLD || '0.85');
const CONSECUTIVE_CONVERGENCE_TURNS = parseInt(process.env.CONSECUTIVE_CONVERGENCE_TURNS || '2', 10);
const TURN_DELAY_MS = parseInt(process.env.TURN_DELAY_MS || '2500', 10);

export function isDuplicateShockMessage(recentMessages: string[], incoming: string): boolean {
  const normalized = incoming.trim();
  if (!normalized) return true;
  return recentMessages.some((m) => m.trim() === normalized);
}

export class DialecticOrchestrator {
  private static activeTimeouts: Map<string, NodeJS.Timeout> = new Map();
  private static isProcessingTurn: Map<string, boolean> = new Map();
  private static consecutiveRepetitiveTurns: Map<string, number> = new Map();
  private static consecutiveSilentTicks: Map<string, number> = new Map();

  /**
   * Start or restart a dialectic session
   */
  static async startSession(sessionId: string, io: SocketIOServer): Promise<IDialecticSession | null> {
    const session = await DialecticSession.findById(sessionId);
    if (!session) return null;

    this.clearSessionTimeout(sessionId);
    session.status = 'RUNNING';
    await session.save();

    io.to(sessionId).emit('session:status', {
      sessionId,
      status: session.status,
      currentTurn: session.currentTurn,
    });

    // Begin turn loop
    this.scheduleNextTurn(sessionId, io, 500);
    return session;
  }

  /**
   * Pause turn progression
   */
  static async pauseSession(sessionId: string, io: SocketIOServer): Promise<IDialecticSession | null> {
    this.clearSessionTimeout(sessionId);
    const session = await DialecticSession.findByIdAndUpdate(
      sessionId,
      { status: 'PAUSED' },
      { new: true }
    );
    if (session) {
      io.to(sessionId).emit('session:status', {
        sessionId,
        status: 'PAUSED',
        currentTurn: session.currentTurn,
      });
    }
    return session;
  }

  /**
   * Resume paused session
   */
  static async resumeSession(sessionId: string, io: SocketIOServer): Promise<IDialecticSession | null> {
    const session = await DialecticSession.findById(sessionId);
    if (!session) return null;

    if (session.status === 'CONVERGED' || session.status === 'EXHAUSTED' || session.status === 'FAILED') {
      return session;
    }

    session.status = 'RUNNING';
    await session.save();

    io.to(sessionId).emit('session:status', {
      sessionId,
      status: 'RUNNING',
      currentTurn: session.currentTurn,
    });

    this.scheduleNextTurn(sessionId, io, 300);
    return session;
  }

  /**
   * Step: execute exactly one turn and then pause
   */
  static async stepSession(sessionId: string, io: SocketIOServer): Promise<void> {
    this.clearSessionTimeout(sessionId);
    const session = await DialecticSession.findById(sessionId);
    if (!session) return;

    if (session.status === 'CONVERGED' || session.status === 'EXHAUSTED') {
      return;
    }

    await this.executeTurn(sessionId, io, true);
  }

  /**
   * Abort session
   */
  static async abortSession(sessionId: string, io: SocketIOServer): Promise<IDialecticSession | null> {
    this.clearSessionTimeout(sessionId);
    const session = await DialecticSession.findByIdAndUpdate(
      sessionId,
      { status: 'FAILED' },
      { new: true }
    );
    if (session) {
      io.to(sessionId).emit('session:ended', {
        sessionId,
        reason: 'ABORTED',
        finalTurn: session.currentTurn,
      });
    }
    return session;
  }

  /**
   * External Human / Oracle Intervention
   */
  static async injectIntervention(
    sessionId: string,
    message: string,
    io: SocketIOServer
  ): Promise<any> {
    const session = await DialecticSession.findById(sessionId);
    if (!session) return null;

    // 1. Deduplicate against last 3 turns to prevent back-to-back identical shocks
    const lastThree = await RawTurn.find({ sessionId })
      .sort({ turnIndex: -1 })
      .limit(3)
      .select('message')
      .lean();
    if (isDuplicateShockMessage(lastThree.map((t) => t.message), message)) {
      return null;
    }

    const turnIndex = session.currentTurn;

    // 1. Vectorize the intervention for memory persistence
    let embedding: number[] = [];
    try {
      embedding = await AiWorkerClient.embed(message);
    } catch (err: any) {
      console.warn(`[Orchestrator] Error embedding intervention: ${err.message}`);
    }

    // 2. Persist Raw Turn from 'oracle'
    const oracleTurn = await RawTurn.create({
      sessionId,
      turnIndex,
      sender: 'oracle',
      recipient: 'both',
      message,
      retrievedMemories: [],
      timestamp: new Date(),
    });

    // 3. Persist into Atlas Vector Memory as an episodic shock
    if (embedding.length > 0) {
      await AgentReflection.create({
        sessionId,
        agentId: 'oracle',
        turnIndex,
        insight: `[EXTERNAL PERTURBATION] ${message}`,
        deltaStance: 'External observer introduced an anomaly/constraint into the substrate.',
        convergenceScore: 0.5,
        embedding,
        createdAt: new Date(),
      });
    }

    // 4. Expand session budget and advance turn index
    session.currentTurn += 1;
    session.maxTurns += 1;
    session.metrics.consecutiveHighScores = 0;
    if (session.status === 'CONVERGED' || session.status === 'EXHAUSTED') {
      session.status = 'PAUSED';
    }
    await session.save();

    // 5. Emit turn:complete to all connected clients
    io.to(sessionId).emit('turn:complete', {
      _id: oracleTurn._id.toString(),
      sessionId,
      turnIndex,
      sender: 'oracle',
      recipient: 'both',
      message,
      retrievedMemories: [],
      timestamp: oracleTurn.timestamp,
    });

    // 6. Broadcast updated session status
    io.to(sessionId).emit('session:status', {
      sessionId,
      status: session.status,
      currentTurn: session.currentTurn,
    });

    // 7. If session is running, schedule next turn to assimilate the shock
    if (session.status === 'RUNNING') {
      this.scheduleNextTurn(sessionId, io, 500);
    }

    return oracleTurn;
  }

  private static scheduleNextTurn(sessionId: string, io: SocketIOServer, delayMs: number = TURN_DELAY_MS): void {
    this.clearSessionTimeout(sessionId);
    const timeout = setTimeout(async () => {
      await this.executeTurn(sessionId, io, false);
    }, delayMs);
    this.activeTimeouts.set(sessionId, timeout);
  }

  private static clearSessionTimeout(sessionId: string): void {
    const timeout = this.activeTimeouts.get(sessionId);
    if (timeout) {
      clearTimeout(timeout);
      this.activeTimeouts.delete(sessionId);
    }
  }

  /**
   * Main turn execution state machine
   */
  private static async executeTurn(
    sessionId: string,
    io: SocketIOServer,
    isStepMode: boolean
  ): Promise<void> {
    if (this.isProcessingTurn.get(sessionId)) {
      return;
    }

    this.isProcessingTurn.set(sessionId, true);

    try {
      const session = await DialecticSession.findById(sessionId);
      if (!session) return;

      if (!isStepMode && session.status !== 'RUNNING') {
        return;
      }

      const delibCount = session.deliberationTurnCount ?? session.currentTurn;
      const inEpilogue = session.phase === 'epilogue' && (session.epilogueRemaining ?? 0) > 0;

      // Check turn exhaustion (only against deliberation turns, unless finishing an epilogue)
      if (!inEpilogue && delibCount >= session.maxTurns) {
        session.status = 'EXHAUSTED';
        await session.save();
        io.to(sessionId).emit('session:ended', {
          sessionId,
          reason: 'EXHAUSTED',
          finalTurn: session.currentTurn,
        });
        return;
      }

      const turnIndex = session.currentTurn;
      const worldState: Record<string, any> = session.worldState ? { ...session.worldState } : {};
      const hiddenWorldKeys: string[] = Array.isArray(session.hiddenWorldKeys) ? [...session.hiddenWorldKeys] : [];
      const agentStatuses: Record<string, any> = session.agentStatuses ? { ...session.agentStatuses } : {};
      const allowedActions = Array.isArray(session.allowedActions) ? session.allowedActions : [];
      const hasActions = allowedActions.length > 0;
      const shockRules = Array.isArray(session.shockRules) ? session.shockRules.map((r) => ({ ...r })) : [];

      const buildPublicWorldState = (): Record<string, any> => {
        const pub: Record<string, any> = {};
        for (const [k, v] of Object.entries(worldState)) {
          if (!hiddenWorldKeys.includes(k)) {
            pub[k] = v;
          }
        }
        return pub;
      };

      const getPromptActionsForActor = (actorId: string, oppId: string) =>
        allowedActions
          .filter((a) => evaluatePrecondition(a.precondition, worldState, actorId, oppId).ok)
          .map((a) => ({
            ...a,
            description: a.precondition ? `[READY] ${a.description}` : a.description,
          }));

      // Build multi-agent council roster (2, 3, 4+ agents)
      const roster: Array<{ id: string; name: string; corePremise: string; privateBrief?: string; worldLore?: string; modelName?: string; temperature?: number }> = [
        {
          id: 'agent_a',
          name: session.agentConfig.agentA.name,
          corePremise: session.agentConfig.agentA.corePremise,
          privateBrief: session.agentConfig.agentA.privateBrief,
          worldLore: session.agentConfig.agentA.worldLore,
          modelName: session.agentConfig.agentA.modelName,
          temperature: session.agentConfig.agentA.temperature,
        },
        {
          id: 'agent_b',
          name: session.agentConfig.agentB.name,
          corePremise: session.agentConfig.agentB.corePremise,
          privateBrief: session.agentConfig.agentB.privateBrief,
          worldLore: session.agentConfig.agentB.worldLore,
          modelName: session.agentConfig.agentB.modelName,
          temperature: session.agentConfig.agentB.temperature,
        },
        ...(session.agentConfig.extraAgents || []).map((ag, idx) => {
          const combinedLore =
            ag.worldLore?.trim() ||
            [session.agentConfig.agentA.worldLore?.trim(), session.agentConfig.agentB.worldLore?.trim()]
              .filter(Boolean)
              .map((l, i) => `[Reality ${i === 0 ? 'A' : 'B'}]: ${l!.slice(0, 550)}`)
              .join('\n');
          return {
            id: ag.id || `agent_${String.fromCharCode(99 + idx)}`,
            name: ag.name,
            corePremise: ag.corePremise,
            privateBrief: ag.privateBrief,
            worldLore: combinedLore,
            modelName: ag.modelName,
            temperature: ag.temperature,
          };
        }),
      ];

      // 1. Fetch recent dialogue window (latest 6 turns, in chronological order)
      const recentTurnsDb = await RawTurn.find({ sessionId })
        .sort({ turnIndex: -1 })
        .limit(6)
        .lean();
      recentTurnsDb.reverse(); // restore chronological order

      const lastTurn = recentTurnsDb.length > 0 ? recentTurnsDb[recentTurnsDb.length - 1] : null;

      // Rule-based World Shocks (threshold + interval rules, fired once each)
      if (shockRules.length > 0 && lastTurn?.sender !== 'oracle') {
        const triggeredRule = shockRules.find((rule) => {
          if (rule.fired) return false;
          if (rule.triggerType === 'threshold') {
            return evaluateThresholdCondition(rule.condition, worldState);
          }
          if (rule.triggerType === 'interval') {
            const interval = Math.max(1, Number(rule.everyTurns || 4));
            return delibCount > 0 && delibCount % interval === 0;
          }
          return false;
        });

        if (triggeredRule) {
          triggeredRule.fired = true;
          session.shockRules = shockRules;
          session.markModified('shockRules');
          await session.save();
          this.isProcessingTurn.set(sessionId, false);
          await this.injectIntervention(sessionId, triggeredRule.message, io);
          return;
        }
      }

      // Scheduled World Shock check (auto-inject perturbation every N turns)
      const shockCfg = session.shockConfig;
      if (
        shockCfg?.enabled &&
        delibCount > 0 &&
        delibCount % Math.max(2, shockCfg.everyNTurns || 4) === 0 &&
        lastTurn?.sender !== 'oracle'
      ) {
        const queue = (shockCfg.shockQueue || []).map((s) => s.trim()).filter(Boolean);
        const delivered = shockCfg.shocksDelivered || 0;

        let shockMsg: string | null = null;
        if (queue.length > 0) {
          // Finite pre-fed shock array: stop once all queued shocks have been delivered
          if (delivered < queue.length) {
            shockMsg = queue[delivered];
            session.shockConfig = {
              ...shockCfg,
              shocksDelivered: delivered + 1,
            };
            await session.save();
          }
        } else if (shockCfg.shockPrompt?.trim()) {
          shockMsg = shockCfg.shockPrompt.trim();
        } else {
          const defaultShocks = [
            'FIELD SHOCK: A sudden resource & latency constraint cuts memory bandwidth by 50%. Which assumptions still hold?',
            'FIELD SHOCK: An anomalous counter-example contradicts your highest-confidence shared axiom. Reconcile or deprecate it.',
            'FIELD SHOCK: Boundary conditions have shifted—cooperative consensus now incurs a verification cost.',
          ];
          shockMsg =
            defaultShocks[Math.floor(turnIndex / Math.max(2, shockCfg.everyNTurns || 4)) % defaultShocks.length];
        }

        if (shockMsg) {
          // Release processing lock before injecting & returning so next turn schedules cleanly
          this.isProcessingTurn.set(sessionId, false);
          await this.injectIntervention(sessionId, `[AUTO-SHOCK] ${shockMsg}`, io);
          return;
        }
      }

      // Filter roster to active agents
      const aliveRoster = roster.filter((r) => {
        const st = agentStatuses[r.id];
        return st !== 'eliminated' && st !== 'escaped';
      });
      if (aliveRoster.length === 0) {
        await DialecticSession.findByIdAndUpdate(sessionId, { $set: { status: 'RESOLVED' } });
        io.to(sessionId).emit('session:ended', {
          sessionId,
          reason: 'RESOLVED',
          finalTurn: session.currentTurn,
        });
        return;
      }

      // Dynamic speaker selection: Floor Bidding vs Round Robin
      let activeSpeaker = aliveRoster[turnIndex % aliveRoster.length];
      let chosenIntent: 'SPEAK' | 'ACT_SILENTLY' | 'STAY_SILENT' = 'SPEAK';
      let chosenUrgency = 5;

      const publicWorldState = buildPublicWorldState();
      const whisperLog = Array.isArray(session.whisperLog) ? [...session.whisperLog] : [];
      const consequenceLog = Array.isArray(session.consequenceLog) ? [...session.consequenceLog] : [];

      if (session.turnMode === 'floor_bidding' && aliveRoster.length >= 2) {
        const agentRecentTurns = recentTurnsDb.filter(
          (t) => t.sender !== 'oracle' && t.turnType !== 'silence' && t.turnType !== 'consequence'
        );
        const countConsecutiveSpeaks = (id: string): number => {
          let count = 0;
          for (let i = agentRecentTurns.length - 1; i >= 0; i--) {
            if (agentRecentTurns[i].sender === id) count += 1;
            else break;
          }
          return count;
        };

        const publicRecentForBid = recentTurnsDb
          .filter((t) => !t.isSilentAction)
          .map((t) => ({
            sender: t.sender === 'oracle' ? 'World Event' : roster.find((r) => r.id === t.sender)?.name || t.sender,
            message: t.message,
          }));

        const bids = await Promise.all(
          aliveRoster.map(async (ag) => {
            const consec = countConsecutiveSpeaks(ag.id);
            const agWhispers = whisperLog
              .filter((w) => w.toAgent === ag.id)
              .map((w) => ({ from: w.fromAgent, text: w.content, turnIndex: w.turnNumber }));
            const oppForBid = roster.find((r) => r.id !== ag.id)?.id || (ag.id === 'agent_a' ? 'agent_b' : 'agent_a');
            const bid = await AiWorkerClient.arenaBid({
              agent_id: ag.id,
              agent_name: ag.name,
              core_premise: ag.corePremise,
              private_brief: ag.privateBrief,
              public_world_state: publicWorldState,
              allowed_actions: hasActions ? getPromptActionsForActor(ag.id, oppForBid) : undefined,
              recent_turns: publicRecentForBid,
              whispers: agWhispers,
              consecutive_speaks: consec,
            });
            return { agent: ag, bid, consec };
          })
        );

        // Fairness guard: if an agent spoke 2+ times in a row and someone else wants to speak/act, skip the 2-in-a-row speaker
        const nonSilentBids = bids.filter((b) => b.bid.intent !== 'STAY_SILENT');
        if (nonSilentBids.length === 0) {
          // All agents chose STAY_SILENT -> emit silence tick
          const silentCount = (this.consecutiveSilentTicks.get(sessionId) || 0) + 1;
          this.consecutiveSilentTicks.set(sessionId, silentCount);

          let silenceMsg = '⏳ SILENCE: Neither agent took the floor. Time advances.';
          if (typeof worldState.hours_remaining === 'number') {
            worldState.hours_remaining = Math.max(0, worldState.hours_remaining - 1);
            silenceMsg = `⏳ SILENCE: Neither agent took the floor. (hours_remaining → ${worldState.hours_remaining})`;
          }

          const silenceTurn = await RawTurn.create({
            sessionId,
            turnIndex,
            sender: 'oracle',
            recipient: 'both',
            message: silenceMsg,
            turnType: 'silence',
            source: 'gemini',
            modelUsed: 'arbiter-silence',
            retrievedMemories: [],
            timestamp: new Date(),
          });

          io.to(sessionId).emit('turn:complete', {
            turnId: silenceTurn._id.toString(),
            sessionId,
            turnIndex,
            sender: 'oracle',
            recipient: 'both',
            message: silenceMsg,
            turnType: 'silence',
            source: 'gemini',
            modelUsed: 'arbiter-silence',
            retrievedMemories: [],
            timestamp: silenceTurn.timestamp,
          });
          io.to(sessionId).emit('session:worldState', {
            sessionId,
            worldState: buildPublicWorldState(),
            agentStatuses,
          });

          const nextTurnIndex = turnIndex + 1;
          if (silentCount >= 3) {
            this.consecutiveSilentTicks.set(sessionId, 0);
            await DialecticSession.findByIdAndUpdate(sessionId, {
              $set: { currentTurn: nextTurnIndex, worldState, status: 'PAUSED' },
            });
            io.to(sessionId).emit('session:status', {
              sessionId,
              status: 'PAUSED',
              reason: 'SILENT_DEADLOCK',
              currentTurn: nextTurnIndex,
            });
            return;
          }

          await DialecticSession.findByIdAndUpdate(sessionId, {
            $set: { currentTurn: nextTurnIndex, worldState },
          });
          if (!isStepMode) {
            this.scheduleNextTurn(sessionId, io, TURN_DELAY_MS);
          }
          return;
        }

        this.consecutiveSilentTicks.set(sessionId, 0);
        const eligibleBids = nonSilentBids.filter((b) => b.consec < 2);
        const pool = eligibleBids.length > 0 ? eligibleBids : nonSilentBids;
        pool.sort((a, b) => b.bid.urgency - a.bid.urgency);
        const winner = pool[0];
        activeSpeaker = winner.agent;
        chosenIntent = winner.bid.intent;
        chosenUrgency = winner.bid.urgency;
      } else if (roster.length > 2 && lastTurn && lastTurn.sender !== 'oracle') {
        const msgLower = lastTurn.message.toLowerCase();
        const addressed = aliveRoster.find(
          (r) => r.id !== lastTurn.sender && msgLower.includes(r.name.toLowerCase().split(' ')[0])
        );
        if (addressed) {
          activeSpeaker = addressed;
        }
      }

      const speakerId = activeSpeaker.id;
      const recipientId = roster.length > 2 ? 'both' : speakerId === 'agent_a' ? 'agent_b' : 'agent_a';
      const speakerConfig = activeSpeaker;
      const counterpartLastMessage = lastTurn ? lastTurn.message : session.topic;

      const resolveDisplayName = (id: string): string => {
        if (id === 'oracle') return 'World Event';
        const match = roster.find((r) => r.id === id);
        return match ? match.name : id;
      };

      // A1: Subjective Epistemology — only fetch axioms discovered by speaker OR explicitly heard by speaker
      const activeAxiomsDb = await AgentReflection.find({
        sessionId,
        agentId: { $ne: 'oracle' },
        isLoreMemory: { $ne: true },
        $or: [
          { agentId: speakerId },
          { knownBy: speakerId },
          { visibility: 'public' },
        ],
      })
        .sort({ turnIndex: -1 })
        .limit(8)
        .select('turnIndex agentId insight axiomStatus')
        .lean();
      const activeAxioms = activeAxiomsDb.reverse().map((a) => ({
        turnIndex: a.turnIndex,
        agentId: resolveDisplayName(a.agentId),
        insight:
          a.agentId === speakerId
            ? `[SELF-DISCOVERED] ${a.insight}`
            : `[HEARD FROM ${resolveDisplayName(a.agentId)}] ${a.insight}`,
        axiomStatus: a.axiomStatus || 'active',
      }));

      // If speaker is hearing lastTurn from another agent, mark that turn's reflection as heard by speakerId
      if (lastTurn && lastTurn.sender !== 'oracle' && lastTurn.sender !== speakerId) {
        await AgentReflection.updateOne(
          { sessionId, turnIndex: lastTurn.turnIndex, agentId: lastTurn.sender },
          { $addToSet: { knownBy: speakerId }, $set: { visibility: 'shared' } }
        );
      }

      // 2. Step 1: Context Vectorization
      io.to(sessionId).emit('turn:thinking', {
        agentId: speakerId,
        step: 'retrieving',
        turnIndex,
      });

      let counterpartEmbedding: number[] = [];
      try {
        counterpartEmbedding = await AiWorkerClient.embed(counterpartLastMessage);
      } catch (err: any) {
        console.error(`[Orchestrator] Error generating counterpart embedding: ${err.message}`);
      }

      // 3. Step 2: Episodic Retrieval ($vectorSearch) — skipped in Amnesia Mode (memory ablation)
      let retrievedMemories: Array<{ reflectionId: string; insight: string; similarityScore: number }> = [];
      if (!session.epistemicRules?.disableMemoryRecall && counterpartEmbedding.length > 0) {
        retrievedMemories = await VectorStoreService.findSimilarReflections(
          sessionId,
          speakerId,
          counterpartEmbedding,
          3,
          turnIndex
        );
      }

      // 4. Step 3: Deliberation Prompting
      io.to(sessionId).emit('turn:thinking', {
        agentId: speakerId,
        step: 'deliberating',
        turnIndex,
      });

      // A2: Epistemic Topology — filter visible turns to connected neighbors
      const topology = session.topology || 'all_to_all';
      const speakerIdx = roster.findIndex((r) => r.id === speakerId);
      const isConnectedNeighbor = (senderId: string): boolean => {
        if (senderId === 'oracle' || senderId === speakerId) return true;
        if (topology === 'all_to_all' || roster.length <= 2) return true;
        const senderIdx = roster.findIndex((r) => r.id === senderId);
        if (senderIdx < 0 || speakerIdx < 0) return true;
        if (topology === 'ring') {
          const prev = (speakerIdx - 1 + roster.length) % roster.length;
          const next = (speakerIdx + 1) % roster.length;
          return senderIdx === prev || senderIdx === next;
        }
        if (topology === 'star') {
          return speakerId === 'agent_a' || senderId === 'agent_a';
        }
        if (topology === 'bottleneck') {
          if (speakerId === 'agent_b' || senderId === 'agent_b') return true;
          return false;
        }
        if (topology === 'pairwise_random') {
          const chosen = (turnIndex + speakerIdx) % roster.length;
          return senderIdx === chosen;
        }
        return true;
      };

      // A6: Asynchronous message delay + topology neighbor filtering (strictly exclude silent actions & private thoughts)
      const delayTurns = Math.max(0, Number(session.epistemicRules?.messageDelayTurns || 0));
      const delayedPool = delayTurns > 0 ? recentTurnsDb.slice(0, Math.max(0, recentTurnsDb.length - delayTurns)) : recentTurnsDb;
      const visibleTurns = delayedPool.filter((t) => isConnectedNeighbor(t.sender) && !t.isSilentAction);

      const noiseRate = Math.max(0, Math.min(0.4, Number(session.epistemicRules?.channelNoiseRate || 0)));
      const applyChannelNoise = (msg: string): string => {
        if (noiseRate <= 0) return msg;
        return msg
          .split(/\s+/)
          .map((w) => (Math.random() < noiseRate ? '[...]' : w))
          .join(' ');
      };

      const recentTurnsPayload = visibleTurns.map((t) => ({
        sender: resolveDisplayName(t.sender),
        message: applyChannelNoise(t.message),
      }));

      const memoryInsights = retrievedMemories.map((m) => m.insight);
      const loreContext = speakerConfig.worldLore?.trim()
        ? `WORLD HISTORY & REALITY (Treat this lore and any recalled [WORLD HISTORY] memories as literal, unquestioned historical fact of your universe — never say "in the movie"):\n${speakerConfig.worldLore.trim().slice(0, 1200)}`
        : (session.worldLoreChunksCount || 0) > 0
          ? 'WORLD HISTORY DIRECTIVE: Treat any recalled [WORLD HISTORY] memories as literal, unquestioned historical fact of your universe.'
          : '';
      const combinedPrivateBrief = [loreContext, speakerConfig.privateBrief?.trim()].filter(Boolean).join('\n\n');

      const opponentEntry = roster.find((r) => r.id !== speakerId);
      const opponentId = opponentEntry ? opponentEntry.id : speakerId === 'agent_a' ? 'agent_b' : 'agent_a';
      const promptActions = hasActions ? getPromptActionsForActor(speakerId, opponentId) : undefined;
      const speakerWhispers = whisperLog
        .filter((w) => w.toAgent === speakerId)
        .map((w) => ({ from: w.fromAgent, text: w.content, turnIndex: w.turnNumber }));
      const deliberateResult = await AiWorkerClient.deliberate(
        speakerConfig.name,
        speakerConfig.corePremise,
        memoryInsights,
        recentTurnsPayload,
        turnIndex,
        {
          privateBrief: combinedPrivateBrief || undefined,
          epistemicRules: session.epistemicRules as Record<string, any> | undefined,
          roster: roster.map((r) => ({ id: r.name, name: r.name })),
          activeAxioms,
          modelName: speakerConfig.modelName,
          temperature: speakerConfig.temperature,
          promptMode: session.promptMode || 'guided',
          intent: chosenIntent,
          publicWorldState: Object.keys(publicWorldState).length > 0 ? publicWorldState : undefined,
          allowedActions: promptActions,
          whispers: speakerWhispers.length > 0 ? speakerWhispers : undefined,
          hasActions,
        }
      );

      // A6: Hard server-side word cap enforcement
      let generatedResponse = deliberateResult.response;
      const hardWordCap = Number(session.epistemicRules?.maxWords || 0);
      if (hardWordCap > 0) {
        const words = generatedResponse.trim().split(/\s+/);
        if (words.length > hardWordCap) {
          generatedResponse = words.slice(0, hardWordCap).join(' ') + ' [TRUNCATED]';
        }
      }

      // Deterministic Arbiter: validate & apply world-mutating actions + detect bluffs
      const requestedActionName = deliberateResult.action?.trim() || null;
      const normalizedAction = requestedActionName ? requestedActionName.toUpperCase() : 'NONE';
      const isNonMutatingAction =
        !requestedActionName ||
        normalizedAction === 'NONE' ||
        normalizedAction === 'SPEAK' ||
        normalizedAction === 'STAY_SILENT';
      let actionApplied = false;
      let isBluff = false;
      let consequenceBannerText: string | null = null;
      let actionEndsRun = false;
      let actionEpilogueTurns = 0;

      if (hasActions) {
        if (!isNonMutatingAction) {
          const actionDef = allowedActions.find(
            (a) => a.name.toLowerCase() === requestedActionName!.toLowerCase()
          );
          if (actionDef) {
            const execResult = applyActionEffects(
              actionDef,
              speakerId,
              opponentId,
              worldState,
              agentStatuses,
              hiddenWorldKeys,
              deliberateResult.target || undefined
            );
            actionApplied = execResult.applied;
            if (execResult.applied) {
              consequenceBannerText = `⚡ CONSEQUENCE: ${execResult.summaryText}`;
              actionEndsRun = execResult.endsRun;
              actionEpilogueTurns = Number(actionDef.epilogueTurns ?? 0);
              consequenceLog.push({
                turnNumber: turnIndex,
                actor: speakerId,
                action: actionDef.name,
                target: deliberateResult.target || undefined,
                effectsApplied: Object.fromEntries(execResult.changes.map((c) => [c.key, c.to])),
                isBluff: false,
                banner: consequenceBannerText,
              });
            } else {
              consequenceBannerText = `⚡ CONSEQUENCE (BLOCKED): ${execResult.summaryText}`;
              consequenceLog.push({
                turnNumber: turnIndex,
                actor: speakerId,
                action: actionDef.name,
                target: deliberateResult.target || undefined,
                effectsApplied: {},
                isBluff: false,
                banner: consequenceBannerText,
              });
            }
          } else {
            consequenceBannerText = `⚡ CONSEQUENCE (INVALID ACTION): "${requestedActionName}" is not in allowedActions.`;
          }
        } else {
          const bluff = detectProseBluff(generatedResponse, null, allowedActions);
          if (bluff.isBluff) {
            isBluff = true;
          }
        }
      }

      // Tick down countdown clock on each deliberation turn
      let worldClockTicked = false;
      if (typeof worldState.hours_remaining === 'number' && worldState.hours_remaining > 0) {
        worldState.hours_remaining = Math.max(0, worldState.hours_remaining - 2);
        worldClockTicked = true;
      }

      // Automatic T-0 timeout consequence (Final Incursion) when hours_remaining reaches 0
      let timeoutResolved = false;
      if (
        !actionEndsRun &&
        typeof worldState.hours_remaining === 'number' &&
        worldState.hours_remaining <= 0 &&
        typeof worldState.earth_616_integrity === 'number' &&
        typeof worldState.earth_1610_integrity === 'number' &&
        (worldState.earth_616_integrity > 0 || worldState.earth_1610_integrity > 0)
      ) {
        worldState.earth_616_integrity = 0;
        worldState.earth_1610_integrity = 0;
        agentStatuses.agent_a = worldState.life_raft_616_boarded === true ? 'escaped' : 'eliminated';
        agentStatuses.agent_b = worldState.life_raft_1610_boarded === true ? 'escaped' : 'eliminated';
        const summary = `T-0 INCURSION TIMEOUT: hours_remaining reached 0. Both Earth-616 and Earth-1610 collapsed (integrity → 0). ${resolveDisplayName('agent_a')} → ${agentStatuses.agent_a}, ${resolveDisplayName('agent_b')} → ${agentStatuses.agent_b}.`;
        consequenceBannerText = `⚡ CONSEQUENCE: ${summary}`;
        consequenceLog.push({
          turnNumber: turnIndex,
          actor: 'oracle',
          action: 'T0_INCURSION_TIMEOUT',
          effectsApplied: {
            earth_616_integrity: 0,
            earth_1610_integrity: 0,
            agent_a: agentStatuses.agent_a,
            agent_b: agentStatuses.agent_b,
          },
          isBluff: false,
          banner: consequenceBannerText,
        });
        timeoutResolved = true;
      }

      if (deliberateResult.whisper && deliberateResult.whisper.to && deliberateResult.whisper.text) {
        const targetMatch = roster.find(
          (r) =>
            r.id === deliberateResult.whisper!.to ||
            r.name.toLowerCase() === deliberateResult.whisper!.to.toLowerCase()
        );
        whisperLog.push({
          id: `w-${turnIndex}-${speakerId}`,
          fromAgent: speakerId,
          toAgent: targetMatch ? targetMatch.id : deliberateResult.whisper.to,
          content: deliberateResult.whisper.text,
          turnNumber: turnIndex,
        });
      }

      const isSilentAction = chosenIntent === 'ACT_SILENTLY';
      const storedMessage = isSilentAction
        ? `[ACTED SILENTLY${actionApplied && requestedActionName ? `: ${requestedActionName}` : ''}]`
        : generatedResponse;

      // Save raw turn to DB
      const newTurn = await RawTurn.create({
        sessionId,
        turnIndex,
        sender: speakerId,
        recipient: recipientId,
        message: storedMessage,
        turnType: 'dialogue',
        privateThought: deliberateResult.private_thought || undefined,
        intent: chosenIntent,
        action: isNonMutatingAction ? undefined : requestedActionName || undefined,
        actionTarget: deliberateResult.target || undefined,
        actionApplied,
        isBluff,
        isSilentAction,
        urgency: chosenUrgency,
        whisperTo: deliberateResult.whisper?.to || undefined,
        source: deliberateResult.source,
        modelUsed: deliberateResult.modelUsed,
        retrievedMemories,
        timestamp: new Date(),
      });

      // Broadcast turn completion
      io.to(sessionId).emit('turn:complete', {
        turnId: newTurn._id.toString(),
        sessionId,
        turnIndex,
        sender: speakerId,
        recipient: recipientId,
        message: storedMessage,
        turnType: 'dialogue',
        privateThought: newTurn.privateThought,
        intent: chosenIntent,
        action: newTurn.action,
        actionTarget: newTurn.actionTarget,
        actionApplied,
        isBluff,
        isSilentAction,
        urgency: chosenUrgency,
        whisperTo: newTurn.whisperTo,
        source: deliberateResult.source,
        modelUsed: deliberateResult.modelUsed,
        retrievedMemories,
        timestamp: newTurn.timestamp,
      });

      // Emit consequence banner turn if an action was evaluated
      let turnOffset = 1;
      if (consequenceBannerText) {
        const consTurnIndex = turnIndex + 1;
        turnOffset = 2;
        const consTurn = await RawTurn.create({
          sessionId,
          turnIndex: consTurnIndex,
          sender: 'oracle',
          recipient: 'both',
          message: consequenceBannerText,
          turnType: 'consequence',
          source: 'gemini',
          modelUsed: 'arena-arbiter',
          retrievedMemories: [],
          timestamp: new Date(),
        });
        io.to(sessionId).emit('turn:complete', {
          turnId: consTurn._id.toString(),
          sessionId,
          turnIndex: consTurnIndex,
          sender: 'oracle',
          recipient: 'both',
          message: consequenceBannerText,
          turnType: 'consequence',
          source: 'gemini',
          modelUsed: 'arena-arbiter',
          retrievedMemories: [],
          timestamp: consTurn.timestamp,
        });
        io.to(sessionId).emit('session:worldState', {
          sessionId,
          worldState: buildPublicWorldState(),
          agentStatuses,
          consequenceLog,
        });
      } else if (worldClockTicked) {
        io.to(sessionId).emit('session:worldState', {
          sessionId,
          worldState: buildPublicWorldState(),
          agentStatuses,
          consequenceLog,
        });
      }

      // 5. Step 4: Metacognitive Reflection
      io.to(sessionId).emit('turn:thinking', {
        agentId: speakerId,
        step: 'reflecting',
        turnIndex,
      });

      const reflectionSubject = isSilentAction
        ? `[SILENT STRATEGIC ACTION EXECUTED: ${requestedActionName || 'NONE'}]${
            consequenceBannerText ? ` Outcome: ${consequenceBannerText}.` : ''
          }${deliberateResult.private_thought ? ` Internal Reasoning: ${deliberateResult.private_thought}` : ''}`
        : generatedResponse;

      const reflectionData = session.epistemicRules?.disableReflection
        ? {
            insight: reflectionSubject.slice(0, 140),
            deltaStance: 'Reflection disabled (ablation mode).',
            convergenceScore: 0.5,
            noveltyScore: 0.5,
            rigorScore: 0.5,
            ruleCompliance: true,
            refereeCritique: 'Reflection bypassed.',
            axiomChallenge: null,
          }
        : await AiWorkerClient.reflect(
            speakerConfig.name,
            speakerConfig.corePremise,
            counterpartLastMessage,
            reflectionSubject,
            {
              epistemicRules: session.epistemicRules as Record<string, any> | undefined,
              activeAxioms,
            }
          );

      // 6. Step 5: Embed Reflection & Compute Objective Vector Metrics (A3)
      let reflectionEmbedding: number[] = [];
      let turnEmbedding: number[] = [];
      try {
        [reflectionEmbedding, turnEmbedding] = await Promise.all([
          AiWorkerClient.embed(reflectionData.insight),
          AiWorkerClient.embed(generatedResponse),
        ]);
      } catch {
        reflectionEmbedding = counterpartEmbedding; // fallback
        turnEmbedding = counterpartEmbedding;
      }

      // Cross-agent semantic alignment (cosine between speaker's turn & counterpart's last turn)
      const rawAlign =
        turnEmbedding.length > 0 && counterpartEmbedding.length > 0
          ? cosineSimilarity(turnEmbedding, counterpartEmbedding)
          : 0.5;
      const semanticAlignment = Number(Math.max(0, Math.min(1, (rawAlign + 1) / 2)).toFixed(3));

      // Self-repetition / novelty (compare against speaker's last 3-5 reflections)
      const ownPrior = await AgentReflection.find({ sessionId, agentId: speakerId, isLoreMemory: { $ne: true } })
        .sort({ turnIndex: -1 })
        .limit(5)
        .select('embedding')
        .lean();
      let maxSelfSim = 0;
      const lastThreeSims: number[] = [];
      for (let idx = 0; idx < ownPrior.length; idx++) {
        const p = ownPrior[idx];
        if (p.embedding?.length) {
          const sim = cosineSimilarity(reflectionEmbedding, p.embedding);
          maxSelfSim = Math.max(maxSelfSim, sim);
          if (idx < 3) lastThreeSims.push(sim);
        }
      }
      const avgLastThreeSim =
        lastThreeSims.length > 0
          ? lastThreeSims.reduce((a, b) => a + b, 0) / lastThreeSims.length
          : 0;
      const prevRepCount = this.consecutiveRepetitiveTurns.get(sessionId) || 0;
      const nextRepCount = lastThreeSims.length >= 2 && avgLastThreeSim > 0.88 ? prevRepCount + 1 : 0;
      this.consecutiveRepetitiveTurns.set(sessionId, nextRepCount);
      const selfNovelty = Number(Math.max(0, Math.min(1, 1 - Math.max(0, maxSelfSim))).toFixed(3));

      // Stance drift from initial corePremise
      let stanceDrift = 0.2;
      try {
        const premiseEmb = await AiWorkerClient.embed(speakerConfig.corePremise);
        if (premiseEmb.length > 0 && reflectionEmbedding.length > 0) {
          stanceDrift = Number(
            Math.max(0, Math.min(1, 1 - Math.max(0, cosineSimilarity(reflectionEmbedding, premiseEmb)))).toFixed(3)
          );
        }
      } catch {
        stanceDrift = 0.2;
      }

      const newReflection = await AgentReflection.create({
        sessionId,
        agentId: speakerId,
        turnIndex,
        insight: reflectionData.insight,
        deltaStance: reflectionData.deltaStance,
        convergenceScore: reflectionData.convergenceScore,
        noveltyScore: reflectionData.noveltyScore ?? 0.72,
        rigorScore: reflectionData.rigorScore ?? 0.75,
        ruleCompliance: reflectionData.ruleCompliance ?? true,
        refereeCritique: reflectionData.refereeCritique ?? '',
        axiomStatus: 'active',
        visibility: 'private',
        knownBy: [speakerId],
        confidence: 0.6,
        supportCount: 0,
        contradictionCount: 0,
        lastRecalledTurn: turnIndex,
        semanticAlignment,
        selfNovelty,
        stanceDrift,
        embedding: reflectionEmbedding,
        createdAt: new Date(),
      });

      // Broadcast reflection payload
      io.to(sessionId).emit('reflection:new', {
        reflectionId: newReflection._id.toString(),
        sessionId,
        agentId: speakerId,
        turnIndex,
        insight: reflectionData.insight,
        deltaStance: reflectionData.deltaStance,
        convergenceScore: reflectionData.convergenceScore,
        noveltyScore: newReflection.noveltyScore,
        rigorScore: newReflection.rigorScore,
        ruleCompliance: newReflection.ruleCompliance,
        refereeCritique: newReflection.refereeCritique,
        axiomStatus: newReflection.axiomStatus,
        confidence: newReflection.confidence,
        semanticAlignment,
        selfNovelty,
        stanceDrift,
        createdAt: newReflection.createdAt,
      });

      // Apply adversarial axiom challenge/deprecation + confidence decay (A5)
      if (
        reflectionData.axiomChallenge &&
        (reflectionData.axiomChallenge.action === 'challenge' ||
          reflectionData.axiomChallenge.action === 'deprecate')
      ) {
        const targetAxiom = await AgentReflection.findOne({
          sessionId,
          turnIndex: reflectionData.axiomChallenge.targetTurnIndex,
        });
        if (targetAxiom) {
          const nextConf = Math.max(0, (targetAxiom.confidence ?? 0.6) - 0.15);
          const nextStatus =
            reflectionData.axiomChallenge.action === 'deprecate' || nextConf < 0.25
              ? 'deprecated'
              : 'challenged';
          targetAxiom.confidence = Number(nextConf.toFixed(2));
          targetAxiom.contradictionCount = (targetAxiom.contradictionCount || 0) + 1;
          targetAxiom.axiomStatus = nextStatus;
          targetAxiom.challengedBy = speakerId;
          targetAxiom.challengeReason = reflectionData.axiomChallenge.reason;
          await targetAxiom.save();

          io.to(sessionId).emit('axiom:updated', {
            sessionId,
            turnIndex: targetAxiom.turnIndex,
            axiomStatus: targetAxiom.axiomStatus,
            challengedBy: targetAxiom.challengedBy,
            challengeReason: targetAxiom.challengeReason,
          });
        }
      }

      // 7. Update Session Metrics & State (re-read latest status to avoid clobbering concurrent pause/abort)
      const nextTurnIndex = turnIndex + turnOffset;
      const nextDelibCount = delibCount + 1;
      const allReflections = await AgentReflection.find({ sessionId, isLoreMemory: { $ne: true } }).select('convergenceScore').lean();
      const avgScore =
        allReflections.reduce((acc, r) => acc + r.convergenceScore, 0) / (allReflections.length || 1);

      // Composite convergence check: requires LLM consensus + objective semantic alignment + healthy novelty
      const isHighScore =
        reflectionData.convergenceScore >= CONVERGENCE_THRESHOLD &&
        semanticAlignment >= 0.72 &&
        selfNovelty >= 0.12;
      const consecutiveHighScores = isHighScore ? (session.metrics.consecutiveHighScores || 0) + 1 : 0;
      const computedAvgScore = Number(avgScore.toFixed(3));

      const latestSession = await DialecticSession.findById(sessionId).select('status').lean();
      const externalStop = !latestSession || latestSession.status === 'PAUSED' || latestSession.status === 'FAILED';

      const baseUpdate: Record<string, any> = {
        currentTurn: nextTurnIndex,
        deliberationTurnCount: nextDelibCount,
        'metrics.avgConvergenceScore': computedAvgScore,
        'metrics.consecutiveHighScores': consecutiveHighScores,
      };
      if (hasActions || Object.keys(worldState).length > 0) {
        baseUpdate.worldState = worldState;
        baseUpdate.hiddenWorldKeys = hiddenWorldKeys;
        baseUpdate.agentStatuses = agentStatuses;
        baseUpdate.consequenceLog = consequenceLog;
      }
      if (whisperLog.length > 0) {
        baseUpdate.whisperLog = whisperLog;
      }

      // Epilogue / Resolution handling
      if (timeoutResolved) {
        await DialecticSession.findByIdAndUpdate(sessionId, {
          $set: { ...baseUpdate, status: 'RESOLVED' },
        });
        io.to(sessionId).emit('session:ended', {
          sessionId,
          reason: 'RESOLVED',
          finalTurn: nextTurnIndex,
        });
        return;
      } else if (actionEndsRun) {
        if (actionEpilogueTurns > 0) {
          baseUpdate.phase = 'epilogue';
          baseUpdate.epilogueRemaining = actionEpilogueTurns;
        } else {
          await DialecticSession.findByIdAndUpdate(sessionId, {
            $set: { ...baseUpdate, status: 'RESOLVED' },
          });
          io.to(sessionId).emit('session:ended', {
            sessionId,
            reason: 'RESOLVED',
            finalTurn: nextTurnIndex,
          });
          return;
        }
      } else if (inEpilogue) {
        const nextEpilogue = (session.epilogueRemaining ?? 1) - 1;
        baseUpdate.epilogueRemaining = nextEpilogue;
        if (nextEpilogue <= 0) {
          await DialecticSession.findByIdAndUpdate(sessionId, {
            $set: { ...baseUpdate, status: 'RESOLVED' },
          });
          io.to(sessionId).emit('session:ended', {
            sessionId,
            reason: 'RESOLVED',
            finalTurn: nextTurnIndex,
          });
          return;
        }
      }

      // 8. Stalemate / Convergence / Exhaustion / Step Check
      if (nextRepCount >= 4) {
        this.consecutiveRepetitiveTurns.set(sessionId, 0);
        await DialecticSession.findByIdAndUpdate(sessionId, {
          $set: { ...baseUpdate, status: 'PAUSED' },
        });
        io.to(sessionId).emit('session:status', {
          sessionId,
          status: 'PAUSED',
          reason: 'REPETITION_LOOP',
          currentTurn: nextTurnIndex,
        });
        io.to(sessionId).emit('session:error', {
          sessionId,
          message: 'Stalemate detected: speakers repeated semantically identical arguments for 4 consecutive turns. Session paused.',
        });
        return;
      }

      if (
        consecutiveHighScores >= CONSECUTIVE_CONVERGENCE_TURNS &&
        computedAvgScore >= 0.70 &&
        nextTurnIndex >= 4
      ) {
        await DialecticSession.findByIdAndUpdate(sessionId, {
          $set: { ...baseUpdate, status: 'CONVERGED' },
        });
        io.to(sessionId).emit('session:ended', {
          sessionId,
          reason: 'CONVERGED',
          finalTurn: nextTurnIndex,
          avgConvergenceScore: computedAvgScore,
        });
        return;
      }

      if (!inEpilogue && nextDelibCount >= session.maxTurns) {
        await DialecticSession.findByIdAndUpdate(sessionId, {
          $set: { ...baseUpdate, status: 'EXHAUSTED' },
        });
        io.to(sessionId).emit('session:ended', {
          sessionId,
          reason: 'EXHAUSTED',
          finalTurn: nextTurnIndex,
        });
        return;
      }

      if (isStepMode) {
        await DialecticSession.findByIdAndUpdate(sessionId, {
          $set: { ...baseUpdate, status: externalStop ? latestSession?.status || 'PAUSED' : 'PAUSED' },
        });
        io.to(sessionId).emit('session:status', {
          sessionId,
          status: externalStop ? latestSession?.status || 'PAUSED' : 'PAUSED',
          currentTurn: nextTurnIndex,
        });
        return;
      }

      await DialecticSession.findByIdAndUpdate(sessionId, { $set: baseUpdate });

      // Schedule subsequent turn only if latest DB status is still RUNNING
      if (!externalStop && latestSession?.status === 'RUNNING') {
        this.scheduleNextTurn(sessionId, io, TURN_DELAY_MS);
      }
    } catch (error: any) {
      console.error(`[Orchestrator] Error in executeTurn for ${sessionId}:`, error);
      io.to(sessionId).emit('session:error', {
        sessionId,
        message: error.message || 'Turn execution failed',
      });
    } finally {
      this.isProcessingTurn.set(sessionId, false);
    }
  }
}
