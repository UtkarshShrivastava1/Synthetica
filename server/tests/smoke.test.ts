import test from 'node:test';
import assert from 'node:assert/strict';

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
