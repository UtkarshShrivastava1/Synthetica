import { Server as SocketIOServer } from 'socket.io';
import {
  World,
  IWorld,
  IWorldManifest,
  Organism,
  WorldBeacon,
  WorldArtifact,
  CouncilEvent,
} from '../models';
import { SeededPRNG } from './prng';
import { BeliefStore } from './beliefStore';
import { AiWorkerClient } from './aiWorkerClient';
import { cosineSimilarity } from './vectorStore';

export interface WorldEntity {
  id: string;
  kind: 'nutrient' | 'hazard';
  name: string;
  x: number;
  y: number;
  radius: number;
  value: number;
  active: boolean;
  regrowAtTick: number;
}

export interface LiveOrganism {
  id: string;
  worldId: string;
  name: string;
  colorTheme: string;
  status: 'ALIVE' | 'DECEASED';
  generation: number;
  parentId?: string | null;
  birthTick: number;
  deathTick?: number | null;
  deathCause?: 'starvation' | 'hazard' | 'old_age' | null;
  position: { x: number; y: number };
  headingRad: number;
  vitals: { energy: number; health: number; ageTicks: number; maxAgeTicks: number; carriedFood: number };
  traits: { fovRadius: number; moveSpeed: number; metabolicRate: number; curiosityBias: number; socialBias: number; riskAversion: number };
  currentGoal: { actionType: string; targetPos?: { x: number; y: number }; targetEntityId?: string; expiresAtTick: number };
  pendingPrediction?: {
    createdAtTick: number;
    metric: 'energy' | 'health';
    expectedDelta: number;
    baselineValue: number;
    beliefIdUsed?: string;
    tipFromOrganismId?: string;
  } | null;
  lastPredictionError?: number | null;
  predictionErrors: number[];
  lastCognitiveTick: number;
  lastEncounterTick: number;
  trustMap: Array<{ targetOrganismId: string; score: number; interactions: number; verifiedHelpful: number; verifiedHarmful: number }>;
  corePremise: string;
  lastObservation?: string;
  speechBubble?: { text: string; expiresAtTick: number };
}

export interface LiveBeacon {
  id: string;
  authorId: string;
  x: number;
  y: number;
  symbol: string;
  strength: number;
  decayPerTick: number;
  radius: number;
  createdAtTick: number;
}

interface QueuedTrigger {
  priority: number; // 1=Crisis, 2=Encounter, 3=Surprise/Novelty
  kind: 'reflect' | 'encounter';
  organismId: string;
  partnerId?: string;
  enqueuedAtTick: number;
}

interface LiveWorldState {
  worldId: string;
  name: string;
  status: IWorld['status'];
  tick: number;
  ticksPerSecond: number;
  manifest: IWorldManifest;
  rng: SeededPRNG;
  organisms: LiveOrganism[];
  entities: WorldEntity[];
  beacons: LiveBeacon[];
  artifacts: Array<{ id: string; authorId: string; title: string; content: string; x: number; y: number; createdAtTick: number }>;
  totalBorn: number;
  totalDied: number;
  cooperationEvents: number;
  queue: QueuedTrigger[];
  inFlightCount: number;
  timer?: NodeJS.Timeout;
}

const COLORS = ['#10B981', '#6366F1', '#F59E0B', '#EC4899', '#06B6D4', '#A855F7'];
const ENCOUNTER_RADIUS = 135;
const MAX_INFLIGHT_LLM = 2;

export class WorldEngine {
  private static worlds: Map<string, LiveWorldState> = new Map();
  private static io: SocketIOServer | null = null;

  static attachIO(io: SocketIOServer) {
    this.io = io;
  }

