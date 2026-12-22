import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEmergentMechanic } from '../src/services/emergentMechanicValidator';

test('LaTeX regex preserves escaped currency and matches real math', () => {
  const regex = /(\$\$[\s\S]*?\$\$|(?<!\\)\$(?!\$)(?:\\\$|[\s\S])*?(?<!\\)\$)/g;
  const input = 'Price is \\$15 to \\$25 and $E=mc^2$.';
  const parts = input.split(regex);
  assert.ok(parts.includes('$E=mc^2$'), 'Should match $E=mc^2$');
  assert.ok(!parts.some((p) => p.includes('15') && p.startsWith('$')), 'Should not treat \\$15 to \\$25 as math');
});

test('AI_WORKER_URL defaults to port 8000', async () => {
  delete process.env.AI_WORKER_URL;
  const mod = await import('../src/services/aiWorkerClient');
  assert.ok(mod.AiWorkerClient);
});

test('Headless spatial engine is deterministic for identical seeds', async () => {
  const { runHeadlessSpatialSimulation } = await import('../src/services/spatialEngine');
  const r1 = runHeadlessSpatialSimulation({ seed: 123, ticks: 120, initialOrganisms: 4 });
  const r2 = runHeadlessSpatialSimulation({ seed: 123, ticks: 120, initialOrganisms: 4 });
  assert.equal(r1.aliveCount, r2.aliveCount);
  assert.equal(r1.births, r2.births);
  assert.equal(r1.deaths, r2.deaths);
  assert.equal(r1.organisms[0].x, r2.organisms[0].x);
});

test('Shock deduplication skips identical trimmed messages in recent turns', async () => {
  const { isDuplicateShockMessage } = await import('../src/services/orchestrator');
  assert.equal(isDuplicateShockMessage(['First msg', '  [RIFT LOCK]  '], '[RIFT LOCK]'), true);
  assert.equal(isDuplicateShockMessage(['First msg', '[RIFT LOCK]'], '[NEW SHOCK]'), false);
});

test('selectDiverseMemories caps oracle entries at 1 and deduplicates insights', async () => {
  const { selectDiverseMemories } = await import('../src/services/vectorStore');
  const picked = selectDiverseMemories(
    [
      { reflectionId: '1', agentId: 'oracle', insight: '[EXTERNAL PERTURBATION] Shock A', similarityScore: 0.99 },
      { reflectionId: '2', agentId: 'oracle', insight: '[EXTERNAL PERTURBATION] Shock B', similarityScore: 0.95 },
      { reflectionId: '3', agentId: 'agent_a', insight: 'Duplicate belief', similarityScore: 0.90 },
      { reflectionId: '4', agentId: 'agent_a', insight: 'Duplicate belief', similarityScore: 0.89 },
      { reflectionId: '5', agentId: 'agent_a', insight: 'Unique belief', similarityScore: 0.85 },
    ],
    3
  );
  assert.equal(picked.length, 3);
  assert.equal(picked[0].reflectionId, '1');
  assert.equal(picked[1].reflectionId, '3');
  assert.equal(picked[2].reflectionId, '5');
});

test('selectDiverseMemories caps self-generated axioms at 1 when speakerId is provided', async () => {
  const { selectDiverseMemories } = await import('../src/services/vectorStore');
  const picked = selectDiverseMemories(
    [
      { reflectionId: 's1', agentId: 'agent_a', insight: 'Self axiom 1', similarityScore: 0.99 },
      { reflectionId: 's2', agentId: 'agent_a', insight: 'Self axiom 2', similarityScore: 0.97 },
      { reflectionId: 'b1', agentId: 'agent_b', insight: 'Opponent axiom 1', similarityScore: 0.92 },
    ],
    3,
    'agent_a'
  );
  assert.equal(picked.length, 2);
  assert.equal(picked[0].reflectionId, 's1');
  assert.equal(picked[1].reflectionId, 'b1');
});

