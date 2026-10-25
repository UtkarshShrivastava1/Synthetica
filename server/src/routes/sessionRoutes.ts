import { Router, Request, Response } from 'express';
import { DialecticSession, RawTurn, AgentReflection } from '../models';
import { AiWorkerClient } from '../services/aiWorkerClient';

export const sessionRouter = Router();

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
    const { topic, maxTurns = 12, agentConfig } = req.body;

    if (!topic || !agentConfig?.agentA || !agentConfig?.agentB) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: topic, agentConfig.agentA, agentConfig.agentB',
      });
    }

    const session = await DialecticSession.create({
      topic,
      maxTurns: Number(maxTurns) || 12,
      currentTurn: 0,
      status: 'INITIALIZING',
      agentConfig: {
        agentA: {
          name: agentConfig.agentA.name || 'Agent A (Monolith)',
          corePremise: agentConfig.agentA.corePremise,
          colorTheme: agentConfig.agentA.colorTheme || '#6366F1',
        },
        agentB: {
          name: agentConfig.agentB.name || 'Agent B (Microservices)',
          corePremise: agentConfig.agentB.corePremise,
          colorTheme: agentConfig.agentB.colorTheme || '#F59E0B',
        },
      },
      metrics: {
        avgConvergenceScore: 0,
        consecutiveHighScores: 0,
      },
    });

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

    // Generate formatted Markdown transcript
    let markdown = `# Synthetica Research Report: ${session.topic}\n\n`;
    markdown += `**Session ID:** \`${session._id}\`  \n`;
    markdown += `**Status:** \`${session.status}\` | **Total Turns:** ${turns.length} / ${session.maxTurns}  \n`;
    markdown += `**Average Convergence:** ${(session.metrics.avgConvergenceScore * 100).toFixed(1)}%  \n`;
    markdown += `**Generated:** ${new Date().toISOString()}\n\n`;

    markdown += `## Agents Configuration\n\n`;
    markdown += `- **Agent A (${session.agentConfig.agentA.name}):** ${session.agentConfig.agentA.corePremise}\n`;
    markdown += `- **Agent B (${session.agentConfig.agentB.name}):** ${session.agentConfig.agentB.corePremise}\n\n`;

    markdown += `---\n\n## Dialogue Transcript\n\n`;
    turns.forEach((t) => {
      const isAgentA = t.sender === 'agent_a';
      const name = isAgentA ? session.agentConfig.agentA.name : session.agentConfig.agentB.name;
      markdown += `### Turn #${t.turnIndex + 1} — ${name}\n\n`;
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

    const isAgentA = agentId === 'agent_a';
    const agentConfig = isAgentA ? session.agentConfig.agentA : session.agentConfig.agentB;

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
          insight: r.insight,
          deltaStance: r.deltaStance,
          convergenceScore: r.convergenceScore,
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