  static async createWorld(params: {
    name?: string;
    initialOrganisms?: number;
    manifest?: Partial<IWorldManifest>;
  }): Promise<IWorld> {
    const seed = params.manifest?.seed ?? Math.floor(Math.random() * 100000);
    const rng = new SeededPRNG(seed);
    const manifest: IWorldManifest = {
      seed,
      width: params.manifest?.width ?? 1100,
      height: params.manifest?.height ?? 700,
      promptMode: params.manifest?.promptMode ?? 'guided',
      signalingMode: params.manifest?.signalingMode ?? 'natural',
      symbolicAlphabet: params.manifest?.symbolicAlphabet ?? ['A0', 'A1', 'B0', 'B1', 'C0', 'C1'],
      topology: params.manifest?.topology ?? 'spatial_proximity',
      maxWordsPerMessage: params.manifest?.maxWordsPerMessage ?? 50,
      channelNoiseRate: params.manifest?.channelNoiseRate ?? 0,
      cognitiveEnergyCost: params.manifest?.cognitiveEnergyCost ?? 2.0,
      memoryEnabled: params.manifest?.memoryEnabled ?? true,
      reflectionEnabled: params.manifest?.reflectionEnabled ?? true,
      reproductionEnabled: params.manifest?.reproductionEnabled ?? true,
      artifactWriteEnabled: params.manifest?.artifactWriteEnabled ?? true,
      resourceRegenRate: params.manifest?.resourceRegenRate ?? 0.02,
      shockSchedule: params.manifest?.shockSchedule ?? [],
    };

    const orgCount = Math.max(2, Math.min(10, params.initialOrganisms ?? 4));
    const worldDoc = await World.create({
      name: params.name?.trim() || `Terrarium-v2 #${seed}`,
      status: 'PAUSED',
      tick: 0,
      ticksPerSecond: 10,
      manifest,
      summaryMetrics: {
        aliveCount: orgCount,
        totalBorn: orgCount,
        totalDied: 0,
        meanPredictionError: 0,
        cooperationEvents: 0,
        artifactCount: 0,
        avgBeliefConfidence: 0.6,
      },
    });

    const worldId = worldDoc._id.toString();
    const organisms: LiveOrganism[] = [];

    for (let i = 0; i < orgCount; i++) {
      const x = rng.range(120, manifest.width - 120);
      const y = rng.range(120, manifest.height - 120);
      const orgDoc = await Organism.create({
        worldId,
        name: `Org-${String.fromCharCode(65 + i)}`,
        colorTheme: COLORS[i % COLORS.length],
        status: 'ALIVE',
        generation: 1,
        birthTick: 0,
        position: { x, y },
        headingRad: rng.range(0, Math.PI * 2),
        vitals: { energy: 82, health: 100, ageTicks: 0, maxAgeTicks: 2400, carriedFood: 0 },
        traits: {
          fovRadius: Math.round(rng.range(185, 245)),
          moveSpeed: Number(rng.range(2.6, 3.6).toFixed(2)),
          metabolicRate: 0.12,
          curiosityBias: 0.5,
          socialBias: 0.6,
          riskAversion: 0.5,
        },
        currentGoal: { actionType: 'EXPLORE', expiresAtTick: 25 },
        lastCognitiveTick: -50,
        trustMap: [],
        corePremise: manifest.promptMode === 'minimal' ? '' : 'Maintain energy and health while mapping entities.',
      });

      organisms.push({
        id: orgDoc._id.toString(),
        worldId,
        name: orgDoc.name,
        colorTheme: orgDoc.colorTheme,
        status: 'ALIVE',
        generation: 1,
        birthTick: 0,
        position: { x, y },
        headingRad: orgDoc.headingRad,
        vitals: { ...orgDoc.vitals },
        traits: { ...orgDoc.traits },
        currentGoal: { actionType: 'EXPLORE', expiresAtTick: 25 },
        pendingPrediction: null,
        lastPredictionError: null,
        predictionErrors: [],
        lastCognitiveTick: -50,
        lastEncounterTick: -100,
        trustMap: [],
        corePremise: orgDoc.corePremise,
      });
    }

    const entities: WorldEntity[] = [];
    for (let i = 0; i < 8; i++) {
      entities.push({
        id: `nut-${i + 1}`,
        kind: 'nutrient',
        name: `Nutrient Patch ${i + 1}`,
        x: rng.range(80, manifest.width - 80),
        y: rng.range(80, manifest.height - 80),
        radius: 16,
        value: 32,
        active: true,
        regrowAtTick: 0,
      });
    }
    for (let i = 0; i < 3; i++) {
      entities.push({
        id: `haz-${i + 1}`,
        kind: 'hazard',
        name: `Thermal Vent ${i + 1}`,
        x: rng.range(100, manifest.width - 100),
        y: rng.range(100, manifest.height - 100),
        radius: 26,
        value: 14,
        active: true,
        regrowAtTick: 0,
      });
    }

    this.worlds.set(worldId, {
      worldId,
      name: worldDoc.name,
      status: 'PAUSED',
      tick: 0,
      ticksPerSecond: 10,
      manifest,
      rng,
      organisms,
      entities,
      beacons: [],
      artifacts: [],
      totalBorn: orgCount,
      totalDied: 0,
      cooperationEvents: 0,
      queue: [],
      inFlightCount: 0,
    });

    return worldDoc;
  }

  static getSnapshot(worldId: string) {
    const w = this.worlds.get(worldId);
    if (!w) return null;
    return {
      worldId: w.worldId,
      name: w.name,
      status: w.status,
      tick: w.tick,
      ticksPerSecond: w.ticksPerSecond,
      manifest: w.manifest,
      organisms: w.organisms,
      entities: w.entities,
      beacons: w.beacons,
      artifacts: w.artifacts,
      summaryMetrics: this.computeMetrics(w),
    };
  }

  static async startWorld(worldId: string) {
    const w = this.worlds.get(worldId);
    if (!w || w.status === 'EXTINCT') return null;
    w.status = 'RUNNING';
    await World.findByIdAndUpdate(worldId, { status: 'RUNNING' }).catch(() => {});
    if (w.timer) clearInterval(w.timer);
    w.timer = setInterval(() => {
      void this.stepTick(worldId);
    }, Math.round(1000 / Math.max(1, w.ticksPerSecond)));
    this.emitDelta(w);
    return this.getSnapshot(worldId);
  }

