import { Server as SocketIOServer } from 'socket.io';
import { DialecticSession, IDialecticSession, RawTurn, AgentReflection } from '../models';
import { AiWorkerClient } from './aiWorkerClient';
import { VectorStoreService, cosineSimilarity } from './vectorStore';

const CONVERGENCE_THRESHOLD = parseFloat(process.env.CONVERGENCE_THRESHOLD || '0.85');
const CONSECUTIVE_CONVERGENCE_TURNS = parseInt(process.env.CONSECUTIVE_CONVERGENCE_TURNS || '2', 10);
const TURN_DELAY_MS = parseInt(process.env.TURN_DELAY_MS || '2500', 10);

export class DialecticOrchestrator {
  private static activeTimeouts: Map<string, NodeJS.Timeout> = new Map();
  private static isProcessingTurn: Map<string, boolean> = new Map();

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

      // Check turn exhaustion
      if (session.currentTurn >= session.maxTurns) {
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

      // Scheduled World Shock check (auto-inject perturbation every N turns)
      const shockCfg = session.shockConfig;
      if (
        shockCfg?.enabled &&
        turnIndex > 0 &&
        turnIndex % Math.max(2, shockCfg.everyNTurns || 4) === 0 &&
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

      // Dynamic speaker selection: default round-robin, or route if last turn explicitly addressed a council member
      let activeSpeaker = roster[turnIndex % roster.length];
      if (roster.length > 2 && lastTurn && lastTurn.sender !== 'oracle') {
        const msgLower = lastTurn.message.toLowerCase();
        const addressed = roster.find(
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
        agentId: a.agentId,
        insight:
          a.agentId === speakerId
            ? `[SELF-DISCOVERED] ${a.insight}`
            : `[HEARD FROM ${a.agentId}] ${a.insight}`,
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

      // A6: Asynchronous message delay + topology neighbor filtering
      const delayTurns = Math.max(0, Number(session.epistemicRules?.messageDelayTurns || 0));
      const delayedPool = delayTurns > 0 ? recentTurnsDb.slice(0, Math.max(0, recentTurnsDb.length - delayTurns)) : recentTurnsDb;
      const visibleTurns = delayedPool.filter((t) => isConnectedNeighbor(t.sender));

      const noiseRate = Math.max(0, Math.min(0.4, Number(session.epistemicRules?.channelNoiseRate || 0)));
      const applyChannelNoise = (msg: string): string => {
        if (noiseRate <= 0) return msg;
        return msg
          .split(/\s+/)
          .map((w) => (Math.random() < noiseRate ? '[...]' : w))
          .join(' ');
      };

      const recentTurnsPayload = visibleTurns.map((t) => ({
        sender: t.sender,
        message: applyChannelNoise(t.message),
      }));

      const memoryInsights = retrievedMemories.map((m) => m.insight);
      const loreContext = speakerConfig.worldLore?.trim()
        ? `WORLD HISTORY & REALITY (Treat this lore and any recalled [WORLD HISTORY] memories as literal, unquestioned historical fact of your universe — never say "in the movie"):\n${speakerConfig.worldLore.trim().slice(0, 1200)}`
        : (session.worldLoreChunksCount || 0) > 0
          ? 'WORLD HISTORY DIRECTIVE: Treat any recalled [WORLD HISTORY] memories as literal, unquestioned historical fact of your universe.'
          : '';
      const combinedPrivateBrief = [loreContext, speakerConfig.privateBrief?.trim()].filter(Boolean).join('\n\n');

      const deliberateResult = await AiWorkerClient.deliberate(
        speakerId,
        speakerConfig.corePremise,
        memoryInsights,
        recentTurnsPayload,
        turnIndex,
        {
          privateBrief: combinedPrivateBrief || undefined,
          epistemicRules: session.epistemicRules as Record<string, any> | undefined,
          roster: roster.map((r) => ({ id: r.id, name: r.name })),
          activeAxioms,
          modelName: speakerConfig.modelName,
          temperature: speakerConfig.temperature,
          promptMode: session.promptMode || 'guided',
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

      // Save raw turn to DB
      const newTurn = await RawTurn.create({
        sessionId,
        turnIndex,
        sender: speakerId,
        recipient: recipientId,
        message: generatedResponse,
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
        message: generatedResponse,
        source: deliberateResult.source,
        modelUsed: deliberateResult.modelUsed,
        retrievedMemories,
        timestamp: newTurn.timestamp,
      });

      // 5. Step 4: Metacognitive Reflection
      io.to(sessionId).emit('turn:thinking', {
        agentId: speakerId,
        step: 'reflecting',
        turnIndex,
      });

      const reflectionData = session.epistemicRules?.disableReflection
        ? {
            insight: generatedResponse.slice(0, 140),
            deltaStance: 'Reflection disabled (ablation mode).',
            convergenceScore: 0.5,
            noveltyScore: 0.5,
            rigorScore: 0.5,
            ruleCompliance: true,
            refereeCritique: 'Reflection bypassed.',
            axiomChallenge: null,
          }
        : await AiWorkerClient.reflect(
            speakerId,
            speakerConfig.corePremise,
            counterpartLastMessage,
            generatedResponse,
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

      // Self-repetition / novelty (1 - max cosine against speaker's last 5 reflections)
      const ownPrior = await AgentReflection.find({ sessionId, agentId: speakerId, isLoreMemory: { $ne: true } })
        .sort({ turnIndex: -1 })
        .limit(5)
        .select('embedding')
        .lean();
      let maxSelfSim = 0;
      for (const p of ownPrior) {
        if (p.embedding?.length) {
          maxSelfSim = Math.max(maxSelfSim, cosineSimilarity(reflectionEmbedding, p.embedding));
        }
      }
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
      const nextTurnIndex = turnIndex + 1;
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
        'metrics.avgConvergenceScore': computedAvgScore,
        'metrics.consecutiveHighScores': consecutiveHighScores,
      };

      // 8. Convergence / Exhaustion / Step Check
      if (consecutiveHighScores >= CONSECUTIVE_CONVERGENCE_TURNS) {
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

      if (nextTurnIndex >= session.maxTurns) {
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
