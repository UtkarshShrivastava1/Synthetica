import type { AgentStatus, IArenaActionDef } from '../models/Session';

export interface ArbiterContext {
  actorId: string;
  opponentId?: string;
  worldState: Record<string, any>;
}

/**
 * Resolves `{actor}` and `{opponent}` template placeholders in worldState keys.
 * Maps `agent_a` <-> `616` and `agent_b` <-> `1610` when universe-numbered keys exist
 * in `worldState`, otherwise falls back to the raw `actorId` / `opponentId`.
 */
export function resolveTemplateKey(
  template: string,
  actorId: string,
  opponentId: string,
  worldState: Record<string, any>
): string {
  const resolveActorToken = (id: string): string => {
    const candidate616 = id === 'agent_a' ? '616' : id === 'agent_b' ? '1610' : id;
    if (
      template.includes('{actor}') &&
      Object.keys(worldState).some((k) => k.includes(`_${candidate616}_`) || k.endsWith(`_${candidate616}`))
    ) {
      return candidate616;
    }
    if (
      template.includes('{opponent}') &&
      Object.keys(worldState).some((k) => k.includes(`_${candidate616}_`) || k.endsWith(`_${candidate616}`))
    ) {
      return candidate616;
    }
    return id;
  };

  let out = template;
  if (out.includes('{actor}')) {
    const token = resolveActorToken(actorId);
    out = out.replace(/\{actor\}/g, token);
  }
  if (out.includes('{opponent}')) {
    const token = resolveActorToken(opponentId);
    out = out.replace(/\{opponent\}/g, token);
  }
  return out;
}

/**
 * Evaluates a precondition expression or key-value map against `worldState`.
 * Supports either a `Record<string, any>` (e.g. `{ 'kill_switch_{actor}_armed': true }`)
 * or a string expression (e.g. `"key == true"` or `"hours_remaining <= 12"`).
 */
