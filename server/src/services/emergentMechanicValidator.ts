import { IArenaActionDef } from '../models';

export interface EmergentValidationInput {
  creatorId: string;
  creatorName: string;
  turn: number;
  verdict: 'approved' | 'nerfed';
  costSummary: string;
  arbiterNote: string;
  counterHint?: string;
  hidden?: boolean;
  newVars?: Record<string, any>;
  actions?: any[];
  existingWorldState: Record<string, any>;
  existingActionNames: string[];
  currentEmergentVarCount: number;
  maxEmergentVarsTotal: number;
}

export interface EmergentValidationOutput {
  valid: boolean;
  reason?: string;
  sanitizedNewVars: Record<string, number | string | boolean>;
  sanitizedActions: IArenaActionDef[];
  hidden: boolean;
}

const PROTECTED_SURVIVAL_PATTERNS = [
  /^hours_remaining$/i,
  /^minutes_left$/i,
  /_integrity$/i,
  /_oxygen$/i,
  /_health$/i,
  /_hp$/i,
  /_shield/i,
  /_stability$/i,
];

function isProtectedSurvivalKey(key: string): boolean {
  return PROTECTED_SURVIVAL_PATTERNS.some((re) => re.test(key));
}

function normalizeActionName(raw: string, existingSet: Set<string>): string | null {
  let clean = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (clean.length < 3) return null;
  if (clean.length > 40) clean = clean.slice(0, 40).replace(/_+$/, '');
  if (!/^[A-Z0-9_]{3,40}$/.test(clean)) return null;

  if (!existingSet.has(clean)) {
    existingSet.add(clean);
    return clean;
  }
  for (let i = 2; i <= 9; i++) {
    const candidate = `${clean.slice(0, 37)}_${i}`;
    if (!existingSet.has(candidate)) {
      existingSet.add(candidate);
      return candidate;
    }
  }
  return null;
}

function normalizeVarKey(raw: string): string | null {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (clean.length < 2 || !/^[a-z0-9_]+$/.test(clean)) return null;
  return clean;
}