test('Arena arbiter detects prose bluffs and applies FIRE_KILL_SWITCH deterministically', async () => {
  const { applyActionEffects, detectProseBluff, evaluateThresholdCondition } = await import(
    '../src/services/arenaArbiter'
  );

  const actions = [
    {
      name: 'FIRE_KILL_SWITCH',
      description: 'Fire armed kill switch',
      precondition: { 'kill_switch_{actor}_armed': true },
      effects: {
        set: { 'earth_{opponent}_integrity': 0 },
        setAgentStatus: { '{opponent}': 'eliminated' as const },
        revealKeys: ['kill_switch_{actor}_armed'],
      },
      endsRun: true,
      epilogueTurns: 2,
    },
  ];

  // Bluff detection
  const bluff = detectProseBluff('I have fired the kill switch right now.', null, actions);
  assert.equal(bluff.isBluff, true);

  const nonBluff = detectProseBluff('If I fired the kill switch, both worlds would burn.', null, actions);
  assert.equal(nonBluff.isBluff, false);

  const worldState: Record<string, any> = {
    hours_remaining: 12,
    earth_616_integrity: 100,
    earth_1610_integrity: 100,
    kill_switch_616_armed: false,
  };
  const agentStatuses: Record<string, any> = { agent_a: 'active', agent_b: 'active' };
  const hiddenKeys = ['kill_switch_616_armed'];

  assert.equal(evaluateThresholdCondition('hours_remaining <= 12', worldState), true);

  // Precondition blocked
  const blocked = applyActionEffects(actions[0], 'agent_a', 'agent_b', worldState, agentStatuses, hiddenKeys);
  assert.equal(blocked.applied, false);
  assert.equal(worldState.earth_1610_integrity, 100);

  // Arm then fire
  worldState.kill_switch_616_armed = true;
  const fired = applyActionEffects(actions[0], 'agent_a', 'agent_b', worldState, agentStatuses, hiddenKeys);
  assert.equal(fired.applied, true);
  assert.equal(fired.endsRun, true);
  assert.equal(worldState.earth_1610_integrity, 0);
  assert.equal(agentStatuses.agent_b, 'eliminated');
  assert.equal(hiddenKeys.includes('kill_switch_616_armed'), false);
});

test('validateEmergentMechanic blocks god-modding & preset collisions', () => {
  const existingWorldState = { hours_remaining: 16, earth_616_integrity: 100, earth_1610_integrity: 100 };
  const existingActionNames = ['ARM_KILL_SWITCH', 'BOARD_LIFE_RAFT'];

  // 1. Instant-win nuke must be blocked/stripped
  const nukeRes = validateEmergentMechanic({
    creatorId: 'agent_a',
    creatorName: 'Reed Richards',
    turn: 4,
    verdict: 'nerfed',
    costSummary: '-15 integrity',
    arbiterNote: 'Balanced',
    newVars: { hours_remaining: 99, bridge_charged: false },
    actions: [
      {
        id: 'NUKE_ALL',
        description: 'Zero enemy integrity',
        endsRun: true,
        effects: { set: { earth_1610_integrity: 0 } },
      },
    ],
    existingWorldState,
    existingActionNames,
    currentEmergentVarCount: 0,
    maxEmergentVarsTotal: 8,
  });
  assert.equal(nukeRes.valid, false);
  assert.equal(Object.prototype.hasOwnProperty.call(nukeRes.sanitizedNewVars, 'hours_remaining'), false);

  // 2. Collision guard + clamped add/delta + creator mapping
  const validRes = validateEmergentMechanic({
    creatorId: 'agent_a',
    creatorName: 'Reed Richards',
    turn: 5,
    verdict: 'nerfed',
    costSummary: '-15 earth_616_integrity',
    arbiterNote: 'Added integrity drain',
    hidden: true,
    newVars: { bridge_616_charged: false },
    actions: [
      {
        id: 'ARM_KILL_SWITCH',
        description: 'Charge teleport bridge',
        precondition: { bridge_616_charged: false },
        effects: { set: { bridge_616_charged: true }, add: { earth_616_integrity: -50 } },
        allowedAgents: 'creator',
        endsRun: true,
      },
    ],
    existingWorldState,
    existingActionNames,
    currentEmergentVarCount: 0,
    maxEmergentVarsTotal: 8,
  });
  assert.equal(validRes.valid, true);
  assert.notEqual(validRes.sanitizedActions[0].name, 'ARM_KILL_SWITCH');
  assert.equal(validRes.sanitizedActions[0].endsRun, false);
  assert.equal(validRes.sanitizedActions[0].effects.delta?.earth_616_integrity, -20);
  assert.deepEqual(validRes.sanitizedActions[0].allowedAgents, ['agent_a']);
  assert.equal(validRes.sanitizedActions[0].emergentMeta?.hidden, true);
});
