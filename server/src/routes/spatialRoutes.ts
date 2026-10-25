import { Router, Request, Response } from 'express';
import { AiWorkerClient } from '../services/aiWorkerClient';

export const spatialRouter = Router();

/**
 * POST /api/spatial/reflect
 * Submits agent's spatial state & perceived objects in FOV to Gemini
 * Returns inner monologue, newly extracted physical axiom, state adjustments, and action intent
 */
spatialRouter.post('/reflect', async (req: Request, res: Response) => {
  try {
    const { agent_id, core_premise, position, perceived_objects, internal_state, recent_axioms } = req.body;

    const result = await AiWorkerClient.spatialReflect({
      agent_id: agent_id || 'Observer-A',
      core_premise: core_premise || 'Primitive Foundational Awakening Instinct',
      position: position || { x: 0, y: 0 },
      perceived_objects: perceived_objects || [],
      internal_state: internal_state || { curiosity: 0.8, fear: 0.1, stability: 0.9 },
      recent_axioms: recent_axioms || [],
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error('[SpatialRoutes] reflect error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message || 'Spatial reflection failed',
    });
  }
});