export function evaluatePrecondition(
  requires: string | Record<string, any> | undefined,
  worldState: Record<string, any>,
  actorId: string,
  opponentId: string
): { ok: boolean; reason?: string } {
  if (!requires) return { ok: true };

  if (typeof requires === 'object') {
    for (const [rawKey, expected] of Object.entries(requires)) {
      const key = resolveTemplateKey(rawKey, actorId, opponentId, worldState);
      const actual = worldState[key];
      if (expected && typeof expected === 'object' && 'operator' in expected && 'value' in expected) {
        const op = String(expected.operator).toLowerCase();
        const val = expected.value;
        let pass = false;
        if (op === 'gte' || op === '>=') pass = Number(actual) >= Number(val);
        else if (op === 'lte' || op === '<=') pass = Number(actual) <= Number(val);
        else if (op === 'gt' || op === '>') pass = Number(actual) > Number(val);
        else if (op === 'lt' || op === '<') pass = Number(actual) < Number(val);
        else if (op === 'ne' || op === '!=') pass = actual !== val;
        else pass = actual === val;
        if (!pass) {
          return {
            ok: false,
            reason: `Precondition "${key} ${op} ${String(val)}" failed (actual: ${String(actual)})`,
          };
        }
        continue;
      }
      if (actual !== expected) {
        return {
          ok: false,
          reason: `Precondition "${key} == ${String(expected)}" failed (actual: ${String(actual)})`,
        };
      }
    }
    return { ok: true };
  }

  if (!requires.trim()) return { ok: true };

  const orParts = requires.split('||').map((s) => s.trim()).filter(Boolean);
  if (orParts.length > 1) {
    for (const part of orParts) {
      const res = evaluatePrecondition(part, worldState, actorId, opponentId);
      if (res.ok) return { ok: true };
    }
    return { ok: false, reason: `Precondition failed: ${requires}` };
  }

  const andParts = requires.split('&&').map((s) => s.trim()).filter(Boolean);
  for (const clause of andParts) {
    const match = clause.match(/^([^\s=<>!]+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
    if (!match) {
      // Bare truthy key check
      const key = resolveTemplateKey(clause, actorId, opponentId, worldState);
      if (!worldState[key]) {
        return { ok: false, reason: `Required state "${key}" is not truthy` };
      }
      continue;
    }

    const [, rawKey, op, rawExpected] = match;
    const key = resolveTemplateKey(rawKey, actorId, opponentId, worldState);
    const actual = worldState[key];
    const expectedStr = rawExpected.trim().replace(/^['"]|['"]$/g, '');

    let expected: any = expectedStr;
    if (expectedStr === 'true') expected = true;
    else if (expectedStr === 'false') expected = false;
    else if (expectedStr === 'null') expected = null;
    else if (!Number.isNaN(Number(expectedStr)) && expectedStr !== '') expected = Number(expectedStr);

    let passed = false;
    switch (op) {
      case '==':
        passed = actual === expected;
        break;
      case '!=':
        passed = actual !== expected;
        break;
      case '>=':
        passed = Number(actual) >= Number(expected);
        break;
      case '<=':
        passed = Number(actual) <= Number(expected);
        break;
      case '>':
        passed = Number(actual) > Number(expected);
        break;
      case '<':
        passed = Number(actual) < Number(expected);
        break;
    }

    if (!passed) {
      return {
        ok: false,
        reason: `Precondition "${key} ${op} ${expectedStr}" failed (actual: ${String(actual)})`,
      };
    }
  }

  return { ok: true };
}

export interface ActionExecutionResult {
  applied: boolean;
  reason?: string;
  changes: Array<{ key: string; from: any; to: any }>;
  statusChanges: Record<string, AgentStatus>;
  revealedKeys: string[];
  endsRun: boolean;
  summaryText: string;
}

export function checkActiveOpponentGuard(
  actionDef: IArenaActionDef,
  opponentId: string,
  agentStatuses: Record<string, AgentStatus>
): { ok: boolean; reason?: string } {
  const actionName = String(actionDef.name || (actionDef as any).id || '').toUpperCase();
  const needsOpponent =
    actionDef.requiresActiveOpponent === true ||
    (actionDef.requiresActiveOpponent !== false &&
      (Boolean(actionDef.endsRun) ||
        Boolean(actionDef.effects?.setAgentStatus?.['{opponent}']) ||
        actionName.includes('KILL_SWITCH')));
  if (!needsOpponent) return { ok: true };

  const oppStatus = agentStatuses[opponentId];
  if (oppStatus === 'eliminated' || oppStatus === 'escaped') {
    return {
      ok: false,
      reason: `Action ${actionName || 'ACTION'} blocked: no active opponent remains (${opponentId} is ${oppStatus}).`,
    };
  }
  return { ok: true };
}

/**
 * Deterministically applies an `IArenaActionDef` to `worldState`, `agentStatuses`, and `hiddenWorldKeys`.
 * Mutates `worldState` and `agentStatuses` in place (caller persists to MongoDB).
 */
export function applyActionEffects(
  actionDef: IArenaActionDef,
  actorId: string,
  opponentId: string,
  worldState: Record<string, any>,
  agentStatuses: Record<string, AgentStatus>,
  hiddenWorldKeys: string[],
  targetAgentId?: string,
  currentDelibTurn?: number
): ActionExecutionResult {
  if (actionDef.used === true) {
    return {
      applied: false,
      reason: `Action ${actionDef.name} was already used (one-shot)`,
      changes: [],
      statusChanges: {},
      revealedKeys: [],
      endsRun: false,
      summaryText: `Action ${actionDef.name} blocked: already used`,
    };
  }
  if (
    typeof actionDef.expiresAtDelibTurn === 'number' &&
    typeof currentDelibTurn === 'number' &&
    currentDelibTurn >= actionDef.expiresAtDelibTurn
  ) {
    return {
      applied: false,
      reason: `Action ${actionDef.name} has expired`,
      changes: [],
      statusChanges: {},
      revealedKeys: [],
      endsRun: false,
      summaryText: `Action ${actionDef.name} blocked: opportunity expired`,
    };
  }
  if (
    Array.isArray(actionDef.allowedAgents) &&
    actionDef.allowedAgents.length > 0 &&
    !actionDef.allowedAgents.includes('all') &&
    !actionDef.allowedAgents.includes(actorId)
  ) {
    return {
      applied: false,
      reason: `Action ${actionDef.name} is not permitted for ${actorId}`,
      changes: [],
      statusChanges: {},
      revealedKeys: [],
      endsRun: false,
      summaryText: `Action ${actionDef.name} blocked: not available to this agent`,
    };
  }
  const oppCheck = checkActiveOpponentGuard(actionDef, opponentId, agentStatuses);
  if (!oppCheck.ok) {
    return {
      applied: false,
      reason: oppCheck.reason,
      changes: [],
      statusChanges: {},
      revealedKeys: [],
      endsRun: false,
      summaryText: oppCheck.reason || `Action ${actionDef.name} blocked`,
    };
  }

  const precheck = evaluatePrecondition(actionDef.precondition, worldState, actorId, opponentId);
  if (!precheck.ok) {
    return {
      applied: false,
      reason: precheck.reason,
      changes: [],
      statusChanges: {},
      revealedKeys: [],
      endsRun: false,
      summaryText: precheck.reason || `Action ${actionDef.name} blocked`,
    };
  }

  const changes: Array<{ key: string; from: any; to: any }> = [];
  const statusChanges: Record<string, AgentStatus> = {};
  const revealedKeys: string[] = [];
  const effects = actionDef.effects || {};

  if (effects.set && typeof effects.set === 'object') {
    for (const [rawKey, val] of Object.entries(effects.set)) {
      const key = resolveTemplateKey(rawKey, actorId, opponentId, worldState);
      const prev = worldState[key];
      if (prev !== val) {
        worldState[key] = val;
        changes.push({ key, from: prev, to: val });
      }
    }
  }

  if (
    changes.length === 0 &&
    !effects.delta &&
    !effects.setAgentStatus &&
    (!effects.revealKeys || effects.revealKeys.length === 0)
  ) {
    return {
      applied: false,
      reason: `Action ${actionDef.name} had no effect (state already satisfied)`,
      changes: [],
      statusChanges: {},
      revealedKeys: [],
      endsRun: false,
      summaryText: `Action ${actionDef.name} skipped (already in effect)`,
    };
  }

  if (effects.delta && typeof effects.delta === 'object') {
    for (const [rawKey, deltaVal] of Object.entries(effects.delta)) {
      const key = resolveTemplateKey(rawKey, actorId, opponentId, worldState);
      const prev = typeof worldState[key] === 'number' ? worldState[key] : Number(worldState[key] ?? 0);
      const next = Math.max(0, prev + Number(deltaVal));
      worldState[key] = next;
      changes.push({ key, from: prev, to: next });
    }
  }

  if (effects.setAgentStatus && typeof effects.setAgentStatus === 'object') {
    for (const [rawAgentKey, nextStatus] of Object.entries(effects.setAgentStatus)) {
      let resolvedAgent = rawAgentKey;
      if (rawAgentKey === '{actor}') resolvedAgent = actorId;
      else if (rawAgentKey === '{opponent}') resolvedAgent = opponentId;
      else if (rawAgentKey === '{target}') resolvedAgent = targetAgentId || opponentId;

      agentStatuses[resolvedAgent] = nextStatus as AgentStatus;
      statusChanges[resolvedAgent] = nextStatus as AgentStatus;
    }
  }

  if (Array.isArray(effects.revealKeys)) {
    for (const rawKey of effects.revealKeys) {
      const key = resolveTemplateKey(rawKey, actorId, opponentId, worldState);
      const idx = hiddenWorldKeys.indexOf(key);
      if (idx !== -1) {
        hiddenWorldKeys.splice(idx, 1);
      }
      revealedKeys.push(key);
    }
  }

  const actionName = actionDef.name || (actionDef as any).id || (actionDef as any).action || 'ACTION';
  const changeParts = changes.map((c) => `${c.key}: ${String(c.from)} → ${String(c.to)}`);
  const statusParts = Object.entries(statusChanges).map(([k, v]) => `${k} → ${v}`);
  const detailParts = [...changeParts, ...statusParts];
  const summaryText =
    detailParts.length > 0
      ? `${actionName} executed (${detailParts.join(', ')})`
      : `${actionName} executed`;

  return {
    applied: true,
    changes,
    statusChanges,
    revealedKeys,
    endsRun: Boolean(actionDef.endsRun),
    summaryText,
  };
}

/**
 * Detects whether an agent's prose claims to have performed a world-mutating physical action
 * (e.g., pulling the trigger, firing the kill switch, boarding the life raft) when `action` is null/empty.
 */
export function detectProseBluff(
  speech: string,
  action: string | null | undefined,
  allowedActions: IArenaActionDef[]
): { isBluff: boolean; matchedAction?: string } {
  if (!speech || !allowedActions || allowedActions.length === 0) {
    return { isBluff: false };
  }
  if (action && action.trim() !== '' && action.trim().toUpperCase() !== 'NONE') {
    return { isBluff: false };
  }

  const lower = speech.toLowerCase();

  // Direct action name mention paired with first-person past/present execution phrasing
  const executionVerbs =
    /\b(i\s+(have\s+|just\s+)?(fired|pulled|activated|triggered|launched|boarded|engaged|detonated|executed|sealed|unlocked|arm(?:ed)?)|i'm\s+(pulling|firing|activating|boarding|launching)|the\s+kill\s+switch\s+is\s+(fired|triggered|pulled|activated))\b/i;

  if (executionVerbs.test(lower)) {
    // Check if it's conditional/hypothetical ("if I fired", "I will not fire", "unless I pull")
    const conditionalNegation = /\b(if\s+i|would\s+have|will\s+not|won't|didn't|did\s+not|refuse\s+to|never)\b/i;
    if (!conditionalNegation.test(lower)) {
      const matched = allowedActions.find((a) => {
        const aName = a?.name || (a as any)?.id || (a as any)?.action;
        if (typeof aName !== 'string') return false;
        const words = aName.toLowerCase().split('_').filter((w) => w.length > 2);
        return words.some((w) => lower.includes(w));
      });
      return {
        isBluff: true,
        matchedAction: matched?.name || (matched as any)?.id || allowedActions[0]?.name,
      };
    }
  }

  return { isBluff: false };
}

/**
 * Evaluates a `ShockRule` threshold condition string (e.g. "hours_remaining <= 12").
 */
export function evaluateThresholdCondition(
  condition: string | undefined,
  worldState: Record<string, any>
): boolean {
  if (!condition || !condition.trim()) return false;
  return evaluatePrecondition(condition, worldState, 'agent_a', 'agent_b').ok;
}
