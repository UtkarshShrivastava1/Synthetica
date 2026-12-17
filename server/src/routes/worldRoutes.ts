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
