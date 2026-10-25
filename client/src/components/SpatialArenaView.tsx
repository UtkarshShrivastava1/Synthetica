import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  Compass,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Eye,
  Radio,
  Plus,
  Trash2,
  AlertTriangle,
  Layers,
  ChevronRight,
  Shield,
  Zap,
  Activity,
  Flame,
  HelpCircle,
  CheckCircle2,
  Lock,
  Heart,
  Brain,
  Leaf,
  Dna,
  Droplets
} from 'lucide-react';
import { FormattedMessage } from './FormattedMessage';
import { ISession } from '../types';

export interface SpatialEntity {
  id: string;
  name: string;
  type: 'monolith' | 'glyph' | 'anomaly' | 'beacon' | 'barrier' | 'nutrient';
  x: number;
  y: number;
  radius: number;
  color: string;
  signature: string;
  inscription?: string;
  nutritionValue?: number;
  isConsumed?: boolean;
  regrowthTimer?: number;
}

export type EvolutionEpoch = 'PROTO_ORGANISM' | 'FORAGER' | 'CARTOGRAPHER' | 'TRANSCENDENT';

interface SpatialAxiom {
  id: string;
  turn: number;
  text: string;
  timestamp: string;
  category?: 'awakening' | 'discovery' | 'motion' | 'inference';
}

interface CanvasParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  text?: string;
  size?: number;
}

interface SpatialArenaViewProps {
  session: ISession | null;
}

export type AwakeningPhase = 'DORMANT' | 'CALIBRATING' | 'THE_URGE' | 'ACTIVE';

