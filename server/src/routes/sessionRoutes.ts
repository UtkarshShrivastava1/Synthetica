import { Router, Request, Response } from 'express';
import { DialecticSession, RawTurn, AgentReflection, ScenarioPreset } from '../models';
import { AiWorkerClient } from '../services/aiWorkerClient';
import { generateSessionAnalysis } from '../services/sessionAnalyzer';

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

// Generate a complete custom scenario from a 1-line idea
sessionRouter.post('/generate-scenario', async (req: Request, res: Response) => {
  try {
    const { prompt, numAgents = 2, maxTurns = 14 } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ success: false, error: 'Prompt is required' });
    }
    const spec = await AiWorkerClient.generateScenario({
      prompt: prompt.trim(),
      numAgents: Number(numAgents) || 2,
      maxTurns: Number(maxTurns) || 14,
    });
    res.json({ success: true, data: spec });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Generate structured World Lore / Plot History from a prompt
sessionRouter.post('/generate-lore', async (req: Request, res: Response) => {
  try {
    const { prompt, mode = 'shared', topic, agentAName, agentBName } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ success: false, error: 'Prompt is required' });
    }
    const lore = await AiWorkerClient.generateLore({
      prompt: prompt.trim(),
      mode: mode === 'asymmetric' ? 'asymmetric' : 'shared',
      topic: typeof topic === 'string' ? topic.trim() : undefined,
      agentAName: typeof agentAName === 'string' ? agentAName.trim() : undefined,
      agentBName: typeof agentBName === 'string' ? agentBName.trim() : undefined,
    });
    res.json({ success: true, data: lore });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Global AI model & upstream health config
