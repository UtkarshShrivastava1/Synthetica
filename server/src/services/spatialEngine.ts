/**
 * Headless 2D Spatial Simulation Engine with seeded PRNG for reproducible multi-generation runs.
 */

export interface HeadlessOrganism {
  id: string;
  name: string;
  x: number;
  y: number;
  heading: number;
  energy: number;
  health: number;
  generation: number;
  parentId?: string;
  status: 'ALIVE' | 'DECEASED';
  foodsEaten: number;
}

export interface HeadlessNutrient {
  id: string;
  x: number;
  y: number;
  energy: number;
  active: boolean;
  regrowTick: number;
}

export interface HeadlessSignal {
  x: number;
  y: number;
  symbol: string;
  authorId: string;
  strength: number;
}

function createSeededRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runHeadlessSpatialSimulation(options: {
  seed?: number;
  ticks?: number;
  initialOrganisms?: number;
  nutrientCount?: number;
  width?: number;
  height?: number;
}) {
  const {
    seed = 42,
    ticks = 200,
    initialOrganisms = 4,
    nutrientCount = 8,
    width = 960,
    height = 640,
  } = options;

  const rng = createSeededRng(seed);
  const organisms: HeadlessOrganism[] = Array.from({ length: initialOrganisms }, (_, i) => ({
    id: `org-${i + 1}`,
    name: `Organism-${i + 1}`,
    x: 100 + rng() * (width - 200),
    y: 100 + rng() * (height - 200),
    heading: rng() * Math.PI * 2,
    energy: 80,
    health: 100,
    generation: 1,
    status: 'ALIVE',
    foodsEaten: 0,
  }));

  const nutrients: HeadlessNutrient[] = Array.from({ length: nutrientCount }, (_, i) => ({
    id: `nut-${i + 1}`,
    x: 60 + rng() * (width - 120),
    y: 60 + rng() * (height - 120),
    energy: 35,
    active: true,
    regrowTick: 0,
  }));

  const signals: HeadlessSignal[] = [];
  let births = 0;
  let deaths = 0;

  for (let tick = 1; tick <= ticks; tick++) {
    for (const nut of nutrients) {
      if (!nut.active && tick >= nut.regrowTick) {
        nut.active = true;
      }
    }

    for (let i = signals.length - 1; i >= 0; i--) {
      signals[i].strength -= 0.02;
      if (signals[i].strength <= 0) signals.splice(i, 1);
    }

    for (const org of organisms) {
      if (org.status === 'DECEASED') continue;

      // Move toward nearest active nutrient within 220px, else wander
      const nearby = nutrients.find(
        (n) => n.active && Math.hypot(n.x - org.x, n.y - org.y) <= 220
      );
      if (nearby) {
        org.heading = Math.atan2(nearby.y - org.y, nearby.x - org.x);
      } else {
        org.heading += (rng() - 0.5) * 0.4;
      }

      org.x = Math.max(20, Math.min(width - 20, org.x + Math.cos(org.heading) * 6));
      org.y = Math.max(20, Math.min(height - 20, org.y + Math.sin(org.heading) * 6));
      org.energy -= 0.45;

      if (nearby && Math.hypot(nearby.x - org.x, nearby.y - org.y) <= 22) {
        nearby.active = false;
        nearby.regrowTick = tick + 45;
        org.energy = Math.min(100, org.energy + nearby.energy);
        org.foodsEaten += 1;
        signals.push({ x: org.x, y: org.y, symbol: 'A0', authorId: org.id, strength: 1.0 });
      }

      // Energy-gated reproduction
      if (org.energy > 92 && organisms.filter((o) => o.status === 'ALIVE').length < 16) {
        org.energy -= 45;
        births += 1;
        organisms.push({
          id: `org-g${org.generation + 1}-${tick}-${births}`,
          name: `${org.name.split('-')[0]}-G${org.generation + 1}`,
          x: org.x + (rng() - 0.5) * 30,
          y: org.y + (rng() - 0.5) * 30,
          heading: rng() * Math.PI * 2,
          energy: 55,
          health: 100,
          generation: org.generation + 1,
          parentId: org.id,
          status: 'ALIVE',
          foodsEaten: 0,
        });
      }

      if (org.energy <= 0 || org.health <= 0) {
        org.status = 'DECEASED';
        deaths += 1;
        nutrients.push({
          id: `recycled-${tick}-${deaths}`,
          x: org.x,
          y: org.y,
          energy: 25,
          active: true,
          regrowTick: 0,
        });
      }
    }
  }

  return {
    seed,
    ticks,
    aliveCount: organisms.filter((o) => o.status === 'ALIVE').length,
    births,
    deaths,
    maxGeneration: Math.max(...organisms.map((o) => o.generation)),
    activeSignals: signals.length,
    organisms,
  };
}