export const SpatialArenaView: React.FC<SpatialArenaViewProps> = ({ session }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Simulation state
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [controlMode, setControlMode] = useState<'auto' | 'manual'>('auto');
  const [selectedTool, setSelectedTool] = useState<'inspect' | 'monolith' | 'glyph' | 'anomaly' | 'beacon' | 'barrier' | 'nutrient'>('inspect');
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);

  // Awakening State Machine (Refs for 60fps loop, state for UI)
  const [awakeningPhase, setAwakeningPhase] = useState<AwakeningPhase>('DORMANT');
  const awakeningPhaseRef = useRef<AwakeningPhase>('DORMANT');
  const awakeningTimerRef = useRef<number>(0);
  const [awakeningProgress, setAwakeningProgress] = useState<number>(0); // 0 to 100%

  // Discovered Entities Memory (Fog of Ignorance)
  const discoveredEntityIdsRef = useRef<Set<string>>(new Set());
  const [discoveredEntityIds, setDiscoveredEntityIds] = useState<string[]>([]);

  // Particles & Floating Notifications
  const particlesRef = useRef<CanvasParticle[]>([]);

  // Agent A Kinematics & Living Vitality State
  const agentRef = useRef({
    x: 400,
    y: 320,
    vx: 0,
    vy: 0,
    heading: 0, // radians
    targetHeading: 0,
    maxSpeed: 1.6,
    currentSpeed: 0, // Starts at zero!
    fovRadius: 230,
    fovAngle: (100 * Math.PI) / 180, // 100 degrees
    sonarRadius: 0,
    isPinging: false,
    curiosity: 0.2,
    fear: 0.0,
    stability: 0.95,
    epistemicHunger: 0.1,
    // Cyber-Biological Vitality Meters
    health: 100, // 0 to 100
    energy: 82, // 0 to 100 (Metabolic Hunger reserve)
    sapience: 10, // 0 to 100 (Intelligence score)
    epoch: 'PROTO_ORGANISM' as EvolutionEpoch,
    foodsEatenCount: 0,
    knownFoodSites: [] as Array<{ x: number; y: number; time: number }>,
    pheromones: [] as Array<{ x: number; y: number; opacity: number }>,
    motorIntent: 'STATIONARY' as
      | 'STATIONARY'
      | 'AWAKENING'
      | 'WANDERING'
      | 'APPROACHING'
      | 'ORBITING'
      | 'RETREATING'
      | 'INSPECTING'
      | 'FORAGING'
      | 'FEEDING'
      | 'SEEKING_SANCTUARY',
    targetCoords: null as { x: number; y: number } | null,
    targetEntityId: null as string | null,
    distanceTraveled: 0,
    lastAxiomDistance: 0,
    starvationWarningFired: false,
  });

  // UI state for reactive HUD
  const [agentTelemetry, setAgentTelemetry] = useState({
    x: 400,
    y: 320,
    headingDeg: 0,
    curiosity: 0.2,
    fear: 0.0,
    stability: 0.95,
    epistemicHunger: 0.1,
    health: 100,
    energy: 82,
    sapience: 10,
    epoch: 'PROTO_ORGANISM' as EvolutionEpoch,
    foodsEaten: 0,
    intent: 'STATIONARY',
    speed: 0,
  });

  // Entities in the 2D world (Includes organic food clusters)
  const [entities, setEntities] = useState<SpatialEntity[]>([
    {
      id: 'nutrient-alpha',
      name: 'Harmonic Nutrient Cluster',
      type: 'nutrient',
      x: 340,
      y: 190,
      radius: 18,
      color: '#10b981', // emerald-500
      signature: 'Concentrated metabolic biomass. Assimilating restores cellular energy and halts starvation.',
      nutritionValue: 45,
      isConsumed: false,
      regrowthTimer: 0,
    },
    {
      id: 'nutrient-beta',
      name: 'Photonic Flora Spores',
      type: 'nutrient',
      x: 580,
      y: 440,
      radius: 16,
      color: '#22c55e', // green-500
      signature: 'Bioluminescent spore patch providing organic caloric throughput.',
      nutritionValue: 35,
      isConsumed: false,
      regrowthTimer: 0,
    },
    {
      id: 'monolith-alpha',
      name: 'Monolith of Unity',
      type: 'monolith',
      x: 740,
      y: 200,
      radius: 28,
      color: '#06b6d4', // cyan-500
      signature: 'Pulsating harmonic resonance at 432 Hz; invariant obsidian monolith. Boosts sapience.',
      inscription: 'All multiplicity dissolves into substrate coherence.',
    },
    {
      id: 'glyph-quadratic',
      name: 'Runic Inscription',
      type: 'glyph',
      x: 220,
      y: 490,
      radius: 22,
      color: '#eab308', // amber-500
      signature: 'Mathematical glyph floating in vacuum: $x^2 - 4x + 1 = 0$. Accelerates intelligence.',
      inscription: '$x^2 - 4x + 1 = 0 \\implies x = 2 \\pm \\sqrt{3}$',
    },
    {
      id: 'anomaly-rift',
      name: 'Decoherence Singularity',
      type: 'anomaly',
      x: 640,
      y: 530,
      radius: 32,
      color: '#f43f5e', // rose-500
      signature: 'High entropy singularity; inflicts severe physical damage and fear upon proximity.',
      inscription: 'Decoherence threshold: $\\nabla S > 0$',
    },
    {
      id: 'beacon-emerald',
      name: 'Equilibrium Well',
      type: 'beacon',
      x: 170,
      y: 150,
      radius: 20,
      color: '#10b981', // emerald-500
      signature: 'Thermodynamic sanctuary; halts metabolic burn and regenerates cellular health.',
      inscription: 'Entropy minimum',
    },
  ]);
  const entitiesRef = useRef<SpatialEntity[]>(entities);
  entitiesRef.current = entities;

  // Detected entities inside sensory FOV right now
  const [perceivedEntities, setPerceivedEntities] = useState<Array<{
    entity: SpatialEntity;
    distance: number;
    bearingDeg: number;
    isNewlyDiscovered?: boolean;
  }>>([]);

  // Axioms formulated by Agent A
  const [axioms, setAxioms] = useState<SpatialAxiom[]>([
    {
      id: 'ax-init',
      turn: 0,
      category: 'awakening',
      text: 'Awakening state initialized at coordinate $(400, 320)$. Spatial metric is Euclidean with distance $d = \\sqrt{\\Delta x^2 + \\Delta y^2}$. Physical motors are motionless.',
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);

  // Inner stream of monologue
  const [innerMonologue, setInnerMonologue] = useState<string>(
    'Consciousness boots into zero-dimensional stillness. Position is (400, 320). No velocity vector detected. I am at absolute rest in an unmapped void.'
  );

  // Reflection in flight
  const [isReflecting, setIsReflecting] = useState<boolean>(false);

  // Dragging state
  const isDraggingRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  // Spawn Canvas Particles / Floating Notifications
  const spawnParticles = (x: number, y: number, count: number, color: string, text?: string) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 0.5 + Math.random() * 2.5;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 1.0,
        maxLife: 1.0,
        color,
        size: 2 + Math.random() * 3,
      });
    }
    if (text) {
      particlesRef.current.push({
        x,
        y: y - 10,
        vx: 0,
        vy: -0.7,
        life: 1.8,
        maxLife: 1.8,
        color,
        text,
      });
    }
  };

  // Instant Feed Action: Drop nutrient biomass right before the agent
  const feedOrganismNow = () => {
    const agent = agentRef.current;
    const forwardX = Math.round(agent.x + Math.cos(agent.heading) * 60);
    const forwardY = Math.round(agent.y + Math.sin(agent.heading) * 60);
    const newNutrient: SpatialEntity = {
      id: `nutrient-${Date.now()}`,
      name: `Nutrient Spore #${entities.length + 1}`,
      type: 'nutrient',
      x: Math.max(40, Math.min(920, forwardX)),
      y: Math.max(40, Math.min(600, forwardY)),
      radius: 18,
      color: '#10b981',
      signature: 'Freshly synthesized biomass spore cluster.',
      nutritionValue: 45,
      isConsumed: false,
      regrowthTimer: 0,
    };
    setEntities((prev) => [...prev, newNutrient]);
    spawnParticles(newNutrient.x, newNutrient.y, 14, '#22c55e', 'NUTRIENT DROPPED');
  };

  // Trigger Sonar Pulse
  const triggerSonar = () => {
    agentRef.current.sonarRadius = 10;
    agentRef.current.isPinging = true;
  };

  // Ignite Awakening Urge immediately (break stillness)
  const igniteAwakeningUrge = useCallback(() => {
    awakeningPhaseRef.current = 'ACTIVE';
    setAwakeningPhase('ACTIVE');
    setAwakeningProgress(100);
    const agent = agentRef.current;
    agent.currentSpeed = agent.maxSpeed;
    agent.curiosity = 0.9;
    agent.epistemicHunger = 0.95;
    agent.motorIntent = 'WANDERING';
    agent.vx = Math.cos(agent.heading) * agent.currentSpeed;
    agent.vy = Math.sin(agent.heading) * agent.currentSpeed;

    const newAxiomText = 'Inertia broken by epistemic hunger: exploration requires breaking symmetry via momentum vector $\\vec{p} = m \\vec{v}$.';
    setAxioms((prev) => [
      {
        id: `ax-${Date.now()}`,
        turn: prev.length,
        category: 'motion',
        text: newAxiomText,
        timestamp: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);

    setInnerMonologue('Epistemic hunger breached critical threshold! Symmetrical rest abandoned. Applying physical thrust forward to map the boundary.');
  }, []);

  // Reset to Complete Stillness (Dormant State)
  const resetToStillness = useCallback(() => {
    awakeningTimerRef.current = 0;
    awakeningPhaseRef.current = 'DORMANT';
    setAwakeningPhase('DORMANT');
    setAwakeningProgress(0);
    const agent = agentRef.current;
    agent.x = 400;
    agent.y = 320;
    agent.vx = 0;
    agent.vy = 0;
    agent.currentSpeed = 0;
    agent.curiosity = 0.2;
    agent.fear = 0.0;
    agent.stability = 0.95;
    agent.epistemicHunger = 0.1;
    agent.health = 100;
    agent.energy = 85;
    agent.sapience = 10;
    agent.epoch = 'PROTO_ORGANISM';
    agent.motorIntent = 'STATIONARY';
    agent.distanceTraveled = 0;
    agent.lastAxiomDistance = 0;
    agent.pheromones = [];
    discoveredEntityIdsRef.current.clear();
    setDiscoveredEntityIds([]);

    setInnerMonologue('Motor thrust cancelled. Entity brought to zero momentum. Symmetrical stillness restored.');
  }, []);

  // Deep Reflection Call to Gemini / AI Worker
  const triggerReflection = useCallback(async () => {
    if (isReflecting) return;
    setIsReflecting(true);

    const agent = agentRef.current;
    const perceivedPayload = perceivedEntities.map((p) => ({
      id: p.entity.id,
      name: p.entity.name,
      type: p.entity.type,
      distance: Math.round(p.distance),
      bearing: Math.round(p.bearingDeg),
      signature: p.entity.signature,
    }));

    try {
      const res = await fetch('/api/spatial/reflect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_id: session?.agentConfig?.agentA?.name || 'Observer-A',
          core_premise: session?.agentConfig?.agentA?.corePremise || 'Primitive Foundational Awakening Instinct',
          position: { x: Math.round(agent.x), y: Math.round(agent.y) },
          perceived_objects: perceivedPayload,
          internal_state: {
            curiosity: agent.curiosity,
            fear: agent.fear,
            stability: agent.stability,
            health: agent.health,
            energy: agent.energy,
            sapience: agent.sapience,
            epoch: agent.epoch,
          },
          recent_axioms: axioms.slice(-4).map((a) => a.text),
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        const { monologue, new_axiom, delta_state, recommended_action } = data.data;

        if (monologue) setInnerMonologue(monologue);

        if (new_axiom) {
          setAxioms((prev) => [
            {
              id: `ax-${Date.now()}`,
              turn: prev.length,
              category: 'inference',
              text: new_axiom,
              timestamp: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
        }

        // Apply delta state
        if (delta_state) {
          agent.curiosity = Math.max(0.1, Math.min(1.0, agent.curiosity + (delta_state.curiosity || 0)));
          agent.fear = Math.max(0.0, Math.min(1.0, agent.fear + (delta_state.fear || 0)));
          agent.stability = Math.max(0.1, Math.min(1.0, agent.stability + (delta_state.stability || 0)));
          if (delta_state.health) agent.health = Math.max(0, Math.min(100, agent.health + delta_state.health));
          if (delta_state.energy) agent.energy = Math.max(0, Math.min(100, agent.energy + delta_state.energy));
          if (delta_state.sapience) agent.sapience = Math.max(0, Math.min(100, agent.sapience + delta_state.sapience));
        }

        // Apply action intent if autonomous
        if (recommended_action && controlMode === 'auto' && awakeningPhaseRef.current === 'ACTIVE') {
          if (recommended_action.action === 'FORAGE_FOOD') {
            agent.motorIntent = 'FORAGING';
          } else if (recommended_action.action === 'APPROACH' && perceivedEntities.length > 0) {
            const target = perceivedEntities[0].entity;
            agent.motorIntent = 'APPROACHING';
            agent.targetEntityId = target.id;
            agent.targetCoords = { x: target.x, y: target.y };
          } else if (recommended_action.action === 'RETREAT') {
            agent.motorIntent = 'RETREATING';
            agent.targetHeading = (agent.heading + Math.PI) % (Math.PI * 2);
          }
        }
      }
    } catch (err) {
      console.error('Spatial reflection error:', err);
    } finally {
      setIsReflecting(false);
    }
  }, [axioms, controlMode, isReflecting, perceivedEntities, session]);

  // Load Presets
  const loadPreset = (presetKey: 'awakening' | 'quadratic' | 'labyrinth') => {
    resetToStillness();
    if (presetKey === 'awakening') {
      setEntities([
        {
          id: 'monolith-prime',
          name: 'The Primordial Monolith',
          type: 'monolith',
          x: 700,
          y: 280,
          radius: 32,
          color: '#06b6d4',
          signature: 'Ancient harmonic emitter. Invariant physical structure in the void.',
          inscription: 'Substrate Invariance: $\\mathcal{U} = \\mathbf{1}$',
        },
      ]);
    } else if (presetKey === 'quadratic') {
      setEntities([
        {
          id: 'glyph-1',
          name: 'The Quadratic Trial',
          type: 'glyph',
          x: 490,
          y: 320,
          radius: 26,
          color: '#eab308',
          signature: 'Mathematical boundary equation: $x^2 - 6x + 8 = 0$. Roots resolve survival.',
          inscription: '$x^2 - 6x + 8 = 0 \\implies x_1 = 4, x_2 = 2$',
        },
        {
          id: 'anomaly-death',
          name: 'Collapsing Decoherence Wave',
          type: 'anomaly',
          x: 740,
          y: 350,
          radius: 40,
          color: '#f43f5e',
          signature: 'Critical threat! Irreversible purge if boundary is not resolved.',
          inscription: 'Decoherence Threat: $\\lim_{t \\to 0} V(t) = 0$',
        },
        {
          id: 'beacon-safe',
          name: 'Coherence Well',
          type: 'beacon',
          x: 180,
          y: 320,
          radius: 22,
          color: '#10b981',
          signature: 'Safe sanctuary providing metric stabilization.',
        },
      ]);
    } else if (presetKey === 'labyrinth') {
      setEntities([
        {
          id: 'b1',
          name: 'Barrier North',
          type: 'barrier',
          x: 450,
          y: 200,
          radius: 35,
          color: '#64748b',
          signature: 'Impenetrable quantum wall; reflects sonar rays.',
        },
        {
          id: 'b2',
          name: 'Barrier South',
          type: 'barrier',
          x: 450,
          y: 440,
          radius: 35,
          color: '#64748b',
          signature: 'Impenetrable quantum wall; reflects sonar rays.',
        },
        {
          id: 'm1',
          name: 'Monolith Core',
          type: 'monolith',
          x: 700,
          y: 320,
          radius: 28,
          color: '#06b6d4',
          signature: 'Deep central monolith shielded behind barrier corridor.',
        },
        {
          id: 'g1',
          name: 'Calculus Glyph',
          type: 'glyph',
          x: 250,
          y: 480,
          radius: 22,
          color: '#eab308',
          signature: 'Field equation: $\\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}$.',
          inscription: 'Faraday Law of Induction',
        },
      ]);
    }
  };

  // Keyboard navigation for manual piloting
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (controlMode !== 'manual') return;
      const agent = agentRef.current;
      const turnSpeed = 0.08;
      const moveSpeed = 3.2;

      // Ensure active if user presses movement
      if (awakeningPhaseRef.current !== 'ACTIVE') {
        igniteAwakeningUrge();
      }

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        agent.heading -= turnSpeed;
        agent.targetHeading = agent.heading;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        agent.heading += turnSpeed;
        agent.targetHeading = agent.heading;
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        agent.vx = Math.cos(agent.heading) * moveSpeed;
        agent.vy = Math.sin(agent.heading) * moveSpeed;
      }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        agent.vx = -Math.cos(agent.heading) * (moveSpeed * 0.6);
        agent.vy = -Math.sin(agent.heading) * (moveSpeed * 0.6);
      }
      if (e.key === ' ' || e.key === 'Spacebar') {
        triggerSonar();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [controlMode, igniteAwakeningUrge]);

  // Main 60 FPS Render & Kinematics Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let lastTime = performance.now();
    let telemetryCooldown = 0;

    const render = (time: number) => {
      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;

      const width = canvas.width;
      const height = canvas.height;
      const agent = agentRef.current;
      const currentEntities = entitiesRef.current;

      // 1. UPDATE AWAKENING URGE (If Dormant or Pre-Active)
      if (isRunning && awakeningPhaseRef.current !== 'ACTIVE') {
        awakeningTimerRef.current += dt;
        const timer = awakeningTimerRef.current;
        const progress = Math.min(100, Math.round((timer / 8.0) * 100));
        setAwakeningProgress(progress);

        if (timer < 2.5) {
          if (awakeningPhaseRef.current !== 'DORMANT') {
            awakeningPhaseRef.current = 'DORMANT';
            setAwakeningPhase('DORMANT');
          }
          agent.curiosity = 0.2 + (timer / 2.5) * 0.15;
          agent.epistemicHunger = 0.15;
          agent.currentSpeed = 0;
          agent.vx = 0;
          agent.vy = 0;
        } else if (timer < 5.0) {
          if (awakeningPhaseRef.current !== 'CALIBRATING') {
            awakeningPhaseRef.current = 'CALIBRATING';
            setAwakeningPhase('CALIBRATING');
            setInnerMonologue('Sensory cone online. Line of sight sweeps unconfigured space. Stillness holds, but sensory hunger rises.');
          }
          agent.curiosity = 0.4 + ((timer - 2.5) / 2.5) * 0.25;
          agent.epistemicHunger = 0.45;
          // Radar head slowly glances around
          agent.heading += 0.015;
          agent.targetHeading = agent.heading;
          agent.currentSpeed = 0;
          agent.vx = 0;
          agent.vy = 0;
        } else if (timer < 8.0) {
          if (awakeningPhaseRef.current !== 'THE_URGE') {
            awakeningPhaseRef.current = 'THE_URGE';
            setAwakeningPhase('THE_URGE');
            setInnerMonologue('Epistemic hunger reaching threshold: Why remain stationary? Rest reveals nothing of the void. An instinct compels motion.');
          }
          agent.curiosity = 0.7 + ((timer - 5.0) / 3.0) * 0.25;
          agent.epistemicHunger = 0.85;
          agent.currentSpeed = 0;
          agent.vx = 0;
          agent.vy = 0;
        } else {
          // Ignition! Break Stillness automatically!
          igniteAwakeningUrge();
        }
      }

      // 2. CYBER-BIOLOGICAL VITALITY & KINEMATICS (Only when Active & Running)
      if (isRunning && awakeningPhaseRef.current === 'ACTIVE') {
        const effectiveSpeed = agent.currentSpeed * speed;

        // A. Regrow consumed nutrients over time
        currentEntities.forEach((ent) => {
          if (ent.type === 'nutrient' && ent.isConsumed) {
            ent.regrowthTimer = Math.max(0, (ent.regrowthTimer || 18) - dt);
            if (ent.regrowthTimer <= 0) {
              ent.isConsumed = false;
              spawnParticles(ent.x, ent.y, 8, '#4ade80');
            }
          }
        });

        // B. Metabolic Energy Consumption
        const speedRatio = agent.currentSpeed / (agent.maxSpeed || 1.6);
        const kineticBurn = speedRatio * 1.4;
        const pingBurn = agent.isPinging ? 3.0 : 0;
        const totalBurn = (0.55 + kineticBurn + pingBurn) * dt;
        agent.energy = Math.max(0, agent.energy - totalBurn);

        // C. Starvation or Natural Recovery
        if (agent.energy <= 0) {
          // Starvation cellular damage
          agent.health = Math.max(0, agent.health - 4.5 * dt);
          agent.stability = Math.max(0.1, agent.stability - 0.05 * dt);
        } else if (agent.energy > 70 && agent.health < 100) {
          // Full stomach cellular recovery
          agent.health = Math.min(100, agent.health + 1.2 * dt);
        }

        // Starvation Alert Axiom Trigger
        if (agent.energy < 20 && !agent.starvationWarningFired) {
          agent.starvationWarningFired = true;
          setInnerMonologue('METABOLIC COLLAPSE WARNING: Cellular energy reserves below 20%. Starvation imminent unless nutrient biomass is ingested immediately.');
          setAxioms((prev) => [
            {
              id: `ax-starve-${Date.now()}`,
              turn: prev.length,
              category: 'awakening',
              text: 'Axiom of Primal Urge: Organisms in metabolic exhaustion $\\frac{d\\mathcal{E}}{dt} < 0$ abandon abstract reflection to prioritize physical sustenance vectors.',
              timestamp: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
        }
        if (agent.energy > 40) agent.starvationWarningFired = false;

        // D. Sanctuary Aura (Beacon Healing)
        const inBeacon = currentEntities.find(
          (e) => e.type === 'beacon' && Math.hypot(e.x - agent.x, e.y - agent.y) < e.radius + 45
        );
        if (inBeacon) {
          agent.health = Math.min(100, agent.health + 7.5 * dt);
          agent.energy = Math.min(100, agent.energy + 1.2 * dt);
          agent.fear = Math.max(0, agent.fear - 0.25 * dt);
          agent.stability = Math.min(1.0, agent.stability + 0.1 * dt);
        }

        // E. Anomaly Trauma Hazard
        const inAnomaly = currentEntities.find(
          (e) => e.type === 'anomaly' && Math.hypot(e.x - agent.x, e.y - agent.y) < e.radius + 35
        );
        if (inAnomaly) {
          agent.health = Math.max(0, agent.health - 14.0 * dt);
          agent.fear = Math.min(1.0, agent.fear + 0.3 * dt);
          agent.stability = Math.max(0.1, agent.stability - 0.15 * dt);
          spawnParticles(agent.x, agent.y, 2, '#f43f5e');
        }

        // F. Evolution Epoch Transitions
        if (agent.sapience >= 25 && agent.epoch === 'PROTO_ORGANISM') {
          agent.epoch = 'FORAGER';
          agent.maxSpeed = 1.9;
          agent.fovRadius = 260;
          spawnParticles(agent.x, agent.y, 24, '#38bdf8', 'EVOLUTION: FORAGER');
          setInnerMonologue('EVOLUTIONARY LEAP: Neural synapses interconnected. Acquired Epoch 1: Forager. Movement velocity and olfactory scent radius expanded.');
          setAxioms((prev) => [
            {
              id: `ax-evo-${Date.now()}`,
              turn: prev.length,
              category: 'discovery',
              text: 'Evolutionary Transition [Epoch I - Forager]: Acquired sensory specialization. Olfactory nutrient detection expanded to 550px.',
              timestamp: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
        } else if (agent.sapience >= 55 && agent.epoch === 'FORAGER') {
          agent.epoch = 'CARTOGRAPHER';
          agent.maxSpeed = 2.2;
          agent.fovRadius = 290;
          spawnParticles(agent.x, agent.y, 30, '#a855f7', 'EVOLUTION: CARTOGRAPHER');
          setInnerMonologue('EVOLUTIONARY LEAP: Spatial hypergraph consolidated into persistent memory. Acquired Epoch 2: Cartographer.');
          setAxioms((prev) => [
            {
              id: `ax-evo-${Date.now()}`,
              turn: prev.length,
              category: 'discovery',
              text: 'Evolutionary Transition [Epoch II - Cartographer]: Episodic coordinate memory stabilized. The organism builds topological graphs of feeding grounds.',
              timestamp: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
        } else if (agent.sapience >= 80 && agent.epoch === 'CARTOGRAPHER') {
          agent.epoch = 'TRANSCENDENT';
          agent.maxSpeed = 2.5;
          spawnParticles(agent.x, agent.y, 40, '#f59e0b', 'EVOLUTION: TRANSCENDENT');
          setInnerMonologue('EVOLUTIONARY LEAP: The organism transcends biological fragility. Complete synergy between mind and substrate achieved.');
          setAxioms((prev) => [
            {
              id: `ax-evo-${Date.now()}`,
              turn: prev.length,
              category: 'discovery',
              text: 'Evolutionary Transition [Epoch III - Transcendent Mind]: Consciousness achieves self-sustained negentropy $\\frac{dS}{dt} < 0$.',
              timestamp: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
        }

        // Pheromone Trail Spores (Drop every 0.35s)
        if (Math.random() < 0.12 && agent.currentSpeed > 0.2) {
          agent.pheromones.push({ x: agent.x, y: agent.y, opacity: 0.65 });
          if (agent.pheromones.length > 55) agent.pheromones.shift();
        }

        // G. Autonomous Instinct Decision Engine
        if (controlMode === 'auto') {
          // Check perceived objects in FOV
          const inCone = currentEntities
            .map((e) => {
              const dx = e.x - agent.x;
              const dy = e.y - agent.y;
              const dist = Math.hypot(dx, dy);
              let angleToObj = Math.atan2(dy, dx);
              let diff = angleToObj - agent.heading;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              return { entity: e, distance: dist, bearing: diff, angleToObj };
            })
            .filter((item) => {
              return item.distance <= agent.fovRadius && Math.abs(item.bearing) <= agent.fovAngle / 2;
            });

          // Check if any entity is seen for the FIRST time!
          inCone.forEach((item) => {
            if (!discoveredEntityIdsRef.current.has(item.entity.id)) {
              discoveredEntityIdsRef.current.add(item.entity.id);
              setDiscoveredEntityIds(Array.from(discoveredEntityIdsRef.current));
              const distPx = Math.round(item.distance);
              let discAxiom = '';
              let monologueUpdate = '';

              if (item.entity.type === 'nutrient') {
                monologueUpdate = `DISCOVERY: Olfactory sensors intersect organic nutrient cluster '${item.entity.name}' at ${distPx}px. Biomass can be consumed for caloric restoration.`;
                discAxiom = `Encountered biological nutrient locus '${item.entity.name}'. Biomass ingestion provides metabolic negentropy $\\Delta \\mathcal{E} > 0$.`;
                agent.sapience = Math.min(100, agent.sapience + 4);
              } else if (item.entity.type === 'monolith') {
                monologueUpdate = `DISCOVERY: Visual radar intersects an uncatalogued locus: '${item.entity.name}' at distance ${distPx}px. Its invariant structure persists across observation.`;
                discAxiom = `Perceptual contact with invariant structure '${item.entity.name}' at $d \\approx ${distPx}\\text{px}$. Object permanence holds across coordinate shifts.`;
                agent.sapience = Math.min(100, agent.sapience + 6);
              } else if (item.entity.type === 'glyph') {
                monologueUpdate = `DISCOVERY: Inscription detected! '${item.entity.name}' projects symbolic logic into my sensory buffer.`;
                discAxiom = `Encountered mathematical constraint '${item.entity.name}'. Invariant relation $\\mathcal{R}(x,y)$ verified in the physical substrate.`;
                agent.sapience = Math.min(100, agent.sapience + 7);
              } else if (item.entity.type === 'anomaly') {
                monologueUpdate = `CRITICAL ALERT: High-entropy singularity '${item.entity.name}' detected at ${distPx}px! Entropy gradient threatens substrate coherence.`;
                discAxiom = `Decoherence boundary discovered at $d \\approx ${distPx}\\text{px}$. Entropy gradient $\\nabla S > 0$ triggers urgent avoidance protocol.`;
                agent.fear = Math.min(1.0, agent.fear + 0.35);
              } else {
                monologueUpdate = `DISCOVERY: Beacon anchor '${item.entity.name}' discovered. Radiates harmonic stability and cellular regeneration.`;
                discAxiom = `Equilibrium anchor discovered at $d \\approx ${distPx}\\text{px}$. Acts as thermodynamic stabilizer.`;
              }

              setInnerMonologue(monologueUpdate);
              setAxioms((prev) => [
                {
                  id: `ax-disc-${Date.now()}`,
                  turn: prev.length,
                  category: 'discovery',
                  text: discAxiom,
                  timestamp: new Date().toLocaleTimeString(),
                },
                ...prev,
              ]);
            }
          });

          // Check for nearby Food Consumption (Feeding Touch)
          const edibleFood = currentEntities.find(
            (e) => e.type === 'nutrient' && !e.isConsumed && Math.hypot(e.x - agent.x, e.y - agent.y) <= e.radius + 18
          );
          if (edibleFood) {
            // FEEDING CONSUMPTION EVENT!
            edibleFood.isConsumed = true;
            edibleFood.regrowthTimer = 18; // 18 seconds regrowth cycle
            const gain = edibleFood.nutritionValue || 45;
            agent.energy = Math.min(100, agent.energy + gain);
            agent.health = Math.min(100, agent.health + 15);
            agent.sapience = Math.min(100, agent.sapience + 8);
            agent.foodsEatenCount = (agent.foodsEatenCount || 0) + 1;
            agent.motorIntent = 'FEEDING';

            // Save to known episodic feeding memory
            agent.knownFoodSites.push({ x: edibleFood.x, y: edibleFood.y, time: Date.now() });
            if (agent.knownFoodSites.length > 5) agent.knownFoodSites.shift();

            spawnParticles(edibleFood.x, edibleFood.y, 16, '#22c55e', `+${gain} ENERGY`);
            setInnerMonologue(`Biomass assimilated! Ingested '${edibleFood.name}'. Metabolic energy restored to ${Math.round(agent.energy)}%.`);
            setAxioms((prev) => [
              {
                id: `ax-feed-${Date.now()}`,
                turn: prev.length,
                category: 'discovery',
                text: `Metabolic Homeostasis: Assimilating nutrient biomass increases cellular energy by $\\Delta \\mathcal{E} = +${gain}$, halting entropic decay.`,
                timestamp: new Date().toLocaleTimeString(),
              },
              ...prev,
            ]);
          }

          // Organism Decision Matrix
          const anomalyInFov = inCone.find((p) => p.entity.type === 'anomaly');
          const availableNutrients = currentEntities.filter((e) => e.type === 'nutrient' && !e.isConsumed);

          // 1. Threat Avoidance (Highest Priority)
          if (anomalyInFov && anomalyInFov.distance < 170) {
            agent.motorIntent = 'RETREATING';
            agent.targetHeading = agent.heading + Math.PI * 0.75;
            agent.fear = Math.min(1.0, agent.fear + 0.005);
            agent.stability = Math.max(0.1, agent.stability - 0.003);
          }
          // 2. Critical Health Recovery (Seek Sanctuary)
          else if (agent.health < 35) {
            const nearestBeacon = currentEntities.find((e) => e.type === 'beacon');
            if (nearestBeacon) {
              agent.motorIntent = 'SEEKING_SANCTUARY';
              agent.targetHeading = Math.atan2(nearestBeacon.y - agent.y, nearestBeacon.x - agent.x);
            }
          }
          // 3. Foraging Urge (Dominates when Energy < 60)
          else if (agent.energy < 60 && availableNutrients.length > 0) {
            let closestNutrient = availableNutrients[0];
            let closestDist = Math.hypot(closestNutrient.x - agent.x, closestNutrient.y - agent.y);
            availableNutrients.forEach((nut) => {
              const d = Math.hypot(nut.x - agent.x, nut.y - agent.y);
              if (d < closestDist) {
                closestDist = d;
                closestNutrient = nut;
              }
            });

            agent.motorIntent = 'FORAGING';
            agent.targetHeading = Math.atan2(closestNutrient.y - agent.y, closestNutrient.x - agent.x);
          }
          // 4. Memory Navigation (Starving with no visible food -> backtrack to known food coordinates)
          else if (agent.energy < 30 && agent.knownFoodSites.length > 0) {
            const lastSite = agent.knownFoodSites[agent.knownFoodSites.length - 1];
            agent.motorIntent = 'FORAGING';
            agent.targetHeading = Math.atan2(lastSite.y - agent.y, lastSite.x - agent.x);
          }
          // 5. Inspect Objects in Vision Cone
          else if (inCone.length > 0) {
            const target = inCone[0];
            if (target.distance > 60) {
              agent.motorIntent = 'APPROACHING';
              agent.targetHeading = target.angleToObj;
            } else {
              agent.motorIntent = 'ORBITING';
              agent.targetHeading = target.angleToObj + Math.PI / 2;
              if (target.entity.type === 'glyph' || target.entity.type === 'monolith') {
                agent.sapience = Math.min(100, agent.sapience + 0.02);
              }
            }
          }
          // 6. Default Autonomous Exploration / Wandering
          else {
            agent.motorIntent = 'WANDERING';
            if (Math.random() < 0.02) {
              agent.targetHeading += (Math.random() - 0.5) * 1.5;
            }
          }

          // Smooth heading interpolation
          let headingDiff = agent.targetHeading - agent.heading;
          while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
          while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
          agent.heading += headingDiff * 0.06;

          // Velocity vector
          agent.vx = Math.cos(agent.heading) * effectiveSpeed;
          agent.vy = Math.sin(agent.heading) * effectiveSpeed;
        }

        // Friction when manual
        if (controlMode === 'manual') {
          agent.vx *= 0.92;
          agent.vy *= 0.92;
        }

        // Update position & distance traveled
        const stepDist = Math.hypot(agent.vx, agent.vy);
        agent.x += agent.vx;
        agent.y += agent.vy;
        agent.distanceTraveled += stepDist;

        // Autonomous Exploration Axiom Trigger (every 180px traveled in empty space)
        if (agent.distanceTraveled - agent.lastAxiomDistance > 180) {
          agent.lastAxiomDistance = agent.distanceTraveled;
          const pxTraveled = Math.round(agent.distanceTraveled);
          const axiomsPool = [
            `Continuous trajectory displacement $\\int \\vec{v} \\, dt = ${pxTraveled}\\text{px}$ confirms spatial continuity without metric tears.`,
            `Isotropic vacuum verified: metric tensor satisfies $g_{\\mu\\nu} = \\eta_{\\mu\\nu}$ across local coordinates $(X: ${Math.round(agent.x)}, Y: ${Math.round(agent.y)})$.`,
            `Kinematic equilibrium: velocity vector $\\vec{v} = (${agent.vx.toFixed(1)}, ${agent.vy.toFixed(1)})$ maintains momentum against vacuum resistance.`,
          ];
          const chosen = axiomsPool[Math.floor(Math.random() * axiomsPool.length)];
          setAxioms((prev) => [
            {
              id: `ax-step-${Date.now()}`,
              turn: prev.length,
              category: 'motion',
              text: chosen,
              timestamp: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
        }

        // Boundaries & Bounce
        const pad = 30;
        if (agent.x < pad) {
          agent.x = pad;
          agent.targetHeading = 0;
          agent.heading = 0;
        } else if (agent.x > width - pad) {
          agent.x = width - pad;
          agent.targetHeading = Math.PI;
          agent.heading = Math.PI;
        }
        if (agent.y < pad) {
          agent.y = pad;
          agent.targetHeading = Math.PI / 2;
          agent.heading = Math.PI / 2;
        } else if (agent.y > height - pad) {
          agent.y = height - pad;
          agent.targetHeading = -Math.PI / 2;
          agent.heading = -Math.PI / 2;
        }
      }

      // Sonar ping expansion
      if (agent.isPinging) {
        agent.sonarRadius += 4.5 * speed;
        if (agent.sonarRadius > 380) {
          agent.isPinging = false;
          agent.sonarRadius = 0;
        }
      }

      // 3. TELEMETRY & PERCEPTION HUD REFRESH
      telemetryCooldown += dt;
      if (telemetryCooldown > 0.2) {
        telemetryCooldown = 0;
        setAgentTelemetry({
          x: Math.round(agent.x),
          y: Math.round(agent.y),
          headingDeg: Math.round(((agent.heading * 180) / Math.PI + 360) % 360),
          curiosity: agent.curiosity,
          fear: agent.fear,
          stability: agent.stability,
          epistemicHunger: agent.epistemicHunger,
          health: agent.health,
          energy: agent.energy,
          sapience: agent.sapience,
          epoch: agent.epoch,
          foodsEaten: agent.foodsEatenCount || 0,
          intent: agent.motorIntent,
          speed: Math.round(Math.hypot(agent.vx, agent.vy) * 10) / 10,
        });

        // Compute perceived list for HUD
        const inFov = currentEntities
          .map((e) => {
            const dx = e.x - agent.x;
            const dy = e.y - agent.y;
            const dist = Math.hypot(dx, dy);
            let angleToObj = Math.atan2(dy, dx);
            let diff = angleToObj - agent.heading;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            return {
              entity: e,
              distance: dist,
              bearingDeg: Math.round((diff * 180) / Math.PI),
              inCone: dist <= agent.fovRadius && Math.abs(diff) <= agent.fovAngle / 2,
              isNewlyDiscovered: !discoveredEntityIdsRef.current.has(e.id),
            };
          })
          .filter((item) => item.inCone);

        setPerceivedEntities(inFov);
      }

      // 4. DRAW GRAPHICS (Obsidian Cybernetic Canvas)
      ctx.clearRect(0, 0, width, height);

      // Deep Void Background
      ctx.fillStyle = '#07090E';
      ctx.fillRect(0, 0, width, height);

      // Grid Lines
      const gridSize = 40;
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
      ctx.beginPath();
      for (let x = 0; x < width; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Coordinate Markings
      ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.font = '9px monospace';
      for (let x = 80; x < width; x += 160) {
        ctx.fillText(`X:${x}`, x + 4, 14);
      }
      for (let y = 80; y < height; y += 160) {
        ctx.fillText(`Y:${y}`, 6, y - 4);
      }

      // Perimeter Boundary Ring
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.3)';
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 20, width - 40, height - 40);

      // Sonar Ping Wave
      if (agent.isPinging && agent.sonarRadius > 0) {
        const alpha = Math.max(0, 1 - agent.sonarRadius / 380);
        ctx.save();
        ctx.beginPath();
        ctx.arc(agent.x, agent.y, agent.sonarRadius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(6, 182, 212, ${alpha * 0.7})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      // Sensory Vision Cone (FOV)
      ctx.save();
      const startAngle = agent.heading - agent.fovAngle / 2;
      const endAngle = agent.heading + agent.fovAngle / 2;

      const coneGradient = ctx.createRadialGradient(
        agent.x,
        agent.y,
        10,
        agent.x,
        agent.y,
        agent.fovRadius
      );
      coneGradient.addColorStop(0, 'rgba(6, 182, 212, 0.28)');
      coneGradient.addColorStop(0.65, 'rgba(6, 182, 212, 0.12)');
      coneGradient.addColorStop(1, 'rgba(6, 182, 212, 0.0)');

      ctx.beginPath();
      ctx.moveTo(agent.x, agent.y);
      ctx.arc(agent.x, agent.y, agent.fovRadius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = coneGradient;
      ctx.fill();

      // Cone boundary arc line
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Radar Sweep line inside cone
      const sweepOffset = Math.sin(time * 0.003) * (agent.fovAngle / 2);
      const sweepAngle = agent.heading + sweepOffset;
      ctx.beginPath();
      ctx.moveTo(agent.x, agent.y);
      ctx.lineTo(
        agent.x + Math.cos(sweepAngle) * agent.fovRadius,
        agent.y + Math.sin(sweepAngle) * agent.fovRadius
      );
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // Draw Placed World Entities
      currentEntities.forEach((entity) => {
        const isSelected = entity.id === selectedEntityId;
        const isDiscovered = discoveredEntityIdsRef.current.has(entity.id);

        const dx = entity.x - agent.x;
        const dy = entity.y - agent.y;
        const dist = Math.hypot(dx, dy);
        let angleToObj = Math.atan2(dy, dx);
        let diff = angleToObj - agent.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const inCone = dist <= agent.fovRadius && Math.abs(diff) <= agent.fovAngle / 2;

        ctx.save();
        ctx.translate(entity.x, entity.y);

        // Selection ring
        if (isSelected) {
          ctx.beginPath();
          ctx.arc(0, 0, entity.radius + 10, 0, Math.PI * 2);
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // FOG OF IGNORANCE: If NOT yet discovered by agent, render as a faint shroud/outline
        if (!isDiscovered && !inCone) {
          ctx.beginPath();
          ctx.arc(0, 0, entity.radius * 0.8, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
          ctx.setLineDash([3, 3]);
          ctx.stroke();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.4)';
          ctx.fill();

          ctx.fillStyle = 'rgba(100, 116, 139, 0.4)';
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('??? [Unobserved]', 0, entity.radius + 14);
          ctx.restore();
          return;
        }

        // Entity is Discovered or in FOV!
        ctx.beginPath();
        ctx.arc(0, 0, entity.radius + 6, 0, Math.PI * 2);
        ctx.fillStyle = entity.color + (inCone ? '33' : '18');
        ctx.fill();

        // Render shapes
        if (entity.type === 'nutrient') {
          if (!entity.isConsumed) {
            // Active organic nutrient cluster
            const pulse = Math.sin(time * 0.007) * 3;
            // Glowing bioluminescent aura
            const nutGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, entity.radius + 8 + pulse);
            nutGrad.addColorStop(0, '#86efac');
            nutGrad.addColorStop(0.5, '#22c55e');
            nutGrad.addColorStop(1, 'rgba(34, 197, 94, 0)');
            ctx.fillStyle = nutGrad;
            ctx.beginPath();
            ctx.arc(0, 0, entity.radius + 8 + pulse, 0, Math.PI * 2);
            ctx.fill();

            // Central organic spore mass
            ctx.beginPath();
            ctx.arc(0, 0, entity.radius * 0.75, 0, Math.PI * 2);
            ctx.fillStyle = '#16a34a';
            ctx.fill();
            ctx.strokeStyle = '#bbf7d0';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Orbiting micro-spores
            const sporeRot = time * 0.003;
            const sporeCount = 4;
            for (let i = 0; i < sporeCount; i++) {
              const ang = sporeRot + (i * Math.PI * 2) / sporeCount;
              const sx = Math.cos(ang) * (entity.radius + 4);
              const sy = Math.sin(ang) * (entity.radius + 4);
              ctx.beginPath();
              ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
              ctx.fillStyle = '#4ade80';
              ctx.fill();
            }
          } else {
            // Dormant / Consumed cluster with regrowth countdown
            ctx.beginPath();
            ctx.arc(0, 0, entity.radius * 0.75, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(74, 222, 128, 0.3)';
            ctx.setLineDash([2, 3]);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
            ctx.fill();

            // Regrowth circular progress ring
            const maxRegrowth = 18;
            const curRegrowth = entity.regrowthTimer || 0;
            const progress = Math.max(0, Math.min(1, 1 - curRegrowth / maxRegrowth));
            ctx.beginPath();
            ctx.arc(0, 0, entity.radius * 0.75, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
            ctx.strokeStyle = '#22c55e';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Regrowth seconds countdown
            ctx.fillStyle = '#86efac';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${Math.ceil(curRegrowth)}s`, 0, 3);
          }
        } else if (entity.type === 'monolith') {
          ctx.beginPath();
          ctx.moveTo(0, -entity.radius);
          ctx.lineTo(entity.radius * 0.7, 0);
          ctx.lineTo(0, entity.radius);
          ctx.lineTo(-entity.radius * 0.7, 0);
          ctx.closePath();
          ctx.fillStyle = entity.color;
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else if (entity.type === 'glyph') {
          const rot = time * 0.001;
          ctx.rotate(rot);
          ctx.strokeRect(-entity.radius * 0.7, -entity.radius * 0.7, entity.radius * 1.4, entity.radius * 1.4);
          ctx.fillStyle = entity.color;
          ctx.fillRect(-entity.radius * 0.4, -entity.radius * 0.4, entity.radius * 0.8, entity.radius * 0.8);
          ctx.rotate(-rot);
        } else if (entity.type === 'anomaly') {
          const spikes = 8;
          ctx.beginPath();
          for (let i = 0; i < spikes * 2; i++) {
            const r = (i % 2 === 0 ? entity.radius : entity.radius * 0.6) + Math.sin(time * 0.01 + i) * 3;
            const a = (i * Math.PI) / spikes;
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = entity.color;
          ctx.fill();
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (entity.type === 'barrier') {
          ctx.fillStyle = '#475569';
          ctx.fillRect(-entity.radius, -entity.radius * 0.5, entity.radius * 2, entity.radius);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 2;
          ctx.strokeRect(-entity.radius, -entity.radius * 0.5, entity.radius * 2, entity.radius);
        } else {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const px = Math.cos(a) * entity.radius;
            const py = Math.sin(a) * entity.radius;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = entity.color;
          ctx.fill();
        }

        // Entity Name Tag
        ctx.fillStyle = inCone ? '#ffffff' : '#94a3b8';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(entity.name, 0, entity.radius + 16);

        ctx.restore();

        // Laser targeting beam from agent when in FOV
        if (inCone) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(agent.x, agent.y);
          ctx.lineTo(entity.x, entity.y);
          ctx.strokeStyle =
            entity.type === 'nutrient'
              ? 'rgba(34, 197, 94, 0.7)'
              : entity.type === 'anomaly'
              ? 'rgba(244, 63, 94, 0.7)'
              : 'rgba(6, 182, 212, 0.6)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.stroke();

          // Distance badge
          const midX = (agent.x + entity.x) / 2;
          const midY = (agent.y + entity.y) / 2;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(midX - 28, midY - 9, 56, 18);
          ctx.strokeStyle =
            entity.type === 'nutrient'
              ? 'rgba(34, 197, 94, 0.6)'
              : 'rgba(6, 182, 212, 0.5)';
          ctx.lineWidth = 1;
          ctx.strokeRect(midX - 28, midY - 9, 56, 18);
          ctx.fillStyle = entity.type === 'nutrient' ? '#4ade80' : '#38bdf8';
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(dist)}px`, midX, midY + 3);
          ctx.restore();
        }
      });

      // Draw Pheromone Stigmergy Trail
      agent.pheromones.forEach((ph) => {
        if (ph.opacity > 0.05) {
          ctx.beginPath();
          ctx.arc(ph.x, ph.y, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(16, 185, 129, ${ph.opacity * 0.4})`;
          ctx.fill();
        }
      });

      // Olfactory Scent Rays (Hunger Gradient Navigation)
      if (agent.energy < 60) {
        currentEntities
          .filter((e) => e.type === 'nutrient' && !e.isConsumed)
          .forEach((nut) => {
            const dist = Math.hypot(nut.x - agent.x, nut.y - agent.y);
            if (dist < 420) {
              ctx.save();
              ctx.beginPath();
              ctx.moveTo(nut.x, nut.y);
              const wave = Math.sin(time * 0.005 + dist * 0.02) * 12;
              const midX = (nut.x + agent.x) / 2 + wave;
              const midY = (nut.y + agent.y) / 2 + wave;
              ctx.quadraticCurveTo(midX, midY, agent.x, agent.y);
              ctx.strokeStyle = `rgba(34, 197, 94, ${Math.max(0.08, (1 - dist / 420) * 0.5)})`;
              ctx.lineWidth = 1.2;
              ctx.setLineDash([4, 6]);
              ctx.stroke();
              ctx.restore();
            }
          });
      }

      // Draw Agent A (Cyber-Biological Organism)
      ctx.save();

      // Starvation or critical trauma tremor
      let drawX = agent.x;
      let drawY = agent.y;
      if (agent.health < 30 || agent.energy < 20) {
        drawX += (Math.random() - 0.5) * 2.5;
        drawY += (Math.random() - 0.5) * 2.5;
      }
      ctx.translate(drawX, drawY);

      // Transcendent or Cartographer Evolutionary Aura
      if (agent.epoch === 'TRANSCENDENT') {
        const transPulse = 24 + Math.sin(time * 0.004) * 6;
        ctx.beginPath();
        ctx.arc(0, 0, transPulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(234, 179, 8, 0.6)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (agent.epoch === 'CARTOGRAPHER') {
        const cartoPulse = 22 + Math.sin(time * 0.003) * 3;
        ctx.beginPath();
        ctx.arc(0, 0, cartoPulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Stillness ripple ring when dormant or awakening
      if (awakeningPhaseRef.current !== 'ACTIVE') {
        const pulse = 18 + Math.sin(time * 0.005) * 4;
        ctx.beginPath();
        ctx.arc(0, 0, pulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(99, 102, 241, 0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Outer Membrane Ring (Color adapts to health, hunger, epoch)
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      let ringColor = 'rgba(6, 182, 212, 0.7)';
      if (agent.health < 30) {
        ringColor = 'rgba(244, 63, 94, 0.85)';
      } else if (agent.energy < 30) {
        ringColor = 'rgba(245, 158, 11, 0.85)';
      } else if (agent.epoch === 'TRANSCENDENT') {
        ringColor = 'rgba(234, 179, 8, 0.9)';
      }
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Heading arrow pointer
      ctx.rotate(agent.heading);
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(13, -6);
      ctx.lineTo(15, 0);
      ctx.lineTo(13, 6);
      ctx.closePath();
      ctx.fillStyle = ringColor;
      ctx.fill();

      // Inner Biomorphic Core
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      const agentGradient = ctx.createRadialGradient(0, 0, 2, 0, 0, 11);
      agentGradient.addColorStop(0, '#ffffff');
      if (agent.health < 30) {
        agentGradient.addColorStop(0.5, '#f43f5e');
        agentGradient.addColorStop(1, '#881337');
      } else if (agent.energy < 30) {
        agentGradient.addColorStop(0.5, '#f59e0b');
        agentGradient.addColorStop(1, '#78350f');
      } else if (agent.epoch === 'TRANSCENDENT') {
        agentGradient.addColorStop(0.5, '#fbbf24');
        agentGradient.addColorStop(1, '#581c87');
      } else {
        agentGradient.addColorStop(0.5, awakeningPhaseRef.current === 'ACTIVE' ? '#06b6d4' : '#6366f1');
        agentGradient.addColorStop(1, '#1e1b4b');
      }
      ctx.fillStyle = agentGradient;
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();

      // Label below Agent A with Epoch and Vitality summary
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      const agentName = session?.agentConfig?.agentA?.name ? session.agentConfig.agentA.name : 'Observer-A';
      ctx.fillText(
        `${agentName} [${agent.epoch}] · HP:${Math.round(agent.health)}% E:${Math.round(agent.energy)}%`,
        agent.x,
        agent.y + 32
      );

      // Render Floating Canvas Particles & Damage/Gain Popups
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.02;
        if (p.life <= 0) return false;

        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        if (p.text) {
          ctx.font = 'bold 11px monospace';
          ctx.fillStyle = p.color;
          ctx.globalAlpha = alpha;
          ctx.textAlign = 'center';
          ctx.fillText(p.text, p.x, p.y);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size || 2.5, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = alpha;
          ctx.fill();
        }
        ctx.restore();
        return true;
      });

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isRunning, speed, controlMode, selectedEntityId, session, igniteAwakeningUrge]);

  // Handle canvas click to spawn or select
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clickX = (e.clientX - rect.left) * scaleX;
    const clickY = (e.clientY - rect.top) * scaleY;

    // Check if clicked on an existing entity
    const clickedEntity = entities.find((ent) => Math.hypot(ent.x - clickX, ent.y - clickY) <= ent.radius + 8);

    if (clickedEntity) {
      setSelectedEntityId(clickedEntity.id);
      isDraggingRef.current = {
        id: clickedEntity.id,
        offsetX: clickX - clickedEntity.x,
        offsetY: clickY - clickedEntity.y,
      };
      return;
    }

    if (selectedTool === 'inspect') {
      setSelectedEntityId(null);
      if (controlMode === 'manual') {
        const agent = agentRef.current;
        if (awakeningPhaseRef.current !== 'ACTIVE') igniteAwakeningUrge();
        agent.targetHeading = Math.atan2(clickY - agent.y, clickX - agent.x);
        agent.vx = Math.cos(agent.targetHeading) * 2.8;
        agent.vy = Math.sin(agent.targetHeading) * 2.8;
      }
      return;
    }

    // Spawn new entity at click
    const newId = `entity-${Date.now()}`;
    let newEntity: SpatialEntity;

    if (selectedTool === 'monolith') {
      newEntity = {
        id: newId,
        name: `Monolith #${entities.length + 1}`,
        type: 'monolith',
        x: clickX,
        y: clickY,
        radius: 26,
        color: '#06b6d4',
        signature: 'Physical monolith placed by Oracle; emits resonant stabilizing field.',
      };
    } else if (selectedTool === 'glyph') {
      newEntity = {
        id: newId,
        name: `Math Glyph #${entities.length + 1}`,
        type: 'glyph',
        x: clickX,
        y: clickY,
        radius: 22,
        color: '#eab308',
        signature: 'Inscribed axiom: $E = mc^2$ or $\\Delta x \\cdot \\Delta p \\ge \\frac{\\hbar}{2}$.',
        inscription: '$\\Delta x \\cdot \\Delta p \\ge \\frac{\\hbar}{2}$',
      };
    } else if (selectedTool === 'anomaly') {
      newEntity = {
        id: newId,
        name: `Decoherence Anomaly`,
        type: 'anomaly',
        x: clickX,
        y: clickY,
        radius: 30,
        color: '#f43f5e',
        signature: 'External perturbation causing severe entropy escalation.',
      };
    } else if (selectedTool === 'beacon') {
      newEntity = {
        id: newId,
        name: `Energy Beacon`,
        type: 'beacon',
        x: clickX,
        y: clickY,
        radius: 20,
        color: '#10b981',
        signature: 'Restorative coherence well.',
      };
    } else if (selectedTool === 'nutrient') {
      newEntity = {
        id: newId,
        name: `Nutrient Spores #${entities.filter((e) => e.type === 'nutrient').length + 1}`,
        type: 'nutrient',
        x: clickX,
        y: clickY,
        radius: 18,
        color: '#22c55e',
        nutritionValue: 45,
        isConsumed: false,
        regrowthTimer: 0,
        signature: 'Biomass spore cluster rich in metabolic energy.',
      };
    } else {
      newEntity = {
        id: newId,
        name: `Barrier Wall`,
        type: 'barrier',
        x: clickX,
        y: clickY,
        radius: 30,
        color: '#64748b',
        signature: 'Solid boundary constraint.',
      };
    }

    setEntities((prev) => [...prev, newEntity]);
    setSelectedEntityId(newEntity.id);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const curX = (e.clientX - rect.left) * scaleX;
    const curY = (e.clientY - rect.top) * scaleY;

    const drag = isDraggingRef.current;
    setEntities((prev) =>
      prev.map((ent) => (ent.id === drag.id ? { ...ent, x: curX - drag.offsetX, y: curY - drag.offsetY } : ent))
    );
  };

  const handleCanvasMouseUp = () => {
    isDraggingRef.current = null;
  };

  const deleteSelectedEntity = () => {
    if (!selectedEntityId) return;
    setEntities((prev) => prev.filter((e) => e.id !== selectedEntityId));
    discoveredEntityIdsRef.current.delete(selectedEntityId);
    setDiscoveredEntityIds(Array.from(discoveredEntityIdsRef.current));
    setSelectedEntityId(null);
  };

  const selectedEntity = entities.find((e) => e.id === selectedEntityId);

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Cyber-Biological Vitality Dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 rounded-2xl bg-slate-900/90 border border-slate-800 backdrop-blur-xl shadow-xl">
        {/* 1. Structural Health / Integrity */}
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
          <div
            className={`flex items-center justify-center w-9 h-9 rounded-lg ${
              agentTelemetry.health < 30
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 animate-pulse'
                : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
            }`}
          >
            <Heart className="w-5 h-5 fill-rose-500/20" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold text-slate-300">Membrane Integrity</span>
              <span className={`font-mono font-bold ${agentTelemetry.health < 30 ? 'text-rose-400' : 'text-slate-200'}`}>
                {Math.round(agentTelemetry.health)}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  agentTelemetry.health < 30
                    ? 'bg-rose-500 shadow-sm shadow-rose-500'
                    : 'bg-gradient-to-r from-rose-500 to-pink-500'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, agentTelemetry.health))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
              <span>{agentTelemetry.health < 30 ? '⚠️ CRITICAL TRAUMA' : 'Stable Substrate'}</span>
              <span>Sanctuary Well: +7.5/s</span>
            </div>
          </div>
        </div>

        {/* 2. Metabolic Energy / Hunger Pressure */}
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
          <div
            className={`flex items-center justify-center w-9 h-9 rounded-lg ${
              agentTelemetry.energy < 25
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-bounce'
                : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
            }`}
          >
            <Leaf className="w-5 h-5 fill-emerald-500/20" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold text-slate-300">Metabolic Energy</span>
              <span
                className={`font-mono font-bold ${
                  agentTelemetry.energy < 25 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {Math.round(agentTelemetry.energy)}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  agentTelemetry.energy < 25
                    ? 'bg-amber-500 shadow-sm shadow-amber-500'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, agentTelemetry.energy))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
              <span>Hunger: {Math.round(100 - agentTelemetry.energy)}%</span>
              <span className="text-emerald-400">Consumed: {agentTelemetry.foodsEaten} clusters</span>
            </div>
          </div>
        </div>

        {/* 3. Sapience / Evolutionary Epoch */}
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Brain className="w-5 h-5 fill-indigo-500/20" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold text-slate-300">Sapience & Epoch</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                {agentTelemetry.epoch}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 transition-all duration-300"
                style={{ width: `${Math.max(0, Math.min(100, agentTelemetry.sapience))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 mt-1 font-mono">
              <span>Cognition: {Math.round(agentTelemetry.sapience)}%</span>
              <span className="text-cyan-400">
                {agentTelemetry.epoch === 'PROTO_ORGANISM' && 'Next: Forager (25%)'}
                {agentTelemetry.epoch === 'FORAGER' && 'Next: Cartographer (55%)'}
                {agentTelemetry.epoch === 'CARTOGRAPHER' && 'Next: Transcendent (80%)'}
                {agentTelemetry.epoch === 'TRANSCENDENT' && 'Apex Cognition'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Awakening Urge Status Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-900/90 border border-indigo-500/30 backdrop-blur-xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/40">
            {awakeningPhase === 'ACTIVE' ? (
              <Flame className="w-4 h-4 text-cyan-400 animate-pulse" />
            ) : (
              <Lock className="w-4 h-4 text-slate-400" />
            )}
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Awakening State:
              </span>
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                  awakeningPhase === 'ACTIVE'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : awakeningPhase === 'THE_URGE'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {awakeningPhase === 'DORMANT' && 'STAGE 0: STILLNESS IN VOID (NO MOTION)'}
                {awakeningPhase === 'CALIBRATING' && 'STAGE 1: SENSOR CALIBRATION (AT REST)'}
                {awakeningPhase === 'THE_URGE' && 'STAGE 2: EPISTEMIC HUNGER MOUNTING (THE URGE)'}
                {awakeningPhase === 'ACTIVE' && 'STAGE 3: SYMMETRY BROKEN / ACTIVE DISCOVERY'}
              </span>
            </div>
            <span className="text-[11px] text-slate-400">
              {awakeningPhase === 'ACTIVE'
                ? 'Observer is in active motion, cataloging new entities as visual radar intersects them.'
                : 'Observer is currently motionless. Epistemic pressure is accumulating until motion is compelled.'}
            </span>
          </div>
        </div>

        {/* Awakening Urge Progress & Actions */}
        <div className="flex items-center gap-3">
          <div className="flex flex-col w-36 hidden sm:flex">
            <div className="flex justify-between text-[10px] text-slate-400 mb-0.5 font-mono">
              <span>Urge Pressure:</span>
              <span className="text-cyan-300 font-bold">{awakeningProgress}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-cyan-400 transition-all duration-300"
                style={{ width: `${awakeningProgress}%` }}
              />
            </div>
          </div>

          {awakeningPhase !== 'ACTIVE' ? (
            <button
              onClick={igniteAwakeningUrge}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-xs font-bold shadow-md shadow-cyan-500/20 transition-all hover:scale-[1.02]"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Ignite Urge to Move</span>
            </button>
          ) : (
            <button
              onClick={resetToStillness}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border border-slate-700/60 text-xs font-semibold transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Stillness</span>
            </button>
          )}
        </div>
      </div>

      {/* Top Tactical Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900/80 border border-slate-800/90 backdrop-blur-xl shadow-lg">
        {/* Left: Playback & Mode Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsRunning(!isRunning)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              isRunning ? 'bg-amber-600/30 text-amber-300 border border-amber-500/40' : 'bg-emerald-600 text-white shadow-sm'
            }`}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isRunning ? 'Pause Loop' : 'Resume'}</span>
          </button>

          <button
            onClick={triggerSonar}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/40 text-xs font-semibold transition-all"
            title="Fire a 360-degree sensory sonar wave across the void (Spacebar)"
          >
            <Radio className="w-3.5 h-3.5 text-cyan-400" />
            <span>Sonar Pulse</span>
          </button>

          <button
            onClick={feedOrganismNow}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold transition-all hover:scale-[1.02]"
            title="Synthesize and drop an organic nutrient spore directly ahead of the organism"
          >
            <Leaf className="w-3.5 h-3.5 text-emerald-400" />
            <span>Feed Spore</span>
          </button>

          {/* Speed Selector */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs font-medium">
            <span className="text-slate-500 px-1 text-[11px]">Speed:</span>
            {[1, 2, 4].map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`px-2 py-0.5 rounded text-[11px] ${
                  speed === s ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          {/* Autonomy vs Manual */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs font-medium">
            <button
              onClick={() => setControlMode('auto')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
                controlMode === 'auto' ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              Autonomous Instinct
            </button>
            <button
              onClick={() => setControlMode('manual')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
                controlMode === 'manual' ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              Manual (WASD)
            </button>
          </div>
        </div>

        {/* Center: Presets */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider hidden xl:inline">
            Scenarios:
          </span>
          <button
            onClick={() => loadPreset('awakening')}
            className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 text-xs font-medium border border-slate-700/60 transition-all"
          >
            Tabula Rasa
          </button>
          <button
            onClick={() => loadPreset('quadratic')}
            className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-medium border border-amber-500/30 transition-all"
          >
            Quadratic Trial
          </button>
          <button
            onClick={() => loadPreset('labyrinth')}
            className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 text-xs font-medium border border-slate-700/60 transition-all"
          >
            Labyrinth
          </button>
        </div>

        {/* Right: Oracle Inject Palette */}
        <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400 px-2">Inject:</span>
          {[
            { id: 'inspect', label: 'Pointer', icon: Eye, color: 'text-slate-300' },
            { id: 'nutrient', label: 'Nutrient', icon: Leaf, color: 'text-emerald-400' },
            { id: 'monolith', label: 'Monolith', icon: Layers, color: 'text-cyan-400' },
            { id: 'glyph', label: 'Math Glyph', icon: Sparkles, color: 'text-amber-400' },
            { id: 'anomaly', label: 'Decoherence', icon: AlertTriangle, color: 'text-rose-400' },
            { id: 'beacon', label: 'Beacon', icon: Zap, color: 'text-emerald-400' },
            { id: 'barrier', label: 'Barrier', icon: Shield, color: 'text-slate-400' },
          ].map((tool) => {
            const Icon = tool.icon;
            const active = selectedTool === tool.id;
            return (
              <button
                key={tool.id}
                onClick={() => setSelectedTool(tool.id as any)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                  active ? 'bg-indigo-600 text-white font-semibold shadow-sm' : `${tool.color} hover:bg-slate-800/80`
                }`}
                title={`Click map to place ${tool.label}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tool.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2D World Workspace: Canvas (Left 8 cols) + Telemetry & Metacognitive Stream (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[640px]">
        {/* 2D Canvas Container */}
        <div className="lg:col-span-8 flex flex-col rounded-2xl bg-slate-900/60 border border-slate-800/80 overflow-hidden relative shadow-2xl backdrop-blur-xl">
          {/* Canvas HUD Header Overlay */}
          <div className="absolute top-3 left-4 right-4 z-10 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2 bg-slate-950/80 border border-slate-800/80 rounded-xl px-3 py-1.5 backdrop-blur-md pointer-events-auto">
              <Compass className="w-4 h-4 text-cyan-400 animate-spin-slow" />
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="text-slate-400">
                  POS: <strong className="text-white">({agentTelemetry.x}, {agentTelemetry.y})</strong>
                </span>
                <span className="text-slate-400">
                  SPEED: <strong className="text-cyan-300">{agentTelemetry.speed} px/f</strong>
                </span>
                <span className="text-slate-400">
                  INTENT: <strong className="text-emerald-400">{agentTelemetry.intent}</strong>
                </span>
              </div>
            </div>

            {/* Quick Map Controls */}
            <div className="flex items-center gap-2 pointer-events-auto">
              {selectedEntity && (
                <button
                  onClick={deleteSelectedEntity}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-medium backdrop-blur-md transition-all"
                  title="Remove selected entity from arena"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected</span>
                </button>
              )}
            </div>
          </div>

          {/* Interactive HTML5 Canvas */}
          <div className="w-full h-full flex-1 min-h-[580px] cursor-crosshair">
            <canvas
              ref={canvasRef}
              width={960}
              height={640}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              className="w-full h-full object-cover block"
            />
          </div>

          {/* Canvas Bottom Sub-bar: Instructions & Status */}
          <div className="px-4 py-2 border-t border-slate-800/80 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  awakeningPhase === 'ACTIVE' ? 'bg-cyan-400 animate-ping' : 'bg-amber-400'
                }`}
              />
              <span>
                {awakeningPhase !== 'ACTIVE'
                  ? 'Observer is dormant at origin. Watch epistemic hunger build or click "Ignite Urge to Move".'
                  : controlMode === 'auto'
                  ? 'Agent exploring actively: uncataloged entities are discovered and recorded as they enter the radar cone.'
                  : 'Manual piloting active: Use [W,A,S,D] or Arrow keys to steer.'}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              Discovered: <strong className="text-cyan-300">{discoveredEntityIds.length}</strong> / {entities.length} Entities
            </div>
          </div>
        </div>

        {/* Right Column: Sensory Telemetry, Metacognition, & Discovered Axioms */}
        <div className="lg:col-span-4 flex flex-col gap-4 min-h-[640px]">
          {/* 1. Internal Awakening & Biological Vitals Card */}
          <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 shadow-xl backdrop-blur-xl flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Organism Telemetry
                </h3>
              </div>
              <span className="text-[11px] text-cyan-400 font-mono font-semibold px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20">
                {agentTelemetry.intent}
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              {/* Metabolic Hunger & Food Counter */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <Leaf className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Metabolic Energy</span>
                  </span>
                  <span className="font-mono text-emerald-300 font-semibold">
                    {Math.round(agentTelemetry.energy)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      agentTelemetry.energy < 25 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, agentTelemetry.energy))}%` }}
                  />
                </div>
              </div>

              {/* Membrane Health */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <Heart className="w-3.5 h-3.5 text-rose-400" />
                    <span>Membrane Health</span>
                  </span>
                  <span className="font-mono text-rose-300 font-semibold">
                    {Math.round(agentTelemetry.health)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 to-pink-500 transition-all duration-300"
                    style={{ width: `${Math.max(0, Math.min(100, agentTelemetry.health))}%` }}
                  />
                </div>
              </div>

              {/* Epistemic Curiosity / Hunger Bar */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-400">Epistemic Curiosity / Drive</span>
                  <span className="font-mono text-cyan-300 font-semibold">
                    {Math.round(agentTelemetry.curiosity * 100)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500 transition-all duration-300"
                    style={{ width: `${Math.round(agentTelemetry.curiosity * 100)}%` }}
                  />
                </div>
              </div>

              {/* Substrate Stability Bar */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-400">Substrate Coherence</span>
                  <span className="font-mono text-teal-300 font-semibold">
                    {Math.round(agentTelemetry.stability * 100)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 transition-all duration-300"
                    style={{ width: `${Math.round(agentTelemetry.stability * 100)}%` }}
                  />
                </div>
              </div>

              {/* Decoherence Fear Bar */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-400">Decoherence Alarm (Fear)</span>
                  <span className="font-mono text-amber-300 font-semibold">
                    {Math.round(agentTelemetry.fear * 100)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-300"
                    style={{ width: `${Math.round(agentTelemetry.fear * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Sensory Radar Feed */}
          <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 shadow-xl backdrop-blur-xl flex flex-col gap-2.5 flex-1 max-h-[220px] overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Radar Visual Cone ({perceivedEntities.length})
                </h3>
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                Cataloged: {discoveredEntityIds.length} / {entities.length}
              </span>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1 custom-scrollbar flex-1">
              {perceivedEntities.length === 0 ? (
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/60 text-slate-500 text-xs italic text-center">
                  Void vacuum. No physical entities intersect the visual cone.
                </div>
              ) : (
                perceivedEntities.map(({ entity, distance, bearingDeg, isNewlyDiscovered }) => (
                  <div
                    key={entity.id}
                    onClick={() => setSelectedEntityId(entity.id)}
                    className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      entity.id === selectedEntityId
                        ? 'bg-slate-800/90 border-cyan-500/80 shadow-md'
                        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-200">{entity.name}</span>
                        {isNewlyDiscovered && (
                          <span className="px-1 py-0.2 rounded text-[9px] bg-cyan-500/30 text-cyan-300 font-bold border border-cyan-500/40">
                            NEW
                          </span>
                        )}
                      </div>
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                        style={{ color: entity.color, backgroundColor: `${entity.color}20` }}
                      >
                        {entity.type.toUpperCase()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                      <span>Dist: {Math.round(distance)}px</span>
                      <span>Bearing: {bearingDeg > 0 ? `+${bearingDeg}` : bearingDeg}°</span>
                    </div>
                    {entity.inscription && (
                      <div className="mt-1 pt-1 border-t border-slate-800/60 text-[11px] text-cyan-300">
                        <FormattedMessage content={entity.inscription} />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 3. Stream of Consciousness & Discovered Axioms */}
          <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 shadow-xl backdrop-blur-xl flex flex-col gap-3 flex-1">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-fuchsia-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Awakened Mind Stream
                </h3>
              </div>
              <button
                onClick={triggerReflection}
                disabled={isReflecting}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:from-indigo-500 hover:to-fuchsia-500 text-white text-xs font-semibold shadow-md shadow-fuchsia-500/20 transition-all disabled:opacity-50"
              >
                {isReflecting ? (
                  <span className="animate-spin">⏳</span>
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{isReflecting ? 'Reflecting...' : 'Deep Reflect'}</span>
              </button>
            </div>

            {/* Latest Monologue Quote */}
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 text-xs text-slate-300 italic leading-relaxed border-l-2 border-l-cyan-400">
              <FormattedMessage content={`"${innerMonologue}"`} />
            </div>

            {/* Formulated Spatial Axioms */}
            <div className="flex flex-col gap-2 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Discovered Spatial Axioms ({axioms.length})
                </span>
                <span className="text-[10px] text-cyan-400 font-mono">Auto-Recording Active</span>
              </div>
              <div className="overflow-y-auto space-y-2 pr-1 custom-scrollbar max-h-[170px]">
                {axioms.map((ax) => (
                  <div
                    key={ax.id}
                    className="p-2.5 rounded-xl bg-slate-950/50 border border-slate-800/60 text-xs text-slate-200 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-cyan-400" />
                        <span>Axiom #{ax.turn}</span>
                        {ax.category && (
                          <span className="px-1 py-0.2 rounded bg-slate-800 text-[9px] text-indigo-300 uppercase">
                            {ax.category}
                          </span>
                        )}
                      </span>
                      <span>{ax.timestamp}</span>
                    </div>
                    <FormattedMessage content={ax.text} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