  static async pauseWorld(worldId: string) {
    const w = this.worlds.get(worldId);
    if (!w) return null;
    w.status = 'PAUSED';
    if (w.timer) {
      clearInterval(w.timer);
      w.timer = undefined;
    }
    await this.checkpointWorld(w);
    this.emitDelta(w);
    return this.getSnapshot(worldId);
  }

  static async stepOnce(worldId: string) {
    const w = this.worlds.get(worldId);
    if (!w) return null;
    await this.stepTick(worldId);
    return this.getSnapshot(worldId);
  }

  static async injectShock(worldId: string, message: string, effect?: 'drought' | 'hazard' | 'noise_spike') {
    const w = this.worlds.get(worldId);
    if (!w) return null;
    if (effect === 'drought') {
      w.entities.filter((e) => e.kind === 'nutrient').forEach((n) => {
        n.active = false;
        n.regrowAtTick = w.tick + 120;
      });
    } else if (effect === 'noise_spike') {
      w.manifest.channelNoiseRate = Math.min(0.35, (w.manifest.channelNoiseRate || 0) + 0.15);
    }
    const aliveIds = w.organisms.filter((o) => o.status === 'ALIVE').map((o) => o.id);
    await CouncilEvent.create({
      worldId,
      type: 'ORACLE_SHOCK',
      location: { x: w.manifest.width / 2, y: w.manifest.height / 2 },
      participantIds: aliveIds,
      startedAtTick: w.tick,
      turns: [{ turnIndex: 0, speakerId: 'oracle', listenerIds: aliveIds, message, rawMessage: message, timestamp: new Date() }],
      metrics: { semanticConvergence: 0, noveltyScore: 1, beliefsTransferred: 0, totalEnergyTransferred: 0 },
    });
    this.io?.to(`world:${worldId}`).emit('world:council', { worldId, type: 'ORACLE_SHOCK', message, tick: w.tick });
    return this.getSnapshot(worldId);
  }

