import { Router, Request, Response } from 'express';
import { World, Belief, CouncilEvent } from '../models';
import { WorldEngine } from '../services/worldEngine';

export const worldRouter = Router();

worldRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const worlds = await World.find().sort({ createdAt: -1 }).limit(20).lean();
    res.json({ success: true, data: worlds });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

worldRouter.post('/', async (req: Request, res: Response) => {
  try {
    const { name, initialOrganisms, manifest } = req.body || {};
    const world = await WorldEngine.createWorld({ name, initialOrganisms, manifest });
    res.status(201).json({ success: true, data: WorldEngine.getSnapshot(world._id.toString()) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

worldRouter.get('/:id', async (req: Request, res: Response) => {
  const snap = WorldEngine.getSnapshot(req.params.id);
  if (!snap) {
    return res.status(404).json({ success: false, error: 'Live world not found in memory' });
  }
  res.json({ success: true, data: snap });
});

worldRouter.post('/:id/start', async (req: Request, res: Response) => {
  const snap = await WorldEngine.startWorld(req.params.id);
  if (!snap) return res.status(404).json({ success: false, error: 'World not found' });
  res.json({ success: true, data: snap });
});

worldRouter.post('/:id/pause', async (req: Request, res: Response) => {
  const snap = await WorldEngine.pauseWorld(req.params.id);
  if (!snap) return res.status(404).json({ success: false, error: 'World not found' });
  res.json({ success: true, data: snap });
});

worldRouter.post('/:id/step', async (req: Request, res: Response) => {
  const snap = await WorldEngine.stepOnce(req.params.id);
  if (!snap) return res.status(404).json({ success: false, error: 'World not found' });
  res.json({ success: true, data: snap });
});

worldRouter.post('/:id/shock', async (req: Request, res: Response) => {
  const { message = 'Sudden resource scarcity across sector.', effect } = req.body || {};
  const snap = await WorldEngine.injectShock(req.params.id, message, effect);
  if (!snap) return res.status(404).json({ success: false, error: 'World not found' });
  res.json({ success: true, data: snap });
});

worldRouter.get('/:id/organisms/:orgId/beliefs', async (req: Request, res: Response) => {
  try {
    const beliefs = await Belief.find({ worldId: req.params.id, organismId: req.params.orgId })
      .sort({ tickCreated: -1 })
      .select('-embedding')
      .limit(30)
      .lean();
    res.json({ success: true, data: beliefs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

worldRouter.get('/:id/councils', async (req: Request, res: Response) => {
  try {
    const councils = await CouncilEvent.find({ worldId: req.params.id })
      .sort({ startedAtTick: -1 })
      .limit(30)
      .lean();
    res.json({ success: true, data: councils });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

worldRouter.get('/:id/export', async (req: Request, res: Response) => {
  try {
    const worldId = req.params.id;
    const liveSnap = WorldEngine.getSnapshot(worldId);
    const dbWorld = await World.findById(worldId).lean();
    if (!liveSnap && !dbWorld) {
      return res.status(404).json({ success: false, error: 'World not found' });
    }

    const beliefs = await Belief.find({ worldId }).sort({ tickCreated: 1 }).select('-embedding').lean();
    const councils = await CouncilEvent.find({ worldId }).sort({ startedAtTick: 1 }).lean();
    const snapshot = liveSnap || dbWorld;

    let md = `# Synthetica World v2 Report: ${(snapshot as any).name}\n\n`;
    md += `- **World ID:** \`${worldId}\`\n`;
    md += `- **Status:** \`${(snapshot as any).status}\` | **Tick:** ${(snapshot as any).tick}\n`;
    md += `- **Seed:** ${(snapshot as any).manifest?.seed} | **Prompt Mode:** ${(snapshot as any).manifest?.promptMode} | **Signaling:** ${(snapshot as any).manifest?.signalingMode}\n\n`;

    if (liveSnap) {
      md += `## Summary Metrics\n\n`;
      md += `- Alive: ${liveSnap.summaryMetrics.aliveCount} | Born: ${liveSnap.summaryMetrics.totalBorn} | Died: ${liveSnap.summaryMetrics.totalDied}\n`;
      md += `- Mean Prediction Error (MAPE): ${liveSnap.summaryMetrics.meanPredictionError}\n`;
      md += `- Cooperation Events: ${liveSnap.summaryMetrics.cooperationEvents} | Active Beacons: ${liveSnap.beacons.length}\n\n`;

      md += `## Organisms & Outcome-Verified Trust\n\n`;
      for (const org of liveSnap.organisms) {
        md += `### ${org.name} (Gen ${org.generation} — ${org.status})\n`;
        md += `- Energy: ${org.vitals.energy.toFixed(1)}% | Health: ${org.vitals.health.toFixed(1)}% | Pos: (${org.position.x.toFixed(0)}, ${org.position.y.toFixed(0)})\n`;
        if (org.lastObservation) md += `- Last Observation: ${org.lastObservation}\n`;
        if (org.trustMap?.length) {
          md += `- Trust Edges:\n`;
          for (const t of org.trustMap) {
            const peer = liveSnap.organisms.find((o) => o.id === t.targetOrganismId);
            md += `  - ${peer?.name || t.targetOrganismId}: score=${t.score} (${t.verifiedHelpful}✓ / ${t.verifiedHarmful}✗)\n`;
          }
        }
        const orgBeliefs = beliefs.filter((b) => b.organismId === org.id);
        if (orgBeliefs.length) {
          md += `- Subjective Beliefs (${orgBeliefs.length}):\n`;
          for (const b of orgBeliefs) {
            md += `  - [${b.source} | conf=${b.confidence}] ${b.text}\n`;
          }
        }
        md += `\n`;
      }
    }

    if (councils.length) {
      md += `## Encounters & Shocks (${councils.length})\n\n`;
      for (const c of councils) {
        md += `### Tick ${c.startedAtTick} — ${c.type} (conv=${((c.metrics?.semanticConvergence || 0) * 100).toFixed(0)}%)\n`;
        for (const t of c.turns || []) {
          md += `- **${t.speakerId}**: ${t.message}\n`;
        }
        md += `\n`;
      }
    }

    res.json({
      success: true,
      data: {
        world: snapshot,
        beliefs,
        councils,
        markdown: md,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});