sessionRouter.get('/model-config', async (_req: Request, res: Response) => {
  try {
    const config = await AiWorkerClient.getModelConfig();
    res.json({ success: true, ...config });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

sessionRouter.post('/model-config', async (req: Request, res: Response) => {
  try {
    const { defaultModel } = req.body || {};
    if (!defaultModel || typeof defaultModel !== 'string') {
      return res.status(400).json({ success: false, error: 'defaultModel is required' });
    }
    const config = await AiWorkerClient.setModelConfig(defaultModel.trim());
    res.json({ success: true, ...config });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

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
      enableEmergentMechanics = false,
      maxEmergentActionsPerAgent = 2,
      maxEmergentVarsTotal = 8,
      worldState,
      allowedActions,
      hiddenWorldKeys,
      agentStatuses,
      shockRules,
      godInterventions,
      timeoutRule,
      clockTick,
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
      enableEmergentMechanics: Boolean(enableEmergentMechanics),
      maxEmergentActionsPerAgent: Number(maxEmergentActionsPerAgent) || 2,
      maxEmergentVarsTotal: Number(maxEmergentVarsTotal) || 8,
      emergentUsage: {},
      emergentVarMeta: {},
      ...(worldState && typeof worldState === 'object' ? { worldState } : {}),
      ...(Array.isArray(allowedActions) ? { allowedActions } : {}),
      ...(Array.isArray(hiddenWorldKeys) ? { hiddenWorldKeys } : {}),
      ...(agentStatuses && typeof agentStatuses === 'object' ? { agentStatuses } : {}),
      ...(Array.isArray(shockRules) ? { shockRules } : {}),
      ...(Array.isArray(godInterventions) ? { godInterventions } : {}),
      ...(timeoutRule && typeof timeoutRule === 'object' ? { timeoutRule } : {}),
      ...(clockTick && typeof clockTick === 'object' ? { clockTick } : {}),
      initialSnapshot: {
        ...(worldState && typeof worldState === 'object' ? { worldState } : {}),
        ...(Array.isArray(hiddenWorldKeys) ? { hiddenWorldKeys } : {}),
        ...(agentStatuses && typeof agentStatuses === 'object' ? { agentStatuses } : {}),
        ...(Array.isArray(shockRules) ? { shockRules } : {}),
      },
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
    const validReflections = reflections.filter(
      (r: any) => r.agentId !== 'oracle' && !r.isLoreMemory && typeof r.convergenceScore === 'number'
    );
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

    if (session.storyAnalysis) {
      const sa = session.storyAnalysis;
      markdown += `## Story Summary: ${sa.title}\n\n`;
      markdown += `**Outcome:** ${sa.outcomeLabel}  \n`;
      markdown += `**Emergence Rating:** ${sa.metrics?.emergenceScoreLabel || 'N/A'}\n\n`;
      markdown += `${sa.storyMarkdown}\n\n`;
      markdown += `## Emergent Analytics\n\n`;
      if (sa.seededVsEmergent?.seededElements?.length) {
        markdown += `### Seeded (Given)\n`;
        sa.seededVsEmergent.seededElements.forEach((item: string) => {
          markdown += `- ${item}\n`;
        });
        markdown += `\n`;
      }
      if (sa.seededVsEmergent?.emergentElements?.length) {
        markdown += `### Genuinely Emergent\n`;
        sa.seededVsEmergent.emergentElements.forEach((item: string) => {
          markdown += `- ${item}\n`;
        });
        markdown += `\n`;
      }
      if (sa.seededVsEmergent?.bugOrLoopAnomalies?.length) {
        markdown += `### Detected Anomalies & Loop Bugs\n`;
        sa.seededVsEmergent.bugOrLoopAnomalies.forEach((item: string) => {
          markdown += `- ⚠️ ${item}\n`;
        });
        markdown += `\n`;
      }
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

// Generate or retrieve cached End-of-Run Story Summary & Emergent Analytics
sessionRouter.post('/:id/analyze', async (req: Request, res: Response) => {
  try {
    const force = Boolean(req.body?.force);
    const analysis = await generateSessionAnalysis(req.params.id, force);
    if (!analysis) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }
    res.json({ success: true, data: analysis });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// God Mode: Direct observer mutation of worldState, agentStatuses, and optional resolution
sessionRouter.post('/:id/god-action', async (req: Request, res: Response) => {
  try {
    const {
      interventionId,
      label = 'GOD_INTERVENTION',
      worldStatePatch = {},
      agentStatusesPatch = {},
      endStatus,
      banner,
      notifyAgents = true,
    } = req.body || {};

    const session = await DialecticSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const nextWorldState: Record<string, any> = { ...(session.worldState || {}) };
    const nextStatuses: Record<string, any> = { ...(session.agentStatuses || {}) };
    const nextHiddenKeys: string[] = Array.isArray(session.hiddenWorldKeys) ? [...session.hiddenWorldKeys] : [];

    let resolvedLabel = label;
    let resolvedBanner = banner;
    let appliedEffects: Record<string, any> = {};

    const presetIntervention = interventionId
      ? (session.godInterventions || []).find((g: any) => g.id === interventionId)
      : null;

    if (presetIntervention) {
      resolvedLabel = presetIntervention.id || presetIntervention.label;
      resolvedBanner = presetIntervention.bannerTemplate || banner;
      const eff = presetIntervention.effects || {};
      if (eff.set && typeof eff.set === 'object') {
        for (const [k, v] of Object.entries(eff.set)) {
          nextWorldState[k] = v;
          appliedEffects[k] = v;
        }
      }
      if (eff.delta && typeof eff.delta === 'object') {
        for (const [k, d] of Object.entries(eff.delta)) {
          const prev = Number(nextWorldState[k] ?? 0);
          const next = Math.max(0, prev + Number(d));
          nextWorldState[k] = next;
          appliedEffects[k] = next;
        }
      }
      if (eff.setAgentStatus && typeof eff.setAgentStatus === 'object') {
        for (const [agKey, st] of Object.entries(eff.setAgentStatus)) {
          nextStatuses[agKey] = st;
        }
      }
      if (Array.isArray(eff.revealKeys)) {
        for (const rk of eff.revealKeys) {
          const idx = nextHiddenKeys.indexOf(rk);
          if (idx !== -1) nextHiddenKeys.splice(idx, 1);
        }
      }
    } else {
      if (worldStatePatch && typeof worldStatePatch === 'object') {
        Object.assign(nextWorldState, worldStatePatch);
        appliedEffects = { ...worldStatePatch };
      }
      if (agentStatusesPatch && typeof agentStatusesPatch === 'object') {
        Object.assign(nextStatuses, agentStatusesPatch);
      }
    }

    const turnIndex = session.currentTurn;
    const bannerText =
      resolvedBanner ||
      `⚡ GOD INTERVENTION (${resolvedLabel}): ${Object.entries(appliedEffects)
        .map(([k, v]) => `${k} → ${String(v)}`)
        .join(', ')}`;

    const godTurn = await RawTurn.create({
      sessionId: req.params.id,
      turnIndex,
      sender: 'oracle',
      recipient: 'both',
      message: bannerText,
      turnType: 'consequence',
      source: 'gemini',
      modelUsed: 'god-mode',
      retrievedMemories: [],
      timestamp: new Date(),
    });

    if (notifyAgents) {
      let embedding: number[] = [];
      try {
        embedding = await AiWorkerClient.embed(bannerText);
      } catch {}
      if (embedding.length > 0) {
        await AgentReflection.create({
          sessionId: req.params.id,
          agentId: 'oracle',
          turnIndex,
          insight: `[SENSOR TELEMETRY]: ${bannerText}`,
          deltaStance: 'Observer directly altered physical world state.',
          convergenceScore: 0.5,
          embedding,
          createdAt: new Date(),
        });
      }
    }

    const consequenceEntry = {
      turnNumber: turnIndex,
      actor: 'oracle',
      action: String(resolvedLabel),
      effectsApplied: appliedEffects,
      isBluff: false,
      banner: bannerText,
    };

    session.worldState = nextWorldState;
    session.agentStatuses = nextStatuses;
    session.hiddenWorldKeys = nextHiddenKeys;
    session.currentTurn = turnIndex + 1;
    session.consequenceLog = [...(session.consequenceLog || []), consequenceEntry];
    if (endStatus === 'RESOLVED') {
      session.status = 'RESOLVED';
    }
    session.markModified('worldState');
    session.markModified('agentStatuses');
    session.markModified('consequenceLog');
    await session.save();

    const io = req.app.get('io');
    const publicWorldState: Record<string, any> = {};
    for (const [k, v] of Object.entries(nextWorldState)) {
      if (!nextHiddenKeys.includes(k)) publicWorldState[k] = v;
    }

    if (io) {
      io.to(req.params.id).emit('turn:complete', {
        turnId: godTurn._id.toString(),
        sessionId: req.params.id,
        turnIndex,
        sender: 'oracle',
        recipient: 'both',
        message: bannerText,
        turnType: 'consequence',
        source: 'gemini',
        modelUsed: 'god-mode',
        retrievedMemories: [],
        timestamp: godTurn.timestamp,
      });
      io.to(req.params.id).emit('session:worldState', {
        sessionId: req.params.id,
        worldState: publicWorldState,
        agentStatuses: nextStatuses,
        consequenceLog: session.consequenceLog,
      });
      if (endStatus === 'RESOLVED') {
        io.to(req.params.id).emit('session:ended', {
          sessionId: req.params.id,
          reason: 'RESOLVED',
          finalTurn: session.currentTurn,
        });
      }
    }

    res.json({ success: true, data: session });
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
        insight: `[SENSOR TELEMETRY]: ${message}`,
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

// Return full world lore text for a session (reconstructed from lore chunks if shared)
sessionRouter.get('/:id/lore-text', async (req: Request, res: Response) => {
  try {
    const source = await DialecticSession.findById(req.params.id).lean();
    if (!source) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }
    const worldLoreMode = source.worldLoreMode || 'shared';
    let sharedWorldLore = '';
    if (worldLoreMode === 'shared') {
      const loreDocs = await AgentReflection.find({
        sessionId: req.params.id,
        isLoreMemory: true,
        agentId: 'agent_a',
      })
        .sort({ createdAt: 1, _id: 1 })
        .lean();
      if (loreDocs.length > 0) {
        sharedWorldLore = loreDocs
          .map((d) => String(d.insight || '').replace(/^\[WORLD HISTORY\]\s*/i, '').trim())
          .filter(Boolean)
          .join('\n\n');
      } else {
        sharedWorldLore = source.agentConfig?.agentA?.worldLore || '';
      }
    }
    res.json({
      success: true,
      worldLoreMode,
      sharedWorldLore,
      agentAWorldLore: source.agentConfig?.agentA?.worldLore || '',
      agentBWorldLore: source.agentConfig?.agentB?.worldLore || '',
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Snapshot a session's clean initial setup & lore into a reusable ScenarioPreset
sessionRouter.post('/:id/save-preset', async (req: Request, res: Response) => {
  try {
    const source = await DialecticSession.findById(req.params.id).lean();
    if (!source) {
      return res.status(404).json({ success: false, error: 'Source session not found' });
    }

    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const title = rawTitle || String(source.topic || 'Saved Session Preset').slice(0, 60);

    const snap = (source as any).initialSnapshot;
    const baseWorldState = snap?.worldState ?? source.worldState;
    const baseHiddenKeys = snap?.hiddenWorldKeys ?? source.hiddenWorldKeys;
    const baseStatuses =
      snap?.agentStatuses ??
      (source.agentStatuses
        ? Object.fromEntries(Object.keys(source.agentStatuses).map((k) => [k, 'active']))
        : { agent_a: 'active', agent_b: 'active' });
    const baseShockRules = (snap?.shockRules ?? source.shockRules ?? []).map((r: any) => ({
      ...r,
      fired: false,
    }));

    const worldLoreMode = source.worldLoreMode || 'shared';
    let sharedWorldLore = '';
    let agentAWorldLore = '';
    let agentBWorldLore = '';

    if (worldLoreMode === 'shared') {
      const loreDocs = await AgentReflection.find({
        sessionId: req.params.id,
        isLoreMemory: true,
        agentId: 'agent_a',
      })
        .sort({ createdAt: 1, _id: 1 })
        .lean();
      if (loreDocs.length > 0) {
        sharedWorldLore = loreDocs
          .map((d) => String(d.insight || '').replace(/^\[WORLD HISTORY\]\s*/i, '').trim())
          .filter(Boolean)
          .join('\n\n');
      } else {
        sharedWorldLore = source.agentConfig?.agentA?.worldLore || '';
      }
    } else {
      agentAWorldLore = source.agentConfig?.agentA?.worldLore || '';
      agentBWorldLore = source.agentConfig?.agentB?.worldLore || '';
    }

    const config = {
      title,
      topic: source.topic,
      maxTurns: source.maxTurns,
      agentA: {
        id: 'agent_a',
        name: source.agentConfig?.agentA?.name || 'Agent A',
        corePremise: source.agentConfig?.agentA?.corePremise || '',
        privateBrief: source.agentConfig?.agentA?.privateBrief || '',
        worldLore: worldLoreMode === 'asymmetric' ? agentAWorldLore : undefined,
        colorTheme: source.agentConfig?.agentA?.colorTheme || '#6366F1',
        modelName: source.agentConfig?.agentA?.modelName || undefined,
        temperature: source.agentConfig?.agentA?.temperature,
      },
      agentB: {
        id: 'agent_b',
        name: source.agentConfig?.agentB?.name || 'Agent B',
        corePremise: source.agentConfig?.agentB?.corePremise || '',
        privateBrief: source.agentConfig?.agentB?.privateBrief || '',
        worldLore: worldLoreMode === 'asymmetric' ? agentBWorldLore : undefined,
        colorTheme: source.agentConfig?.agentB?.colorTheme || '#F59E0B',
        modelName: source.agentConfig?.agentB?.modelName || undefined,
        temperature: source.agentConfig?.agentB?.temperature,
      },
      extraAgents: Array.isArray(source.agentConfig?.extraAgents) ? source.agentConfig.extraAgents : [],
      epistemicRules: source.epistemicRules || {},
      shockConfig: {
        enabled: Boolean(source.shockConfig?.enabled),
        everyNTurns: source.shockConfig?.everyNTurns ?? 4,
        shockPrompt: source.shockConfig?.shockPrompt || '',
      },
      promptMode: source.promptMode || 'guided',
      topology: source.topology || 'all_to_all',
      worldLoreMode,
      sharedWorldLore,
      agentAWorldLore,
      agentBWorldLore,
      turnMode: source.turnMode || 'round_robin',
      epilogueTurns: (source as any).epilogueTurns ?? 0,
      ...(baseWorldState ? { worldState: JSON.parse(JSON.stringify(baseWorldState)) } : {}),
      ...(Array.isArray(baseHiddenKeys) ? { hiddenWorldKeys: [...baseHiddenKeys] } : {}),
      ...(Array.isArray(source.allowedActions) ? { allowedActions: source.allowedActions } : {}),
      agentStatuses: baseStatuses,
      shockRules: baseShockRules,
      ...(Array.isArray(source.godInterventions) ? { godInterventions: source.godInterventions } : {}),
      ...(source.timeoutRule ? { timeoutRule: source.timeoutRule } : {}),
      ...(source.clockTick ? { clockTick: source.clockTick } : {}),
    };

    const preset = await ScenarioPreset.create({ title, config });
    res.status(201).json({ success: true, preset });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Live-patch settings on an existing session without resetting turn history
sessionRouter.patch('/:id/settings', async (req: Request, res: Response) => {
  try {
    const session = await DialecticSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const {
      topic,
      maxTurns,
      agentConfig,
      epistemicRules,
      shockConfig,
      promptMode,
      topology,
      turnMode,
      epilogueTurns,
      enableEmergentMechanics,
      maxEmergentActionsPerAgent,
      maxEmergentVarsTotal,
      allowedActions,
      shockRules,
      godInterventions,
      timeoutRule,
      clockTick,
    } = req.body || {};

    if (typeof topic === 'string' && topic.trim()) session.topic = topic.trim();
    if (typeof maxTurns === 'number' && maxTurns >= 4) session.maxTurns = maxTurns;
    if (agentConfig?.agentA) {
      session.agentConfig.agentA = { ...session.agentConfig.agentA, ...agentConfig.agentA };
    }
    if (agentConfig?.agentB) {
      session.agentConfig.agentB = { ...session.agentConfig.agentB, ...agentConfig.agentB };
    }
    if (Array.isArray(agentConfig?.extraAgents)) {
      session.agentConfig.extraAgents = agentConfig.extraAgents;
    }
    session.markModified('agentConfig');

    if (epistemicRules && typeof epistemicRules === 'object') {
      session.epistemicRules = { ...(session.epistemicRules || {}), ...epistemicRules };
      session.markModified('epistemicRules');
    }
    if (shockConfig && typeof shockConfig === 'object') {
      session.shockConfig = { ...(session.shockConfig || {}), ...shockConfig };
      session.markModified('shockConfig');
    }
    if (promptMode === 'minimal' || promptMode === 'guided') session.promptMode = promptMode;
    if (topology) session.topology = topology;
    if (turnMode === 'floor_bidding' || turnMode === 'round_robin') session.turnMode = turnMode;
    if (typeof epilogueTurns === 'number') (session as any).epilogueTurns = epilogueTurns;
    if (typeof enableEmergentMechanics === 'boolean') session.enableEmergentMechanics = enableEmergentMechanics;
    if (typeof maxEmergentActionsPerAgent === 'number') session.maxEmergentActionsPerAgent = maxEmergentActionsPerAgent;
    if (typeof maxEmergentVarsTotal === 'number') session.maxEmergentVarsTotal = maxEmergentVarsTotal;
    if (Array.isArray(allowedActions)) {
      session.allowedActions = allowedActions;
      session.markModified('allowedActions');
    }
    if (Array.isArray(shockRules)) {
      session.shockRules = shockRules;
      session.markModified('shockRules');
    }
    if (Array.isArray(godInterventions)) {
      session.godInterventions = godInterventions;
      session.markModified('godInterventions');
    }
    if (timeoutRule !== undefined) {
      session.timeoutRule = timeoutRule;
      session.markModified('timeoutRule');
    }
    if (clockTick !== undefined) {
      session.clockTick = clockTick;
      session.markModified('clockTick');
    }

    await session.save();

    const io = req.app.get('io');
    if (io) {
      io.to(req.params.id).emit('session:agentConfig', {
        sessionId: req.params.id,
        agentConfig: session.agentConfig,
        agentStatuses: session.agentStatuses,
      });
      io.to(req.params.id).emit('session:worldState', {
        sessionId: req.params.id,
        worldState: session.worldState || {},
        agentStatuses: session.agentStatuses,
        consequenceLog: session.consequenceLog,
        allowedActions: session.allowedActions,
      });
    }

    res.json({ success: true, data: session });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Spawn / promote a live agent mid-session into active Floor Bidding
sessionRouter.post('/:id/spawn-agent', async (req: Request, res: Response) => {
  try {
    const session = await DialecticSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const { name, corePremise, privateBrief = '', colorTheme = '#10B981', introLine = '', dedicatedAction } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Agent name is required' });
    }
    if (!corePremise || typeof corePremise !== 'string' || !corePremise.trim()) {
      return res.status(400).json({ success: false, error: 'Core premise is required' });
    }

    const existingExtras = Array.isArray(session.agentConfig?.extraAgents)
      ? [...session.agentConfig.extraAgents]
      : [];
    const existingIds = new Set<string>(['agent_a', 'agent_b', ...existingExtras.map((a: any) => a.id).filter(Boolean)]);
    let idx = existingExtras.length;
    let newId = `agent_${String.fromCharCode(99 + idx)}`;
    while (existingIds.has(newId)) {
      idx += 1;
      newId = `agent_${String.fromCharCode(99 + idx)}`;
    }

    const newAgent = {
      id: newId,
      name: name.trim(),
      corePremise: corePremise.trim(),
      privateBrief: typeof privateBrief === 'string' ? privateBrief.trim() : '',
      colorTheme: typeof colorTheme === 'string' && colorTheme.trim() ? colorTheme.trim() : '#10B981',
    };

    existingExtras.push(newAgent);
    session.agentConfig = {
      ...session.agentConfig,
      extraAgents: existingExtras,
    };
    session.agentStatuses = {
      ...(session.agentStatuses || { agent_a: 'active', agent_b: 'active' }),
      [newId]: 'active',
    };
    session.markModified('agentConfig');
    session.markModified('agentStatuses');

    if (dedicatedAction && typeof dedicatedAction === 'object' && dedicatedAction.name) {
      const actName = String(dedicatedAction.name).trim().toUpperCase().replace(/\s+/g, '_');
      const existingActions = Array.isArray(session.allowedActions) ? [...session.allowedActions] : [];
      const filtered = existingActions.filter((a: any) => String(a?.name || '').toUpperCase() !== actName);
      filtered.push({
        name: actName,
        description: dedicatedAction.description || `Execute ${actName}`,
        allowedAgents: [newId],
        precondition: dedicatedAction.precondition,
        effects: dedicatedAction.effects || { set: {} },
        endsRun: Boolean(dedicatedAction.endsRun),
        epilogueTurns: Number(dedicatedAction.epilogueTurns ?? 0),
        oneShot: dedicatedAction.oneShot !== undefined ? Boolean(dedicatedAction.oneShot) : true,
        used: false,
      });
      session.allowedActions = filtered;
      session.markModified('allowedActions');
    }

    const io = req.app.get('io');
    const trimmedIntro = typeof introLine === 'string' ? introLine.trim() : '';
    if (trimmedIntro) {
      const maxExistingTurn = await RawTurn.findOne({ sessionId: req.params.id })
        .sort({ turnIndex: -1 })
        .select('turnIndex')
        .lean();
      const turnIndex = Math.max(session.currentTurn, maxExistingTurn ? maxExistingTurn.turnIndex + 1 : 0);

      const introTurn = await RawTurn.create({
        sessionId: req.params.id,
        turnIndex,
        sender: newId,
        recipient: 'both',
        message: trimmedIntro,
        turnType: 'dialogue',
        source: 'gemini',
        modelUsed: 'live-spawn',
        retrievedMemories: [],
        timestamp: new Date(),
      });

      session.currentTurn = Math.max(session.currentTurn + 1, turnIndex + 1);
      if (io) {
        io.to(req.params.id).emit('turn:complete', {
          _id: introTurn._id.toString(),
          sessionId: req.params.id,
          turnIndex,
          sender: newId,
          recipient: 'both',
          message: trimmedIntro,
          turnType: 'dialogue',
          source: 'gemini',
          modelUsed: 'live-spawn',
          retrievedMemories: [],
          timestamp: introTurn.timestamp,
        });
      }
    }

    await session.save();

    if (io) {
      io.to(req.params.id).emit('session:agentConfig', {
        sessionId: req.params.id,
        agentConfig: session.agentConfig,
        agentStatuses: session.agentStatuses,
      });
      if (dedicatedAction && dedicatedAction.name) {
        io.to(req.params.id).emit('session:worldState', {
          sessionId: req.params.id,
          worldState: session.worldState || {},
          agentStatuses: session.agentStatuses,
          consequenceLog: session.consequenceLog,
          allowedActions: session.allowedActions,
        });
      }
    }

    res.status(201).json({ success: true, agent: newAgent, session });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Clone exact setup into a brand-new fresh session (preserving initialSnapshot & World Lore embeddings)
sessionRouter.post('/:id/restart-fresh', async (req: Request, res: Response) => {
  try {
    const source = await DialecticSession.findById(req.params.id).lean();
    if (!source) {
      return res.status(404).json({ success: false, error: 'Source session not found' });
    }

    const snap = (source as any).initialSnapshot;
    const baseWorldState = snap?.worldState ?? source.worldState;
    const baseHiddenKeys = snap?.hiddenWorldKeys ?? source.hiddenWorldKeys;
    const baseStatuses =
      snap?.agentStatuses ??
      (source.agentStatuses
        ? Object.fromEntries(Object.keys(source.agentStatuses).map((k) => [k, 'active']))
        : { agent_a: 'active', agent_b: 'active' });
    const baseShockRules = (snap?.shockRules ?? source.shockRules ?? []).map((r: any) => ({
      ...r,
      fired: false,
    }));

    const freshSession = await DialecticSession.create({
      topic: source.topic,
      maxTurns: source.maxTurns,
      currentTurn: 0,
      deliberationTurnCount: 0,
      status: 'INITIALIZING',
      turnMode: source.turnMode || 'round_robin',
      phase: 'main',
      epilogueRemaining: 0,
      ...(baseWorldState ? { worldState: JSON.parse(JSON.stringify(baseWorldState)) } : {}),
      ...(Array.isArray(source.allowedActions) ? { allowedActions: source.allowedActions } : {}),
      ...(Array.isArray(baseHiddenKeys) ? { hiddenWorldKeys: [...baseHiddenKeys] } : {}),
      agentStatuses: baseStatuses,
      shockRules: baseShockRules,
      ...(Array.isArray(source.godInterventions) ? { godInterventions: source.godInterventions } : {}),
      ...(source.timeoutRule ? { timeoutRule: source.timeoutRule } : {}),
      ...(source.clockTick ? { clockTick: source.clockTick } : {}),
      whisperLog: [],
      consequenceLog: [],
      initialSnapshot: snap || {
        ...(baseWorldState ? { worldState: JSON.parse(JSON.stringify(baseWorldState)) } : {}),
        ...(Array.isArray(baseHiddenKeys) ? { hiddenWorldKeys: [...baseHiddenKeys] } : {}),
        agentStatuses: baseStatuses,
        shockRules: baseShockRules,
      },
      agentConfig: source.agentConfig,
      epistemicRules: source.epistemicRules || {},
      shockConfig: {
        ...(source.shockConfig || { enabled: false, everyNTurns: 4 }),
        shocksDelivered: 0,
      },
      promptMode: source.promptMode || 'guided',
      topology: source.topology || 'all_to_all',
      worldLoreMode: source.worldLoreMode || 'shared',
      worldLoreChunksCount: source.worldLoreChunksCount || 0,
      metrics: {
        avgConvergenceScore: 0,
        consecutiveHighScores: 0,
      },
    });

    const loreDocs = await AgentReflection.find({ sessionId: req.params.id, isLoreMemory: true }).lean();
    if (loreDocs.length > 0) {
      await AgentReflection.insertMany(
        loreDocs.map((doc) => ({
          sessionId: freshSession._id.toString(),
          agentId: doc.agentId,
          turnIndex: doc.turnIndex,
          insight: doc.insight,
          deltaStance: doc.deltaStance,
          convergenceScore: doc.convergenceScore,
          noveltyScore: doc.noveltyScore,
          rigorScore: doc.rigorScore,
          ruleCompliance: doc.ruleCompliance,
          axiomStatus: 'active',
          isLoreMemory: true,
          embedding: doc.embedding,
          createdAt: new Date(),
        }))
      );
    }

    res.status(201).json({ success: true, data: freshSession });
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
