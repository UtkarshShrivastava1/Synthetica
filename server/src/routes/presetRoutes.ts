import { Router, Request, Response } from 'express';
import { ScenarioPreset } from '../models';

export const presetRouter = Router();

// GET /api/presets - List all saved custom scenario presets
presetRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const presets = await ScenarioPreset.find().sort({ createdAt: -1 }).lean();
    res.json({ presets });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/presets - Save a new custom scenario preset snapshot
presetRouter.post('/', async (req: Request, res: Response) => {
  try {
    const { title, config } = req.body;
    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Preset title is required' });
    }
    if (!config || typeof config !== 'object') {
      return res.status(400).json({ error: 'Preset config snapshot is required' });
    }

    const preset = await ScenarioPreset.create({
      title: title.trim(),
      config: { ...config, title: title.trim() },
    });

    res.status(201).json({ preset });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/presets/:id - Update/overwrite an existing custom scenario preset
presetRouter.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { title, config } = req.body;
    if (!config || typeof config !== 'object') {
      return res.status(400).json({ error: 'Preset config snapshot is required' });
    }
    const cleanTitle =
      typeof title === 'string' && title.trim()
        ? title.trim()
        : typeof config.title === 'string' && config.title.trim()
          ? config.title.trim()
          : undefined;

    const updated = await ScenarioPreset.findByIdAndUpdate(
      id,
      {
        $set: {
          ...(cleanTitle ? { title: cleanTitle } : {}),
          config: { ...config, ...(cleanTitle ? { title: cleanTitle } : {}) },
        },
      },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ error: 'Preset not found' });
    }
    res.json({ preset: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/presets/:id - Delete a saved custom scenario preset
presetRouter.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const deleted = await ScenarioPreset.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Preset not found' });
    }
    res.json({ success: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