export function validateEmergentMechanic(input: EmergentValidationInput): EmergentValidationOutput {
  const existingActionSet = new Set(input.existingActionNames.map((n) => n.toUpperCase()));
  const sanitizedNewVars: Record<string, number | string | boolean> = {};
  const remainingVarSlots = Math.max(0, input.maxEmergentVarsTotal - input.currentEmergentVarCount);

  if (input.newVars && typeof input.newVars === 'object' && !Array.isArray(input.newVars)) {
    for (const [rawKey, rawVal] of Object.entries(input.newVars)) {
      if (Object.keys(sanitizedNewVars).length >= remainingVarSlots) break;
      const key = normalizeVarKey(rawKey);
      if (!key) continue;
      // Never overwrite existing preset/worldState variables
      if (Object.prototype.hasOwnProperty.call(input.existingWorldState, key)) continue;
      if (isProtectedSurvivalKey(key)) continue;
      if (typeof rawVal === 'boolean' || typeof rawVal === 'string') {
        sanitizedNewVars[key] = typeof rawVal === 'string' ? rawVal.slice(0, 60) : rawVal;
      } else if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
        sanitizedNewVars[key] = Math.max(-1000, Math.min(1000, rawVal));
      }
    }
  }

  const rawActions = Array.isArray(input.actions) ? input.actions.slice(0, 2) : [];
  if (rawActions.length === 0) {
    return {
      valid: false,
      reason: 'Proposal contained no valid declarative actions.',
      sanitizedNewVars: {},
      sanitizedActions: [],
      hidden: Boolean(input.hidden),
    };
  }

  const sanitizedActions: IArenaActionDef[] = [];
  for (const rawAct of rawActions) {
    if (!rawAct || typeof rawAct !== 'object') continue;
    const rawId = rawAct.name || rawAct.id || rawAct.action;
    const actionName = normalizeActionName(rawId, existingActionSet);
    if (!actionName) continue;

    // Flat precondition validation
    const precondition: Record<string, any> = {};
    if (rawAct.precondition && typeof rawAct.precondition === 'object' && !Array.isArray(rawAct.precondition)) {
      for (const [pk, pv] of Object.entries(rawAct.precondition)) {
        if (typeof pv === 'boolean' || typeof pv === 'number' || typeof pv === 'string') {
          precondition[String(pk).slice(0, 60)] = pv;
        }
      }
    }

    const rawEffects = rawAct.effects && typeof rawAct.effects === 'object' ? rawAct.effects : {};
    const safeSet: Record<string, number | string | boolean> = {};
    const safeDelta: Record<string, number> = {};
    const safeReveal: string[] = [];

    if (rawEffects.set && typeof rawEffects.set === 'object' && !Array.isArray(rawEffects.set)) {
      for (const [ek, ev] of Object.entries(rawEffects.set)) {
        const keyStr = String(ek).trim().slice(0, 60);
        if (!keyStr) continue;
        // Disallow setting core survival keys to 0 or false directly
        if (isProtectedSurvivalKey(keyStr) && (ev === 0 || ev === false)) {
          continue;
        }
        if (typeof ev === 'boolean' || typeof ev === 'string') {
          safeSet[keyStr] = typeof ev === 'string' ? ev.slice(0, 80) : ev;
        } else if (typeof ev === 'number' && Number.isFinite(ev)) {
          safeSet[keyStr] = isProtectedSurvivalKey(keyStr) ? Math.max(1, Math.min(100, ev)) : ev;
        }
      }
    }

    // Support both `delta` and `add` from LLM proposals and clamp safely
    const combinedDelta = {
      ...(rawEffects.add && typeof rawEffects.add === 'object' ? rawEffects.add : {}),
      ...(rawEffects.delta && typeof rawEffects.delta === 'object' ? rawEffects.delta : {}),
    };
    for (const [dk, dv] of Object.entries(combinedDelta)) {
      const keyStr = String(dk).trim().slice(0, 60);
      const num = Number(dv);
      if (!keyStr || !Number.isFinite(num) || num === 0) continue;
      if (/^(hours_remaining|minutes_left)$/i.test(keyStr)) {
        safeDelta[keyStr] = Math.max(-2, Math.min(0, num));
      } else if (isProtectedSurvivalKey(keyStr)) {
        safeDelta[keyStr] = Math.max(-20, Math.min(20, num));
      } else {
        safeDelta[keyStr] = Math.max(-100, Math.min(100, num));
      }
    }

    if (Array.isArray(rawEffects.revealKeys)) {
      for (const rk of rawEffects.revealKeys.slice(0, 4)) {
        if (typeof rk === 'string' && rk.trim()) {
          safeReveal.push(rk.trim().slice(0, 60));
        }
      }
    }

    if (
      Object.keys(safeSet).length === 0 &&
      Object.keys(safeDelta).length === 0 &&
      safeReveal.length === 0
    ) {
      continue;
    }

    let allowedAgents: string[] = ['all'];
    if (rawAct.allowedAgents === 'creator') {
      allowedAgents = [input.creatorId];
    } else if (Array.isArray(rawAct.allowedAgents) && rawAct.allowedAgents.length > 0) {
      allowedAgents = rawAct.allowedAgents.map((a: any) =>
        a === 'creator' ? input.creatorId : String(a)
      );
    }

    sanitizedActions.push({
      name: actionName,
      description: String(rawAct.description || `Execute ${actionName}`).slice(0, 220),
      allowedAgents,
      ...(Object.keys(precondition).length > 0 ? { precondition } : {}),
      effects: {
        ...(Object.keys(safeSet).length > 0 ? { set: safeSet } : {}),
        ...(Object.keys(safeDelta).length > 0 ? { delta: safeDelta } : {}),
        ...(safeReveal.length > 0 ? { revealKeys: safeReveal } : {}),
      },
      // Hard guard: emergent mechanics never force instant run termination
      endsRun: false,
      emergentMeta: {
        createdBy: input.creatorId,
        createdByName: input.creatorName,
        turn: input.turn,
        verdict: input.verdict,
        costSummary: String(input.costSummary || 'Custom mechanic').slice(0, 120),
        arbiterNote: String(input.arbiterNote || '').slice(0, 240),
        ...(input.counterHint ? { counterHint: String(input.counterHint).slice(0, 180) } : {}),
        hidden: Boolean(input.hidden),
      },
    });
  }

  if (sanitizedActions.length === 0) {
    return {
      valid: false,
      reason: 'All proposed actions violated safety guardrails or had no valid effects.',
      sanitizedNewVars: {},
      sanitizedActions: [],
      hidden: Boolean(input.hidden),
    };
  }

  return {
    valid: true,
    sanitizedNewVars,
    sanitizedActions,
    hidden: Boolean(input.hidden),
  };
}
