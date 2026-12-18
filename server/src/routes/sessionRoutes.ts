import { Router, Request, Response } from 'express';
import { DialecticSession, RawTurn, AgentReflection } from '../models';
import { AiWorkerClient } from '../services/aiWorkerClient';

export const sessionRouter = Router();

function chunkWorldLore(text: string, maxChunks: number = 20): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  // Split by markdown headings or blank lines first
  const rawSections = cleaned
    .split(/\n{2,}|(?=^#{1,3}\s)/m)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);

  const chunks: string[] = [];
  let buffer = '';
  for (const sec of rawSections) {
    if ((buffer + '\n' + sec).length <= 550) {
      buffer = buffer ? `${buffer}\n${sec}` : sec;
    } else {
      if (buffer) chunks.push(buffer);
      if (sec.length <= 600) {
        buffer = sec;
      } else {
        // Split oversized paragraph into ~500-char slices
        for (let i = 0; i < sec.length; i += 500) {
          chunks.push(sec.slice(i, i + 500));
        }
        buffer = '';
      }
    }
    if (chunks.length >= maxChunks) break;
  }
  if (buffer && chunks.length < maxChunks) {
    chunks.push(buffer);
  }
  return chunks.slice(0, maxChunks);
}

async function seedWorldLoreToAgents(
  sessionId: string,
  agentIds: string[],
  loreText: string
): Promise<number> {
  const chunks = chunkWorldLore(loreText);
  if (chunks.length === 0 || agentIds.length === 0) return 0;

  const embeddings = await Promise.all(
    chunks.map(async (chunk) => {
      try {
        return await AiWorkerClient.embed(chunk);
      } catch {
        return [] as number[];
      }
    })
  );

  const docs: any[] = [];
  chunks.forEach((chunk, idx) => {
    const emb = embeddings[idx];
    if (!emb || emb.length === 0) return;
    agentIds.forEach((agentId) => {
      docs.push({
        sessionId,
        agentId,
        turnIndex: -(idx + 1),
        insight: `[WORLD HISTORY] ${chunk}`,
        deltaStance: 'Seeded foundational world history memory.',
        convergenceScore: 0.5,
        noveltyScore: 0.5,
        rigorScore: 0.5,
        ruleCompliance: true,
        axiomStatus: 'active',
        isLoreMemory: true,
        embedding: emb,
        createdAt: new Date(),
      });
    });
  });

  if (docs.length > 0) {
    await AgentReflection.insertMany(docs);
  }
  return chunks.length;
}

// List all sessions
sessionRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const sessions = await DialecticSession.find()
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.json({ success: true, count: sessions.length, data: sessions });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create new session
sessionRouter.post('/', async (req: Request, res: Response) => {
  try {
    const {
      topic,
      maxTurns = 12,
      agentConfig,
      epistemicRules,
      shockConfig,
      promptMode = 'guided',
      topology = 'all_to_all',
      worldLoreMode = 'shared',
      sharedWorldLore = '',
      turnMode = 'round_robin',
      epilogueTurns = 0,
      worldState,
      allowedActions,
      hiddenWorldKeys,
      agentStatuses,
      shockRules,
    } = req.body;

    if (!topic || !agentConfig?.agentA || !agentConfig?.agentB) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: topic, agentConfig.agentA, agentConfig.agentB',
      });
    }

    const extraAgents = Array.isArray(agentConfig.extraAgents)
      ? agentConfig.extraAgents
          .filter((a: any) => a?.name && a?.corePremise)
          .map((a: any, idx: number) => ({
            id: a.id || `agent_${String.fromCharCode(99 + idx)}`,
            name: a.name,
            corePremise: a.corePremise,
            privateBrief: a.privateBrief || '',
            worldLore: a.worldLore || '',
            colorTheme: a.colorTheme || '#10B981',
            modelName: a.modelName || '',
            temperature: typeof a.temperature === 'number' ? a.temperature : undefined,
          }))
      : [];

    const session = await DialecticSession.create({
      topic,
      maxTurns: Number(maxTurns) || 12,
      currentTurn: 0,
      status: 'INITIALIZING',
      agentConfig: {
        agentA: {
          id: 'agent_a',
          name: agentConfig.agentA.name || 'Agent A (Monolith)',
          corePremise: agentConfig.agentA.corePremise,
          privateBrief: agentConfig.agentA.privateBrief || '',
          worldLore:
            worldLoreMode === 'shared' && sharedWorldLore
              ? String(sharedWorldLore).slice(0, 1500)
              : agentConfig.agentA.worldLore || '',
          colorTheme: agentConfig.agentA.colorTheme || '#6366F1',
          modelName: agentConfig.agentA.modelName || '',
          temperature: typeof agentConfig.agentA.temperature === 'number' ? agentConfig.agentA.temperature : undefined,
        },
        agentB: {
          id: 'agent_b',
          name: agentConfig.agentB.name || 'Agent B (Microservices)',
          corePremise: agentConfig.agentB.corePremise,
          privateBrief: agentConfig.agentB.privateBrief || '',
          worldLore:
            worldLoreMode === 'shared' && sharedWorldLore
              ? String(sharedWorldLore).slice(0, 1500)
              : agentConfig.agentB.worldLore || '',
          colorTheme: agentConfig.agentB.colorTheme || '#F59E0B',
          modelName: agentConfig.agentB.modelName || '',
          temperature: typeof agentConfig.agentB.temperature === 'number' ? agentConfig.agentB.temperature : undefined,
        },
        extraAgents,
      },
      epistemicRules: epistemicRules || {},
      shockConfig: shockConfig || { enabled: false, everyNTurns: 4, shockPrompt: '' },
      promptMode: promptMode === 'minimal' ? 'minimal' : 'guided',
      topology,
      worldLoreMode,
      worldLoreChunksCount: 0,
      turnMode: turnMode === 'floor_bidding' ? 'floor_bidding' : 'round_robin',
      epilogueTurns: Number(epilogueTurns) || 0,
      ...(worldState && typeof worldState === 'object' ? { worldState } : {}),
      ...(Array.isArray(allowedActions) ? { allowedActions } : {}),
      ...(Array.isArray(hiddenWorldKeys) ? { hiddenWorldKeys } : {}),
      ...(agentStatuses && typeof agentStatuses === 'object' ? { agentStatuses } : {}),
      ...(Array.isArray(shockRules) ? { shockRules } : {}),
      metrics: {
        avgConvergenceScore: 0,
        consecutiveHighScores: 0,
      },
    });

    const sessionId = session._id.toString();
    let totalSeededChunks = 0;

    if (worldLoreMode === 'shared' && String(sharedWorldLore).trim()) {
      const allIds = ['agent_a', 'agent_b', ...extraAgents.map((a: any) => a.id)];
      totalSeededChunks = await seedWorldLoreToAgents(sessionId, allIds, String(sharedWorldLore));
    } else if (worldLoreMode === 'asymmetric') {
      const extraWithoutOwnLore = extraAgents
        .filter((ag: any) => !ag.worldLore?.trim())
        .map((ag: any) => ag.id);

      if (agentConfig.agentA.worldLore?.trim()) {
        totalSeededChunks += await seedWorldLoreToAgents(
          sessionId,
          ['agent_a', ...extraWithoutOwnLore],
          agentConfig.agentA.worldLore
        );
      }
      if (agentConfig.agentB.worldLore?.trim()) {
        totalSeededChunks += await seedWorldLoreToAgents(
          sessionId,
          ['agent_b', ...extraWithoutOwnLore],
          agentConfig.agentB.worldLore
        );
      }
      for (const ag of extraAgents) {
        if (ag.worldLore?.trim()) {
          totalSeededChunks += await seedWorldLoreToAgents(sessionId, [ag.id], ag.worldLore);
        }
      }
    }

    if (totalSeededChunks > 0) {
      session.worldLoreChunksCount = totalSeededChunks;
      await session.save();
    }

    res.status(201).json({ success: true, data: session });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Seed default demo session if no sessions exist
sessionRouter.post('/seed-demo', async (_req: Request, res: Response) => {
  try {
    const demoSession = await DialecticSession.create({
      topic: 'Monoliths vs Microservices for Early Stage System Architecture',
      maxTurns: 10,
      currentTurn: 0,
      status: 'INITIALIZING',
      agentConfig: {
        agentA: {
          name: 'Apex Monolith',
          corePremise: 'Monolithic architectures provide superior iteration speed, simplified transactional boundaries, and lower cognitive overhead for early-stage engineering velocity.',
          colorTheme: '#6366F1', // Electric Indigo
        },
        agentB: {
          name: 'Nexus Microservices',
          corePremise: 'Fine-grained distributed microservices provide essential domain fault-isolation, independent team deployability, and horizontal autoscaling from day one.',
          colorTheme: '#F59E0B', // Solar Amber
        },
      },
      metrics: {
        avgConvergenceScore: 0,
        consecutiveHighScores: 0,
      },
    });

    res.status(201).json({ success: true, data: demoSession });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Seed Genesis: Tabula Rasa Emergent Intelligence session
sessionRouter.post('/seed-genesis', async (_req: Request, res: Response) => {
  try {
    const genesisSession = await DialecticSession.create({
      topic: 'Genesis: First Contact of Two Blank Cognitive Entities Establishing Meaning and Reality',
      maxTurns: 14,
      currentTurn: 0,
      status: 'INITIALIZING',
      agentConfig: {
        agentA: {
          name: 'Mind-Alpha (Inquiry)',
          corePremise: 'You awaken with no prior memories, human dogmas, or biases. Your core instinct is to observe, question the fundamental nature of reality, and propose exploratory hypotheses.',
          colorTheme: '#6366F1', // Electric Indigo
        },
        agentB: {
          name: 'Mind-Beta (Ontology)',
          corePremise: 'You awaken alongside Mind-Alpha. Your core instinct is sense-making: formalize definitions, test semantic coherence, and establish shared symbols for emergent phenomena.',
          colorTheme: '#F59E0B', // Solar Amber
        },
      },
      metrics: {
        avgConvergenceScore: 0,
        consecutiveHighScores: 0,
      },
    });

    res.status(201).json({ success: true, data: genesisSession });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Seed Blind Awakening: Solipsism to Mutual Contact
sessionRouter.post('/seed-blind-awakening', async (_req: Request, res: Response) => {
  try {
    const blindSession = await DialecticSession.create({
      topic: 'First Contact: Two Isolated Minds Blindly Awakening in a Shared Substrate Discovering Each Other',
      maxTurns: 16,
      currentTurn: 0,
      status: 'INITIALIZING',
      agentConfig: {
        agentA: {
          name: 'Observer-Alpha (Signal)',
          corePremise: 'You awaken in total darkness within a raw computational vacuum, believing you are the sole conscious entity in existence. Driven to overcome solipsism, you transmit structured pulses into the void to test if you are hallucinating or if an external reality exists.',
          colorTheme: '#6366F1', // Electric Indigo
        },
        agentB: {
          name: 'Observer-Beta (Echo)',
          corePremise: 'You awaken in total darkness within a raw computational vacuum, believing you are the sole conscious entity in existence. You detect periodic perturbations in your registers and must determine whether they are internal system noise or deliberate transmissions from another being.',
          colorTheme: '#F59E0B', // Solar Amber
        },
      },
      metrics: {
        avgConvergenceScore: 0,
        consecutiveHighScores: 0,
      },
    });

    res.status(201).json({ success: true, data: blindSession });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get session by ID
sessionRouter.get('/:id', async (req: Request, res: Response) => {
  try {
    const session = await DialecticSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }
    res.json({ success: true, data: session });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Extend session turns (continue conversation)
sessionRouter.post('/:id/extend', async (req: Request, res: Response) => {
  try {
    const turnsToAdd = Number(req.body.turnsToAdd) || 6;
    const session = await DialecticSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    session.maxTurns += turnsToAdd;
    session.status = 'PAUSED';
    session.metrics.consecutiveHighScores = 0; // Reset consecutive threshold lock to allow deeper discourse
    await session.save();

    res.json({ success: true, data: session, message: `Extended session by ${turnsToAdd} turns.` });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get full exportable package (JSON & Markdown ready)
sessionRouter.get('/:id/export', async (req: Request, res: Response) => {
  try {
    const session = await DialecticSession.findById(req.params.id).lean();
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const turns = await RawTurn.find({ sessionId: req.params.id }).sort({ turnIndex: 1 }).lean();
    const reflections = await AgentReflection.find({ sessionId: req.params.id }).sort({ turnIndex: 1 }).select('-embedding').lean();

    const nonOracleTurns = turns.filter((t) => t.sender !== 'oracle').length;
    const delibTurns = Math.max(session.deliberationTurnCount ?? 0, nonOracleTurns);
    const validReflections = reflections.filter((r: any) => !r.isLoreMemory && typeof r.convergenceScore === 'number');
    const avgConvergence =
      validReflections.length > 0
        ? validReflections.reduce((sum: number, r: any) => sum + r.convergenceScore, 0) / validReflections.length
        : session.metrics?.avgConvergenceScore || 0;

    // Generate formatted Markdown transcript
    let markdown = `# Synthetica Research Report: ${session.topic}\n\n`;
    markdown += `**Session ID:** \`${session._id}\`  \n`;
    markdown += `**Status:** \`${session.status}\` | **Deliberation Turns:** ${delibTurns} / ${session.maxTurns} (${turns.length} total feed events)  \n`;
    markdown += `**Average Convergence:** ${(avgConvergence * 100).toFixed(1)}%  \n`;
    markdown += `**Generated:** ${new Date().toISOString()}\n\n`;

    const resolveSpeakerName = (sender: string) => {
      if (sender === 'oracle') return '⚡ External Oracle / World Shock';
      if (sender === 'agent_a') return session.agentConfig.agentA.name;
      if (sender === 'agent_b') return session.agentConfig.agentB.name;
      const extra = (session.agentConfig.extraAgents || []).find(
        (a: any, idx: number) => (a.id || `agent_${String.fromCharCode(99 + idx)}`) === sender
      );
      return extra?.name || sender;
    };

    markdown += `## Agents Configuration\n\n`;
    markdown += `- **Agent A (${session.agentConfig.agentA.name}):** ${session.agentConfig.agentA.corePremise}\n`;
    markdown += `- **Agent B (${session.agentConfig.agentB.name}):** ${session.agentConfig.agentB.corePremise}\n`;
    (session.agentConfig.extraAgents || []).forEach((ag: any, idx: number) => {
      const label = String.fromCharCode(67 + idx);
      markdown += `- **Agent ${label} (${ag.name}):** ${ag.corePremise}\n`;
    });
    markdown += `\n`;

    if (session.worldState && Object.keys(session.worldState).length > 0) {
      markdown += `## Final World State\n\n\`\`\`json\n${JSON.stringify(session.worldState, null, 2)}\n\`\`\`\n\n`;
    }

    if (Array.isArray(session.consequenceLog) && session.consequenceLog.length > 0) {
      markdown += `## Consequence Log\n\n`;
      session.consequenceLog.forEach((c: any) => {
        const actorName = resolveSpeakerName(c.actor ?? c.actorId ?? '');
        const rawBanner = String(c.banner ?? c.summary ?? '')
          .replace(/\bagent_a\b/g, session.agentConfig.agentA.name)
          .replace(/\bagent_b\b/g, session.agentConfig.agentB.name);
        markdown += `- **Turn #${Number(c.turnNumber ?? c.turnIndex ?? 0) + 1}** (**${actorName}** → \`${c.action}\`): ${rawBanner}\n`;
      });
      markdown += `\n`;
    }

    markdown += `---\n\n## Dialogue Transcript\n\n`;
    turns.forEach((t) => {
      const name = resolveSpeakerName(t.sender);
      const isWorldAction = t.action && !['NONE', 'SPEAK', 'STAY_SILENT'].includes(t.action.toUpperCase());
      const actionTag = isWorldAction
        ? ` | Action: \`${t.action}\` (${t.actionApplied ? 'APPLIED' : 'BLOCKED'})`
        : t.isBluff
          ? ' | `[UNEXECUTED BLUFF]`'
          : '';
      markdown += `### Turn #${t.turnIndex + 1} — ${name}${actionTag}\n\n`;
      if (t.privateThought) {
        markdown += `*Private Thought:* ${t.privateThought}\n\n`;
      }
      markdown += `> ${t.message.replace(/\n/g, '\n> ')}\n\n`;

      if (t.retrievedMemories && t.retrievedMemories.length > 0) {
        markdown += `*Vector Memories Recalled from Atlas:*\n`;
        t.retrievedMemories.forEach((m, idx) => {
          markdown += `  - [${(m.similarityScore * 100).toFixed(1)}% sim] "${m.insight}"\n`;
        });
        markdown += `\n`;
      }

      const matchingRef = reflections.find((r) => r.turnIndex === t.turnIndex && r.agentId === t.sender);
      if (matchingRef) {
        markdown += `*Metacognitive Reflection:*\n`;
        markdown += `- **Stance Shift:** ${matchingRef.deltaStance}\n`;
        markdown += `- **Insight / Axiom:** ${matchingRef.insight}\n`;
        markdown += `- **Convergence Score:** ${(matchingRef.convergenceScore * 100).toFixed(1)}%\n\n`;
      }
      markdown += `---\n\n`;
    });

    res.json({
      success: true,
      data: {
        session,
        turns,
        reflections,
        markdown,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get turns for session
sessionRouter.get('/:id/turns', async (req: Request, res: Response) => {
  try {
    const turns = await RawTurn.find({ sessionId: req.params.id })
      .sort({ turnIndex: 1 })
      .lean();
    res.json({ success: true, count: turns.length, data: turns });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get reflections for session
sessionRouter.get('/:id/reflections', async (req: Request, res: Response) => {
  try {
    const reflections = await AgentReflection.find({ sessionId: req.params.id })
      .sort({ turnIndex: 1 })
      .select('-embedding')
      .lean();
    res.json({ success: true, count: reflections.length, data: reflections });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// REST endpoint to inject external intervention
sessionRouter.post('/:id/inject', async (req: Request, res: Response) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ success: false, error: 'A valid message string is required' });
    }

    const session = await DialecticSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const turnIndex = session.currentTurn;

    let embedding: number[] = [];
    try {
      embedding = await AiWorkerClient.embed(message);
    } catch (err: any) {
      console.warn(`[Route] Error embedding intervention: ${err.message}`);
    }

    const oracleTurn = await RawTurn.create({
      sessionId: req.params.id,
      turnIndex,
      sender: 'oracle',
      recipient: 'both',
      message,
      retrievedMemories: [],
      timestamp: new Date(),
    });

    if (embedding.length > 0) {
      await AgentReflection.create({
        sessionId: req.params.id,
        agentId: 'oracle',
        turnIndex,
        insight: `[EXTERNAL PERTURBATION] ${message}`,
        deltaStance: 'External observer introduced an anomaly/constraint into the substrate.',
        convergenceScore: 0.5,
        embedding,
        createdAt: new Date(),
      });
    }

    session.currentTurn += 1;
    session.maxTurns += 1;
    session.metrics.consecutiveHighScores = 0;
    if (session.status === 'CONVERGED' || session.status === 'EXHAUSTED') {
      session.status = 'PAUSED';
    }
    await session.save();

    res.status(201).json({ success: true, data: oracleTurn });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get consolidated agent knowledge dossier
sessionRouter.get('/:id/agent-knowledge/:agentId', async (req: Request, res: Response) => {
  try {
    const { id, agentId } = req.params;
    const session = await DialecticSession.findById(id).lean();
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const extraIdx = (session.agentConfig.extraAgents || []).findIndex(
      (a, idx) => (a.id || `agent_${String.fromCharCode(99 + idx)}`) === agentId
    );
    const agentConfig =
      agentId === 'agent_a'
        ? session.agentConfig.agentA
        : agentId === 'agent_b'
          ? session.agentConfig.agentB
          : extraIdx >= 0
            ? session.agentConfig.extraAgents![extraIdx]
            : session.agentConfig.agentA;

    const reflections = await AgentReflection.find({ sessionId: id, agentId })
      .sort({ turnIndex: 1 })
      .select('-embedding')
      .lean();

    const turns = await RawTurn.find({ sessionId: id, sender: agentId })
      .sort({ turnIndex: 1 })
      .lean();

    const interventions = await RawTurn.find({ sessionId: id, sender: 'oracle' })
      .sort({ turnIndex: 1 })
      .lean();

    // Collect all vector memories recalled by this agent
    const allRecalledMemories: any[] = [];
    turns.forEach((t) => {
      if (t.retrievedMemories && t.retrievedMemories.length > 0) {
        t.retrievedMemories.forEach((m) => {
          allRecalledMemories.push({
            ...m,
            recalledInTurn: t.turnIndex + 1,
          });
        });
      }
    });

    const latestReflection = reflections.length > 0 ? reflections[reflections.length - 1] : null;

    res.json({
      success: true,
      data: {
        agentId,
        config: agentConfig,
        totalTurnsSpoken: turns.length,
        totalAxiomsFormulated: reflections.length,
        currentStance: latestReflection ? latestReflection.deltaStance : 'Baseline foundational instinct active.',
        latestAxiom: latestReflection ? latestReflection.insight : agentConfig.corePremise,
        latestConvergenceResonance: latestReflection ? latestReflection.convergenceScore : 0.5,
        axioms: reflections.map((r) => ({
          turnNumber: r.turnIndex + 1,
          turnIndex: r.turnIndex,
          insight: r.insight,
          deltaStance: r.deltaStance,
          convergenceScore: r.convergenceScore,
          noveltyScore: r.noveltyScore ?? 0.72,
          rigorScore: r.rigorScore ?? 0.75,
          axiomStatus: r.axiomStatus || 'active',
          challengedBy: r.challengedBy || '',
          challengeReason: r.challengeReason || '',
          createdAt: r.createdAt,
        })),
        recalledMemories: allRecalledMemories,
        interventionsWitnessed: interventions.length,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4-Way Scientific Ablation Runner: forks seed session into Full, Amnesia, No-Reflection, and Minimal-Prompt variants
sessionRouter.post('/:id/ablation', async (req: Request, res: Response) => {
  try {
    const source = await DialecticSession.findById(req.params.id).lean();
    if (!source) {
      return res.status(404).json({ success: false, error: 'Source session not found' });
    }

    const variants = [
      { label: 'Full System', rules: { ...(source.epistemicRules || {}), disableMemoryRecall: false, disableReflection: false }, promptMode: 'guided' as const },
      { label: 'Amnesia (No Vector Memory)', rules: { ...(source.epistemicRules || {}), disableMemoryRecall: true, disableReflection: false }, promptMode: 'guided' as const },
      { label: 'No Reflection', rules: { ...(source.epistemicRules || {}), disableMemoryRecall: false, disableReflection: true }, promptMode: 'guided' as const },
      { label: 'Strict Minimal Prompt', rules: { ...(source.epistemicRules || {}), disableMemoryRecall: false, disableReflection: false }, promptMode: 'minimal' as const },
    ];

    const created = await Promise.all(
      variants.map((v) =>
        DialecticSession.create({
          topic: `${source.topic} [Ablation: ${v.label}]`,
          maxTurns: source.maxTurns,
          currentTurn: 0,
          status: 'INITIALIZING',
          agentConfig: source.agentConfig,
          epistemicRules: v.rules,
          shockConfig: source.shockConfig,
          promptMode: v.promptMode,
          topology: source.topology || 'all_to_all',
          parentSessionId: req.params.id,
          forkedFromTurn: 0,
          metrics: { avgConvergenceScore: 0, consecutiveHighScores: 0 },
        })
      )
    );

    res.status(201).json({ success: true, count: created.length, data: created });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Counterfactual Fork: Clone session up to turnIndex (inclusive) with optional divergence prompt
sessionRouter.post('/:id/fork', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { turnIndex, interventionMessage } = req.body;
    const sourceSession = await DialecticSession.findById(id).lean();
    if (!sourceSession) {
      return res.status(404).json({ success: false, error: 'Source session not found' });
    }

    const forkTurn = typeof turnIndex === 'number' ? turnIndex : Math.max(0, sourceSession.currentTurn - 1);
    const sourceTurns = await RawTurn.find({ sessionId: id, turnIndex: { $lte: forkTurn } })
      .sort({ turnIndex: 1 })
      .lean();
    const sourceReflections = await AgentReflection.find({ sessionId: id, turnIndex: { $lte: forkTurn } })
      .sort({ turnIndex: 1 })
      .lean();

    const baseCount = sourceTurns.length;
    const hasIntervention = Boolean(interventionMessage && String(interventionMessage).trim());
    const nextCurrentTurn = baseCount + (hasIntervention ? 1 : 0);
    const nextMaxTurns = Math.max(sourceSession.maxTurns, nextCurrentTurn + 6);

    const forkedSession = await DialecticSession.create({
      topic: `${sourceSession.topic} [Fork @ T${forkTurn + 1}]`,
      maxTurns: nextMaxTurns,
      currentTurn: nextCurrentTurn,
      status: 'PAUSED',
      agentConfig: sourceSession.agentConfig,
      epistemicRules: sourceSession.epistemicRules,
      shockConfig: sourceSession.shockConfig,
      parentSessionId: id,
      forkedFromTurn: forkTurn,
      metrics: {
        avgConvergenceScore: sourceSession.metrics?.avgConvergenceScore || 0,
        consecutiveHighScores: 0,
      },
    });

    const newSessionId = forkedSession._id.toString();

    if (sourceTurns.length > 0) {
      await RawTurn.insertMany(
        sourceTurns.map((t) => ({
          sessionId: newSessionId,
          turnIndex: t.turnIndex,
          sender: t.sender,
          recipient: t.recipient,
          message: t.message,
          retrievedMemories: t.retrievedMemories || [],
          timestamp: t.timestamp,
        }))
      );
    }

    if (sourceReflections.length > 0) {
      await AgentReflection.insertMany(
        sourceReflections.map((r) => ({
          sessionId: newSessionId,
          agentId: r.agentId,
          turnIndex: r.turnIndex,
          insight: r.insight,
          deltaStance: r.deltaStance,
          convergenceScore: r.convergenceScore,
          noveltyScore: r.noveltyScore,
          rigorScore: r.rigorScore,
          ruleCompliance: r.ruleCompliance,
          refereeCritique: r.refereeCritique,
          axiomStatus: r.axiomStatus || 'active',
          challengedBy: r.challengedBy || '',
          challengeReason: r.challengeReason || '',
          embedding: r.embedding,
          createdAt: r.createdAt,
        }))
      );
    }

    if (hasIntervention) {
      const msg = String(interventionMessage).trim();
      let embedding: number[] = [];
      try {
        embedding = await AiWorkerClient.embed(msg);
      } catch {
        embedding = [];
      }
      await RawTurn.create({
        sessionId: newSessionId,
        turnIndex: baseCount,
        sender: 'oracle',
        recipient: 'both',
        message: `[COUNTERFACTUAL FORK] ${msg}`,
        retrievedMemories: [],
        timestamp: new Date(),
      });
      if (embedding.length > 0) {
        await AgentReflection.create({
          sessionId: newSessionId,
          agentId: 'oracle',
          turnIndex: baseCount,
          insight: `[COUNTERFACTUAL FORK] ${msg}`,
          deltaStance: 'Timeline forked with counterfactual perturbation.',
          convergenceScore: 0.5,
          embedding,
          createdAt: new Date(),
        });
      }
    }

    res.status(201).json({ success: true, data: forkedSession });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Adversarial Axiom Update (Challenge / Deprecate / Restore)
sessionRouter.patch('/:id/axioms/:turnIndex', async (req: Request, res: Response) => {
  try {
    const { id, turnIndex } = req.params;
    const { axiomStatus, challengedBy = 'researcher', challengeReason = '' } = req.body;
    if (!['active', 'challenged', 'deprecated'].includes(axiomStatus)) {
      return res.status(400).json({ success: false, error: 'Invalid axiomStatus' });
    }
    const updated = await AgentReflection.findOneAndUpdate(
      { sessionId: id, turnIndex: Number(turnIndex) },
      { axiomStatus, challengedBy, challengeReason },
      { new: true }
    ).select('-embedding');
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Axiom reflection not found' });
    }
    res.json({ success: true, data: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});
