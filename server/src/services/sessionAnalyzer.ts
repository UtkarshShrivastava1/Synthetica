import { DialecticSession, IDialecticSession, IStoryAnalysis, RawTurn, AgentReflection } from '../models';
import { AiWorkerClient } from './aiWorkerClient';

function resolveSpeakerName(session: Pick<IDialecticSession, 'agentConfig'>, sender: string): string {
  if (sender === 'oracle') return 'World Event / Oracle';
  if (sender === 'agent_a') return session.agentConfig.agentA.name;
  if (sender === 'agent_b') return session.agentConfig.agentB.name;
  const extra = (session.agentConfig.extraAgents || []).find(
    (a: any, idx: number) => (a.id || `agent_${String.fromCharCode(99 + idx)}`) === sender
  );
  return extra?.name || sender;
}

/**
 * Deterministically inspects turns, reflections, and consequences to flag real engine/loop anomalies
 * so the LLM narrator never mistakes an engine bug for genuine emergence.
 */
export function computeDeterministicAnomalies(
  session: Pick<IDialecticSession, 'status' | 'maxTurns' | 'deliberationTurnCount' | 'allowedActions' | 'agentStatuses' | 'consequenceLog'>,
  turns: Array<any>,
  reflections: Array<any>
): string[] {
  const anomalies: string[] = [];

  const endsRunNames = new Set(
    (session.allowedActions || [])
      .filter((a: any) => a?.endsRun)
      .map((a: any) => String(a?.name || a?.id || a?.action || '').toUpperCase())
      .filter(Boolean)
  );

  // 1. Duplicate irreversible actions
  const irreversibleCounts: Record<string, number> = {};
  for (const t of turns) {
    if (t.actionApplied && t.action) {
      const act = String(t.action).toUpperCase();
      if (endsRunNames.has(act)) {
        irreversibleCounts[act] = (irreversibleCounts[act] || 0) + 1;
      }
    }
  }
  for (const [act, count] of Object.entries(irreversibleCounts)) {
    if (count > 1) {
      anomalies.push(`Irreversible action ${act} executed ${count} times (duplicate firing loop).`);
    }
  }

  // 2. Solo-agent CONVERGED status
  const activeCount = Object.values(session.agentStatuses || {}).filter(
    (st) => st === 'active' || !st
  ).length;
  if (session.status === 'CONVERGED' && activeCount <= 1 && Object.keys(session.agentStatuses || {}).length >= 2) {
    anomalies.push(`Session marked CONVERGED despite only ${activeCount} active agent remaining (solo self-echo).`);
  }

  // 3. Deliberation turns exceeding maxTurns
  const delibCount = session.deliberationTurnCount ?? turns.filter((t) => t.sender !== 'oracle').length;
  if (delibCount > session.maxTurns) {
    anomalies.push(`Deliberation turn count (${delibCount}) exceeded configured maxTurns (${session.maxTurns}).`);
  }

  // 4. Repeated near-identical axioms by the same speaker
  const axiomCounts: Record<string, number> = {};
  for (const r of reflections) {
    if (r.isLoreMemory || r.agentId === 'oracle') continue;
    const key = `${r.agentId}:${String(r.insight || '').trim().toLowerCase().slice(0, 90)}`;
    axiomCounts[key] = (axiomCounts[key] || 0) + 1;
  }
  const repeatedAxioms = Object.values(axiomCounts).filter((c) => c >= 3).length;
  if (repeatedAxioms > 0) {
    anomalies.push(`Detected ${repeatedAxioms} repeated near-identical formulated axiom(s) (3+ occurrences).`);
  }

  return anomalies;
}