  private static async stepTick(worldId: string) {
    const w = this.worlds.get(worldId);
    if (!w) return;
    w.tick += 1;

    // 1. Regenerate patches & decay beacons
    for (const ent of w.entities) {
      if (!ent.active && w.tick >= ent.regrowAtTick) {
        ent.active = true;
      }
    }
    for (let i = w.beacons.length - 1; i >= 0; i--) {
      w.beacons[i].strength -= w.beacons[i].decayPerTick;
      if (w.beacons[i].strength <= 0) w.beacons.splice(i, 1);
    }

    // 2. Scheduled shocks
    const sched = w.manifest.shockSchedule.find((s) => s.tick === w.tick);
    if (sched) {
      void this.injectShock(worldId, sched.message, sched.effect);
    }

    // 3. Body physics per ALIVE organism
    for (const org of w.organisms) {
      if (org.status !== 'ALIVE') continue;
      org.vitals.ageTicks += 1;

      if (org.speechBubble && w.tick >= org.speechBubble.expiresAtTick) {
        org.speechBubble = undefined;
      }

      // Autonomous local steering if goal expired
      if (w.tick >= org.currentGoal.expiresAtTick) {
        const perceived = this.getPerceivedEntities(w, org);
        const nearHazard = perceived.find((p) => p.kind === 'hazard' && p.distance < 85);
        const nearFood = perceived.find((p) => p.kind === 'nutrient');
        const nearBeacon = perceived.find((p) => p.kind === 'beacon');

        if (nearHazard) {
          org.currentGoal = { actionType: 'FLEE', expiresAtTick: w.tick + 15 };
          org.headingRad = ((nearHazard.bearing_deg + 180) * Math.PI) / 180;
        } else if (nearFood && org.vitals.energy < 88) {
          org.currentGoal = {
            actionType: 'FORAGE',
            targetPos: { x: nearFood.x, y: nearFood.y },
            targetEntityId: nearFood.id,
            expiresAtTick: w.tick + 25,
          };
        } else if (nearBeacon && org.vitals.energy < 70) {
          org.currentGoal = {
            actionType: 'SEEK_BEACON',
            targetPos: { x: nearBeacon.x, y: nearBeacon.y },
            expiresAtTick: w.tick + 20,
          };
        } else {
          org.headingRad += w.rng.range(-0.6, 0.6);
          org.currentGoal = { actionType: 'EXPLORE', expiresAtTick: w.tick + 20 };
        }
      }

      // Move toward targetPos if set
      if (org.currentGoal.targetPos) {
        org.headingRad = Math.atan2(
          org.currentGoal.targetPos.y - org.position.y,
          org.currentGoal.targetPos.x - org.position.x
        );
      }

      const isMoving = org.currentGoal.actionType !== 'REST';
      if (isMoving) {
        org.position.x = Math.max(24, Math.min(w.manifest.width - 24, org.position.x + Math.cos(org.headingRad) * org.traits.moveSpeed));
        org.position.y = Math.max(24, Math.min(w.manifest.height - 24, org.position.y + Math.sin(org.headingRad) * org.traits.moveSpeed));
      }

      // Metabolic drain (FOV + movement cost)
      const fovCost = (org.traits.fovRadius / 150) * 0.05;
      const moveCost = isMoving ? (org.traits.moveSpeed / 3.0) * 0.07 : 0;
      org.vitals.energy = Math.max(0, org.vitals.energy - org.traits.metabolicRate - fovCost - moveCost);

      // Entity collisions (nutrient + hazard)
      for (const ent of w.entities) {
        if (!ent.active) continue;
        const d = Math.hypot(ent.x - org.position.x, ent.y - org.position.y);
        if (d <= ent.radius + 12) {
          if (ent.kind === 'nutrient') {
            ent.active = false;
            ent.regrowAtTick = w.tick + 85;
            org.vitals.energy = Math.min(100, org.vitals.energy + ent.value);
            org.currentGoal.expiresAtTick = w.tick;
          } else if (ent.kind === 'hazard') {
            org.vitals.health = Math.max(0, org.vitals.health - 0.8);
          }
        }
      }

      // Resolve pendingPrediction cleanly within <= 12 ticks
      if (org.pendingPrediction && w.tick - org.pendingPrediction.createdAtTick >= 10) {
        const pp = org.pendingPrediction;
        const curVal = pp.metric === 'health' ? org.vitals.health : org.vitals.energy;
        const actualDelta = curVal - pp.baselineValue;
        const absErr = Math.abs(actualDelta - pp.expectedDelta);
        org.lastPredictionError = Number(absErr.toFixed(2));
        org.predictionErrors.push(absErr);
        if (org.predictionErrors.length > 25) org.predictionErrors.shift();

        if (pp.beliefIdUsed) {
          void BeliefStore.updateFromPrediction(pp.beliefIdUsed, absErr);
        }

        // Outcome-Verified Trust: update trust toward tip sender based on actual energy/health outcome
        if (pp.tipFromOrganismId) {
          const helpful = actualDelta > 2;
          const harmful = actualDelta < -8;
          if (helpful || harmful) {
            this.updateTrust(org, pp.tipFromOrganismId, helpful ? 0.12 : -0.18, helpful, harmful);
          }
        }
        org.pendingPrediction = null;
      }

      // Death & recycling
      if (org.vitals.energy <= 0 || org.vitals.health <= 0 || org.vitals.ageTicks >= org.vitals.maxAgeTicks) {
        org.status = 'DECEASED';
        org.deathTick = w.tick;
        org.deathCause = org.vitals.energy <= 0 ? 'starvation' : org.vitals.health <= 0 ? 'hazard' : 'old_age';
        w.totalDied += 1;
        w.entities.push({
          id: `recycled-${w.tick}-${org.name}`,
          kind: 'nutrient',
          name: `Remains (${org.name})`,
          x: org.position.x,
          y: org.position.y,
          radius: 14,
          value: 25,
          active: true,
          regrowAtTick: 0,
        });
        void Organism.findByIdAndUpdate(org.id, {
          status: 'DECEASED',
          deathTick: w.tick,
          deathCause: org.deathCause,
        }).catch(() => {});
        continue;
      }

      // Energy-gated reproduction + partial belief inheritance
      const aliveCount = w.organisms.filter((o) => o.status === 'ALIVE').length;
      if (w.manifest.reproductionEnabled && org.vitals.energy >= 90 && org.vitals.health >= 75 && aliveCount < 12) {
        void this.reproduceOrganism(w, org);
      }

      // Queue cognitive triggers (Survival Crisis / Novelty)
      if (w.manifest.reflectionEnabled && w.tick - org.lastCognitiveTick >= 35 && org.vitals.energy > w.manifest.cognitiveEnergyCost + 5) {
        const isCrisis = org.vitals.energy < 28 || org.vitals.health < 45;
        const isSurprise = (org.lastPredictionError ?? 0) > 14;
        if (isCrisis || isSurprise || w.tick - org.lastCognitiveTick >= 65) {
          this.enqueueTrigger(w, {
            priority: isCrisis ? 1 : 3,
            kind: 'reflect',
            organismId: org.id,
            enqueuedAtTick: w.tick,
          });
        }
      }
    }

    // 4. Proximity Encounter triggers (Outcome-Verified Trust exercise)
    const alive = w.organisms.filter((o) => o.status === 'ALIVE');
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i];
        const b = alive[j];
        const dist = Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
        if (
          dist <= ENCOUNTER_RADIUS &&
          w.tick - a.lastEncounterTick >= 45 &&
          w.tick - b.lastEncounterTick >= 45 &&
          a.vitals.energy > w.manifest.cognitiveEnergyCost + 5 &&
          b.vitals.energy > w.manifest.cognitiveEnergyCost + 5
        ) {
          a.lastEncounterTick = w.tick;
          b.lastEncounterTick = w.tick;
          this.enqueueTrigger(w, {
            priority: 2,
            kind: 'encounter',
            organismId: a.id,
            partnerId: b.id,
            enqueuedAtTick: w.tick,
          });
        }
      }
    }

    // 5. Process LLM concurrency queue (max 2 in-flight)
    void this.drainQueue(w);

    // 6. Check extinction & periodic checkpoint
    if (w.organisms.every((o) => o.status === 'DECEASED')) {
      w.status = 'EXTINCT';
      if (w.timer) {
        clearInterval(w.timer);
        w.timer = undefined;
      }
      await this.checkpointWorld(w);
    } else if (w.tick % 30 === 0) {
      void this.checkpointWorld(w);
    }

    // 7. Stream throttled delta at ~5 Hz (every 2 ticks)
    if (w.tick % 2 === 0 || w.status === 'EXTINCT') {
      this.emitDelta(w);
    }
  }

  private static enqueueTrigger(w: LiveWorldState, item: QueuedTrigger) {
    const exists = w.queue.some((q) => q.kind === item.kind && q.organismId === item.organismId && q.partnerId === item.partnerId);
    if (!exists && w.queue.length < 16) {
      w.queue.push(item);
      w.queue.sort((a, b) => a.priority - b.priority || a.enqueuedAtTick - b.enqueuedAtTick);
    }
  }

  private static async drainQueue(w: LiveWorldState) {
    while (w.inFlightCount < MAX_INFLIGHT_LLM && w.queue.length > 0) {
      const task = w.queue.shift()!;
      const org = w.organisms.find((o) => o.id === task.organismId);
      // Drop stale queued triggers if organism died or aged out
      if (!org || org.status !== 'ALIVE' || w.tick - task.enqueuedAtTick > 40) continue;

      if (task.kind === 'encounter' && task.partnerId) {
        const partner = w.organisms.find((o) => o.id === task.partnerId);
        if (!partner || partner.status !== 'ALIVE') continue;
        const dist = Math.hypot(org.position.x - partner.position.x, org.position.y - partner.position.y);
        if (dist > ENCOUNTER_RADIUS * 1.6) continue; // left range before dequeue

        w.inFlightCount += 1;
        this.runEncounter(w, org, partner, dist).finally(() => {
          w.inFlightCount = Math.max(0, w.inFlightCount - 1);
        });
      } else if (task.kind === 'reflect') {
        w.inFlightCount += 1;
        this.runReflect(w, org).finally(() => {
          w.inFlightCount = Math.max(0, w.inFlightCount - 1);
        });
      }
    }
  }

  private static async runReflect(w: LiveWorldState, org: LiveOrganism) {
    org.lastCognitiveTick = w.tick;
    org.vitals.energy = Math.max(0, org.vitals.energy - w.manifest.cognitiveEnergyCost);

    const perceived = this.getPerceivedEntities(w, org);
    const recalled = w.manifest.memoryEnabled
      ? await BeliefStore.recallForOrganism(w.worldId, org.id, perceived.map((p) => p.name).join(' ') || 'terrain', w.tick, 4)
      : [];

    try {
      const res = await AiWorkerClient.cognitionReflect({
        organism: {
          id: org.id,
          name: org.name,
          generation: org.generation,
          position: org.position,
          vitals: org.vitals,
          traits: org.traits,
          core_premise: org.corePremise,
        },
        perceived_entities: perceived,
        recalled_beliefs: recalled,
        last_prediction_error:
          org.lastPredictionError != null
            ? { metric: 'energy', expected_delta: 0, actual_delta: 0, error: org.lastPredictionError }
            : null,
        prompt_mode: w.manifest.promptMode,
        max_words: w.manifest.maxWordsPerMessage,
      });

      org.lastObservation = res.observation;

      let createdBeliefId: string | undefined;
      if (res.belief_update?.text && res.belief_update.action !== 'none') {
        const b = await BeliefStore.createBelief({
          worldId: w.worldId,
          organismId: org.id,
          tickCreated: w.tick,
          text: res.belief_update.text,
          source: 'observed',
          discoveredAtPos: { ...org.position },
        });
        createdBeliefId = b?._id.toString();
      }

      if (res.prediction && typeof res.prediction.expected_delta === 'number') {
        const metric = res.prediction.metric === 'health' ? 'health' : 'energy';
        org.pendingPrediction = {
          createdAtTick: w.tick,
          metric,
          expectedDelta: res.prediction.expected_delta,
          baselineValue: metric === 'health' ? org.vitals.health : org.vitals.energy,
          beliefIdUsed: createdBeliefId || recalled[0]?.id,
        };
      }

      // Execute world action
      const act = res.world_action?.type;
      if (act === 'DROP_SIGNAL') {
        const beacon: LiveBeacon = {
          id: `bcn-${w.tick}-${org.id.slice(-4)}`,
          authorId: org.id,
          x: org.position.x,
          y: org.position.y,
          symbol: String(res.world_action?.params?.symbol || 'A0').slice(0, 12),
          strength: 1.0,
          decayPerTick: 0.004,
          radius: 170,
          createdAtTick: w.tick,
        };
        w.beacons.push(beacon);
        void WorldBeacon.create({
          worldId: w.worldId,
          authorId: beacon.authorId,
          position: { x: beacon.x, y: beacon.y },
          symbol: beacon.symbol,
          strength: beacon.strength,
          decayPerTick: beacon.decayPerTick,
          radius: beacon.radius,
          createdAtTick: w.tick,
        }).catch(() => {});
      } else if (act === 'FORAGE') {
        const nut = w.entities.find((e) => e.active && e.kind === 'nutrient' && Math.hypot(e.x - org.position.x, e.y - org.position.y) <= org.traits.fovRadius);
        if (nut) {
          org.currentGoal = { actionType: 'FORAGE', targetPos: { x: nut.x, y: nut.y }, targetEntityId: nut.id, expiresAtTick: w.tick + 25 };
        }
      }
    } catch (err: any) {
      console.warn(`[WorldEngine] runReflect error: ${err.message}`);
    }
  }

  private static async runEncounter(w: LiveWorldState, speaker: LiveOrganism, listener: LiveOrganism, distance: number) {
    speaker.vitals.energy = Math.max(0, speaker.vitals.energy - w.manifest.cognitiveEnergyCost * 0.5);
    listener.vitals.energy = Math.max(0, listener.vitals.energy - w.manifest.cognitiveEnergyCost * 0.5);

    const speakerPerceived = this.getPerceivedEntities(w, speaker);
    const listenerPerceived = this.getPerceivedEntities(w, listener);
    const speakerBeliefs = w.manifest.memoryEnabled
      ? await BeliefStore.recallForOrganism(w.worldId, speaker.id, 'encounter nutrient hazard', w.tick, 3)
      : [];
    const listenerBeliefs = w.manifest.memoryEnabled
      ? await BeliefStore.recallForOrganism(w.worldId, listener.id, 'encounter nutrient hazard', w.tick, 3)
      : [];

    const trustS2L = speaker.trustMap.find((t) => t.targetOrganismId === listener.id)?.score ?? 0;
    const trustL2S = listener.trustMap.find((t) => t.targetOrganismId === speaker.id)?.score ?? 0;

    try {
      const utter = await AiWorkerClient.cognitionUtter({
        speaker: { id: speaker.id, name: speaker.name, generation: speaker.generation, position: speaker.position, vitals: speaker.vitals, traits: speaker.traits, core_premise: speaker.corePremise },
        listener_id: listener.id,
        listener_name: listener.name,
        distance,
        trust_to_listener: trustS2L,
        perceived_entities: speakerPerceived,
        recalled_beliefs: speakerBeliefs,
        prompt_mode: w.manifest.promptMode,
        signaling_mode: w.manifest.signalingMode,
        symbolic_alphabet: w.manifest.symbolicAlphabet,
        max_words: w.manifest.maxWordsPerMessage,
      });

      const deliveredMsg = this.applyNoise(utter.message, w.manifest.channelNoiseRate);

      const respond = await AiWorkerClient.cognitionRespond({
        listener: { id: listener.id, name: listener.name, generation: listener.generation, position: listener.position, vitals: listener.vitals, traits: listener.traits, core_premise: listener.corePremise },
        speaker_id: speaker.id,
        speaker_name: speaker.name,
        incoming_message: deliveredMsg,
        offered_belief_text: utter.offered_belief_text,
        energy_offer: utter.energy_offer,
        distance,
        trust_to_speaker: trustL2S,
        perceived_entities: listenerPerceived,
        recalled_beliefs: listenerBeliefs,
        prompt_mode: w.manifest.promptMode,
        signaling_mode: w.manifest.signalingMode,
        symbolic_alphabet: w.manifest.symbolicAlphabet,
        max_words: w.manifest.maxWordsPerMessage,
      });

      speaker.speechBubble = { text: deliveredMsg, expiresAtTick: w.tick + 25 };
      listener.speechBubble = { text: respond.message, expiresAtTick: w.tick + 25 };

      let beliefsTransferred = 0;
      let totalEnergyTransferred = 0;

      if (respond.accept_offered_belief && utter.offered_belief_text) {
        const b = await BeliefStore.createBelief({
          worldId: w.worldId,
          organismId: listener.id,
          tickCreated: w.tick,
          text: utter.offered_belief_text,
          source: 'heard',
          originOrganismId: speaker.id,
          confidence: 0.5,
        });
        beliefsTransferred += 1;
        // Link listener's pendingPrediction to speaker so outcome verifies trust!
        listener.pendingPrediction = {
          createdAtTick: w.tick,
          metric: 'energy',
          expectedDelta: 8,
          baselineValue: listener.vitals.energy,
          beliefIdUsed: b?._id.toString(),
          tipFromOrganismId: speaker.id,
        };
      }

      if (utter.energy_offer > 0 && speaker.vitals.energy > utter.energy_offer + 15) {
        const amt = Math.min(20, utter.energy_offer);
        speaker.vitals.energy -= amt;
        listener.vitals.energy = Math.min(100, listener.vitals.energy + amt);
        totalEnergyTransferred += amt;
        w.cooperationEvents += 1;
        this.updateTrust(listener, speaker.id, 0.15, true, false);
      }

      if (typeof respond.trust_delta === 'number' && respond.trust_delta !== 0) {
        this.updateTrust(listener, speaker.id, respond.trust_delta, false, false);
      }

      // Objective semantic convergence via embeddings
      let semanticConvergence = 0.7;
      try {
        const [e1, e2] = await Promise.all([
          AiWorkerClient.embed(deliveredMsg),
          AiWorkerClient.embed(respond.message),
        ]);
        if (e1.length > 0 && e1.length === e2.length) {
          semanticConvergence = Number(Math.max(0, Math.min(1, (cosineSimilarity(e1, e2) + 1) / 2)).toFixed(3));
        }
      } catch {
        semanticConvergence = 0.7;
      }

      const council = await CouncilEvent.create({
        worldId: w.worldId,
        type: 'ENCOUNTER',
        location: { x: (speaker.position.x + listener.position.x) / 2, y: (speaker.position.y + listener.position.y) / 2 },
        participantIds: [speaker.id, listener.id],
        startedAtTick: w.tick,
        endedAtTick: w.tick,
        turns: [
          { turnIndex: 0, speakerId: speaker.id, listenerIds: [listener.id], message: deliveredMsg, rawMessage: utter.message, energyTransferred: totalEnergyTransferred, timestamp: new Date() },
          { turnIndex: 1, speakerId: listener.id, listenerIds: [speaker.id], message: respond.message, rawMessage: respond.message, timestamp: new Date() },
        ],
        metrics: { semanticConvergence, noveltyScore: 0.75, beliefsTransferred, totalEnergyTransferred },
      });

      this.io?.to(`world:${w.worldId}`).emit('world:council', {
        worldId: w.worldId,
        council,
        speakerName: speaker.name,
        listenerName: listener.name,
      });
    } catch (err: any) {
      console.warn(`[WorldEngine] runEncounter error: ${err.message}`);
    }
  }

  private static async reproduceOrganism(w: LiveWorldState, parent: LiveOrganism) {
    parent.vitals.energy -= 45;
    w.totalBorn += 1;
    const childX = Math.max(30, Math.min(w.manifest.width - 30, parent.position.x + w.rng.range(-30, 30)));
    const childY = Math.max(30, Math.min(w.manifest.height - 30, parent.position.y + w.rng.range(-30, 30)));
    const childTraits = {
      fovRadius: Math.round(Math.max(120, Math.min(340, parent.traits.fovRadius * (1 + w.rng.gaussian(0, 0.08))))),
      moveSpeed: Number(Math.max(1.8, Math.min(5.0, parent.traits.moveSpeed * (1 + w.rng.gaussian(0, 0.05)))).toFixed(2)),
      metabolicRate: parent.traits.metabolicRate,
      curiosityBias: Number(Math.max(0.1, Math.min(0.95, parent.traits.curiosityBias + w.rng.gaussian(0, 0.08))).toFixed(2)),
      socialBias: Number(Math.max(0.1, Math.min(0.95, parent.traits.socialBias + w.rng.gaussian(0, 0.08))).toFixed(2)),
      riskAversion: parent.traits.riskAversion,
    };

    const childDoc = await Organism.create({
      worldId: w.worldId,
      name: `${parent.name.split('-G')[0]}-G${parent.generation + 1}.${w.totalBorn}`,
      colorTheme: parent.colorTheme,
      status: 'ALIVE',
      generation: parent.generation + 1,
      parentId: parent.id,
      birthTick: w.tick,
      position: { x: childX, y: childY },
      headingRad: w.rng.range(0, Math.PI * 2),
      vitals: { energy: 55, health: 100, ageTicks: 0, maxAgeTicks: 2400, carriedFood: 0 },
      traits: childTraits,
      corePremise: parent.corePremise,
    });

    const childId = childDoc._id.toString();
    w.organisms.push({
      id: childId,
      worldId: w.worldId,
      name: childDoc.name,
      colorTheme: childDoc.colorTheme,
      status: 'ALIVE',
      generation: childDoc.generation,
      parentId: parent.id,
      birthTick: w.tick,
      position: { x: childX, y: childY },
      headingRad: childDoc.headingRad,
      vitals: { ...childDoc.vitals },
      traits: childTraits,
      currentGoal: { actionType: 'EXPLORE', expiresAtTick: w.tick + 20 },
      pendingPrediction: null,
      lastPredictionError: null,
      predictionErrors: [],
      lastCognitiveTick: w.tick,
      lastEncounterTick: w.tick,
      trustMap: [],
      corePremise: parent.corePremise,
    });

    // Inherit top 50-70% of parent's active beliefs
    const parentBeliefs = await BeliefStore.recallForOrganism(w.worldId, parent.id, 'survival', w.tick, 3);
    for (const pb of parentBeliefs) {
      await BeliefStore.createBelief({
        worldId: w.worldId,
        organismId: childId,
        tickCreated: w.tick,
        text: pb.text,
        source: 'inherited',
        originOrganismId: parent.id,
        sourceBeliefId: pb.id,
        confidence: Number((pb.confidence * 0.8).toFixed(2)),
      });
    }
  }

  private static updateTrust(org: LiveOrganism, targetId: string, delta: number, helpful: boolean, harmful: boolean) {
    let edge = org.trustMap.find((t) => t.targetOrganismId === targetId);
    if (!edge) {
      edge = { targetOrganismId: targetId, score: 0, interactions: 0, verifiedHelpful: 0, verifiedHarmful: 0 };
      org.trustMap.push(edge);
    }
    edge.interactions += 1;
    if (helpful) edge.verifiedHelpful += 1;
    if (harmful) edge.verifiedHarmful += 1;
    edge.score = Number(Math.max(-1, Math.min(1, edge.score + delta)).toFixed(2));
  }

  private static applyNoise(msg: string, noiseRate: number): string {
    if (!noiseRate || noiseRate <= 0) return msg;
    return msg
      .split(/\s+/)
      .map((w) => (Math.random() < noiseRate ? '[...]' : w))
      .join(' ');
  }

  private static getPerceivedEntities(w: LiveWorldState, org: LiveOrganism) {
    const out: any[] = [];
    const fov = org.traits.fovRadius;
    for (const ent of w.entities) {
      if (!ent.active) continue;
      const d = Math.hypot(ent.x - org.position.x, ent.y - org.position.y);
      if (d <= fov) {
        out.push({
          id: ent.id,
          kind: ent.kind,
          name: ent.name,
          x: ent.x,
          y: ent.y,
          distance: Number(d.toFixed(1)),
          bearing_deg: Number(((Math.atan2(ent.y - org.position.y, ent.x - org.position.x) * 180) / Math.PI).toFixed(1)),
        });
      }
    }
    for (const b of w.beacons) {
      const d = Math.hypot(b.x - org.position.x, b.y - org.position.y);
      if (d <= Math.max(fov, b.radius)) {
        out.push({
          id: b.id,
          kind: 'beacon',
          name: `Signal(${b.symbol})`,
          x: b.x,
          y: b.y,
          symbol: b.symbol,
          distance: Number(d.toFixed(1)),
          bearing_deg: Number(((Math.atan2(b.y - org.position.y, b.x - org.position.x) * 180) / Math.PI).toFixed(1)),
        });
      }
    }
    for (const peer of w.organisms) {
      if (peer.id === org.id || peer.status !== 'ALIVE') continue;
      const d = Math.hypot(peer.position.x - org.position.x, peer.position.y - org.position.y);
      if (d <= fov) {
        const trust = org.trustMap.find((t) => t.targetOrganismId === peer.id)?.score ?? 0;
        out.push({
          id: peer.id,
          kind: 'organism',
          name: peer.name,
          x: peer.position.x,
          y: peer.position.y,
          trust_score: trust,
          distance: Number(d.toFixed(1)),
          bearing_deg: Number(((Math.atan2(peer.position.y - org.position.y, peer.position.x - org.position.x) * 180) / Math.PI).toFixed(1)),
        });
      }
    }
    return out;
  }

  private static computeMetrics(w: LiveWorldState) {
    const alive = w.organisms.filter((o) => o.status === 'ALIVE');
    const errs = w.organisms.flatMap((o) => o.predictionErrors);
    const meanPredictionError = errs.length > 0 ? Number((errs.reduce((a, b) => a + b, 0) / errs.length).toFixed(2)) : 0;
    return {
      aliveCount: alive.length,
      totalBorn: w.totalBorn,
      totalDied: w.totalDied,
      meanPredictionError,
      cooperationEvents: w.cooperationEvents,
      artifactCount: w.artifacts.length,
      avgBeliefConfidence: 0.6,
    };
  }

  private static async checkpointWorld(w: LiveWorldState) {
    const summaryMetrics = this.computeMetrics(w);
    await World.findByIdAndUpdate(w.worldId, {
      status: w.status,
      tick: w.tick,
      summaryMetrics,
    }).catch(() => {});

    for (const org of w.organisms) {
      await Organism.findByIdAndUpdate(org.id, {
        status: org.status,
        position: org.position,
        headingRad: org.headingRad,
        vitals: org.vitals,
        lastPredictionError: org.lastPredictionError,
        trustMap: org.trustMap,
      }).catch(() => {});
    }
  }

  private static emitDelta(w: LiveWorldState) {
    this.io?.to(`world:${w.worldId}`).emit('world:delta', this.getSnapshot(worldIdFrom(w)));
  }
}

function worldIdFrom(w: LiveWorldState) {
  return w.worldId;
}
