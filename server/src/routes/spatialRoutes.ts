import { Router, Request, Response } from 'express';
import { AiWorkerClient } from '../services/aiWorkerClient';
import { DialecticSession, RawTurn } from '../models';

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

/**
 * POST /api/spatial/interact
 * Submits two encountering organisms' context to Gemini
 * Returns speech utterances, transferred axioms, and persists whole conversation to DB
 */
spatialRouter.post('/interact', async (req: Request, res: Response) => {
  try {
    const { sessionId, speaker, listener, distance, shared_entities, recent_dialogue } = req.body;

    if (!speaker || !listener) {
      return res.status(400).json({
        success: false,
        error: 'Missing required speaker or listener context',
      });
    }

    // Call AI Worker for emergent inter-organism communication
    const interactionResult = await AiWorkerClient.spatialInteract({
      speaker,
      listener,
      distance: Number(distance) || 100,
      shared_entities: shared_entities || [],
      recent_dialogue: recent_dialogue || [],
    });

    const recordedTurns: any[] = [];

    // If an active session is provided, permanently record the exchange in MongoDB
    if (sessionId) {
      try {
        const session = await DialecticSession.findById(sessionId);
        if (session) {
          const currentTurn = session.currentTurn || 0;

          // 1. Speaker utterance
          const speakerTurn = await RawTurn.create({
            sessionId,
            turnIndex: currentTurn + 1,
            sender: speaker.id === 'Observer-Beta' ? 'agent_b' : 'agent_a',
            recipient: listener.id === 'Observer-Beta' ? 'agent_b' : 'agent_a',
            message: `[Spatial Encounter @ (${Math.round(speaker.position.x)}, ${Math.round(speaker.position.y)})] ${speaker.name} to ${listener.name}: "${interactionResult.speaker_message}"`,
            retrievedMemories: interactionResult.transferred_axioms.map((ax: string) => ({
              reflectionId: `ax-${Date.now()}`,
              insight: ax,
              similarityScore: interactionResult.synergy_score || 0.85,
            })),
            timestamp: new Date(),
          });

          // 2. Listener response
          const listenerTurn = await RawTurn.create({
            sessionId,
            turnIndex: currentTurn + 2,
            sender: listener.id === 'Observer-Beta' ? 'agent_b' : 'agent_a',
            recipient: speaker.id === 'Observer-Beta' ? 'agent_b' : 'agent_a',
            message: `[Spatial Response @ (${Math.round(listener.position.x)}, ${Math.round(listener.position.y)})] ${listener.name} to ${speaker.name}: "${interactionResult.listener_response}"`,
            retrievedMemories: [
              {
                reflectionId: `insight-${Date.now()}`,
                insight: interactionResult.shared_insight,
                similarityScore: interactionResult.synergy_score || 0.85,
              },
            ],
            timestamp: new Date(),
          });

          // Update session turn counter
          session.currentTurn = currentTurn + 2;
          await session.save();

          recordedTurns.push(speakerTurn, listenerTurn);
        }
      } catch (dbErr: any) {
        console.warn('[SpatialRoutes] Failed to record turns to MongoDB:', dbErr.message);
      }
    }

    res.json({
      success: true,
      data: {
        ...interactionResult,
        recordedTurns,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error('[SpatialRoutes] interact error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message || 'Spatial interaction failed',
    });
  }
});

/**
 * GET /api/spatial/history/:sessionId
 * Retrieves all spatial dialogue turns recorded for a session
 */
spatialRouter.get('/history/:sessionId', async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.params;
    const turns = await RawTurn.find({
      sessionId,
      message: { $regex: /\[Spatial/ },
    })
      .sort({ turnIndex: 1 })
      .lean();

    res.json({
      success: true,
      count: turns.length,
      data: turns,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch spatial history',
    });
  }
});