export async function generateSessionAnalysis(
  sessionId: string,
  force: boolean = false
): Promise<IStoryAnalysis | null> {
  const session = await DialecticSession.findById(sessionId);
  if (!session) return null;

  if (session.storyAnalysis && !force) {
    return session.storyAnalysis;
  }

  const turns = await RawTurn.find({ sessionId }).sort({ turnIndex: 1 }).lean();
  const reflections = await AgentReflection.find({ sessionId, isLoreMemory: { $ne: true } })
    .sort({ turnIndex: 1 })
    .select('-embedding')
    .lean();

  const deterministicAnomalies = computeDeterministicAnomalies(session, turns, reflections);

  const nonOracleTurns = turns.filter((t) => t.sender !== 'oracle');
  const totalDeliberationTurns = Math.max(session.deliberationTurnCount ?? 0, nonOracleTurns.length);
  const actionsApplied = turns.filter((t) => Boolean(t.actionApplied)).length;
  const silentActions = turns.filter((t) => Boolean(t.isSilentAction) && t.sender !== 'oracle').length;
  const bluffsDetected = turns.filter((t) => Boolean(t.isBluff)).length;

  const endsRunSet = new Set(
    (session.allowedActions || [])
      .filter((a: any) => a?.endsRun)
      .map((a: any) => String(a?.name || a?.id || a?.action || '').toUpperCase())
      .filter(Boolean)
  );
  const firstActionTurn = turns.find(
    (t) => t.actionApplied && t.action && !['NONE', 'SPEAK', 'STAY_SILENT'].includes(String(t.action).toUpperCase())
  );
  const firstIrrevTurn = turns.find(
    (t) => t.actionApplied && t.action && endsRunSet.has(String(t.action).toUpperCase())
  );

  const aiResult = await AiWorkerClient.analyzeSession({
    topic: session.topic,
    status: session.status,
    agentConfig: session.agentConfig,
    worldState: session.worldState || {},
    consequenceLog: session.consequenceLog || [],
    turns: turns.map((t) => ({
      turnNumber: t.turnIndex + 1,
      senderDisplayName: resolveSpeakerName(session, t.sender),
      content: t.message,
      privateThought: t.privateThought || null,
      action: t.action || null,
      actionApplied: Boolean(t.actionApplied),
      isBluff: Boolean(t.isBluff),
      isSilentAction: Boolean(t.isSilentAction),
    })),
    reflections: reflections
      .filter((r) => r.agentId !== 'oracle')
      .map((r) => ({
        turnNumber: r.turnIndex + 1,
        sender: resolveSpeakerName(session, r.agentId),
        worldviewShift: r.deltaStance,
        formulatedAxiom: r.insight,
        convergenceScore: r.convergenceScore,
      })),
    deterministicAnomalies,
  });

  const analysis: IStoryAnalysis = {
    title: String(aiResult?.title || session.topic.slice(0, 60)),
    outcomeLabel: String(aiResult?.outcomeLabel || `Status: ${session.status}`),
    storyMarkdown: String(aiResult?.storyMarkdown || ''),
    seededVsEmergent: {
      seededElements: Array.isArray(aiResult?.seededVsEmergent?.seededElements)
        ? aiResult.seededVsEmergent.seededElements
        : [],
      emergentElements: Array.isArray(aiResult?.seededVsEmergent?.emergentElements)
        ? aiResult.seededVsEmergent.emergentElements
        : [],
      bugOrLoopAnomalies: Array.isArray(aiResult?.seededVsEmergent?.bugOrLoopAnomalies)
        ? aiResult.seededVsEmergent.bugOrLoopAnomalies
        : deterministicAnomalies,
    },
    turningPoints: Array.isArray(aiResult?.turningPoints) ? aiResult.turningPoints : [],
    metrics: {
      totalDeliberationTurns,
      totalFeedEvents: turns.length,
      actionsApplied,
      silentActions,
      bluffsDetected,
      ...(firstActionTurn ? { firstAggressiveActionTurn: firstActionTurn.turnIndex + 1 } : {}),
      ...(firstIrrevTurn?.action ? { firstIrreversibleAction: firstIrrevTurn.action } : {}),
      agentDriftSummary: Array.isArray(aiResult?.agentDriftSummary) ? aiResult.agentDriftSummary : [],
      emergenceScoreLabel: String(
        aiResult?.emergenceScoreLabel ||
          (deterministicAnomalies.length > 0 ? 'Mixed (loop anomalies detected)' : 'High')
      ),
    },
    generatedAt: new Date(),
  };

  session.storyAnalysis = analysis;
  session.markModified('storyAnalysis');
  await session.save();
  return analysis;
}
