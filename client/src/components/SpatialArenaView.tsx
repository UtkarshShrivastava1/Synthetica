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
  Droplets,
  Sprout,
  Mountain,
  Waves,
  Sun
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

  // Terrarium Ambient Spores / Fireflies Drifting Across the Biosphere
  const ambientSporesRef = useRef<
    Array<{ x: number; y: number; vx: number; vy: number; radius: number; pulse: number }>
  >(
    Array.from({ length: 32 }, () => ({
      x: Math.random() * 960,
      y: Math.random() * 640,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -0.08 - Math.random() * 0.2,
      radius: 1.2 + Math.random() * 2.2,
      pulse: Math.random() * Math.PI * 2,
    }))
  );

  // Agent A Kinematics & Living Vitality State (Earthly Organism Kinematics)
  const agentRef = useRef({
    x: 400,
    y: 320,
    vx: 0,
    vy: 0,
    heading: 0, // radians
    targetHeading: 0,
    maxSpeed: 0.72, // Reduced for natural, measured, realistic earthly locomotion
    currentSpeed: 0, // Starts at zero!
    targetSpeed: 0,
    bodySegments: [] as Array<{ x: number; y: number }>, // Articulated swimming/crawling segments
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
      name: 'Harmonic Spore Pod',
      type: 'nutrient',
      x: 340,
      y: 190,
      radius: 18,
      color: '#10b981', // emerald-500
      signature: 'Concentrated metabolic botanical biomass. Assimilating restores cellular energy and halts starvation.',
      nutritionValue: 45,
      isConsumed: false,
      regrowthTimer: 0,
    },
    {
      id: 'nutrient-beta',
      name: 'Wild Fern Spore Patch',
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
      name: 'Ancient Mossy Megalith',
      type: 'monolith',
      x: 740,
      y: 200,
      radius: 28,
      color: '#06b6d4', // cyan-500
      signature: 'Weathered moss-crested granite megalith humming at 432 Hz. Grounds spatial cognition.',
      inscription: 'All living multiplicity dissolves into substrate coherence.',
    },
    {
      id: 'glyph-quadratic',
      name: 'Ancient Bedrock Petroglyph',
      type: 'glyph',
      x: 220,
      y: 490,
      radius: 22,
      color: '#eab308', // amber-500
      signature: 'Ancient golden runes inscribed on shale: $x^2 - 4x + 1 = 0$. Accelerates sapience.',
      inscription: '$x^2 - 4x + 1 = 0 \\implies x = 2 \\pm \\sqrt{3}$',
    },
    {
      id: 'anomaly-rift',
      name: 'Volcanic Thermal Vent',
      type: 'anomaly',
      x: 640,
      y: 530,
      radius: 32,
      color: '#f43f5e', // rose-500
      signature: 'High thermal magma fissure; scorches membrane and triggers acute decoherence alarm.',
      inscription: 'Thermal flux boundary: $\\nabla T > 0$',
    },
    {
      id: 'beacon-emerald',
      name: 'Freshwater Spring Oasis',
      type: 'beacon',
      x: 170,
      y: 150,
      radius: 20,
      color: '#10b981', // emerald-500
      signature: 'Pristine subterranean spring oasis; restores cellular health and restores calm equilibrium.',
      inscription: 'Equilibrium sanctuary: $\\Delta S = 0$',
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
      text: 'Consciousness boots from damp terrarium humus at coordinate $(400, 320)$. Spatial metric is Euclidean. Organic appendages are at complete rest.',
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);

  // Inner stream of monologue
  const [innerMonologue, setInnerMonologue] = useState<string>(
    'Consciousness stirs within the fertile soil. Position is (400, 320). Gentle spores drift in the ambient canopy light. Appendages are calm; the world awaits discovery.'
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
    agent.targetSpeed = agent.maxSpeed;
    agent.currentSpeed = 0.25; // Gentle organic start
    agent.curiosity = 0.9;
    agent.epistemicHunger = 0.95;
    agent.motorIntent = 'WANDERING';
    agent.vx = Math.cos(agent.heading) * agent.currentSpeed;
    agent.vy = Math.sin(agent.heading) * agent.currentSpeed;
    agent.bodySegments = Array.from({ length: 6 }, () => ({ x: agent.x, y: agent.y }));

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
    agent.targetSpeed = 0;
    agent.bodySegments = [];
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

  // Load Earthly Biome Presets
  const loadPreset = (presetKey: 'awakening' | 'quadratic' | 'labyrinth') => {
    resetToStillness();
    if (presetKey === 'awakening') {
      // Pristine Glade Biome
      setEntities([
        {
          id: 'spore-glade-1',
          name: 'Verdant Spore Pod',
          type: 'nutrient',
          x: 480,
          y: 220,
          radius: 18,
          color: '#10b981',
          signature: 'Botanical flora pod rich in organic sugars and metabolic vitality.',
          nutritionValue: 45,
          isConsumed: false,
          regrowthTimer: 0,
        },
        {
          id: 'spore-glade-2',
          name: 'Wild Moss Cluster',
          type: 'nutrient',
          x: 320,
          y: 420,
          radius: 16,
          color: '#22c55e',
          signature: 'Damp humus moss patch providing steady nutrition.',
          nutritionValue: 35,
          isConsumed: false,
          regrowthTimer: 0,
        },
        {
          id: 'monolith-prime',
          name: 'The Primordial Megalith',
          type: 'monolith',
          x: 720,
          y: 280,
          radius: 32,
          color: '#06b6d4',
          signature: 'Weathered moss-covered bedrock boulder radiating stable terrestrial resonance.',
          inscription: 'Substrate Invariance: $\\mathcal{U} = \\mathbf{1}$',
        },
        {
          id: 'beacon-spring',
          name: 'Freshwater Spring Oasis',
          type: 'beacon',
          x: 200,
          y: 200,
          radius: 22,
          color: '#38bdf8',
          signature: 'Clear forest spring with restorative properties.',
        },
      ]);
    } else if (presetKey === 'quadratic') {
      // Enchanted Steppe Biome
      setEntities([
        {
          id: 'spore-steppe',
          name: 'Bioluminescent Fern Cluster',
          type: 'nutrient',
          x: 360,
          y: 210,
          radius: 18,
          color: '#10b981',
          signature: 'Rare high-yield steppe spores that satisfy epistemic and metabolic hunger.',
          nutritionValue: 50,
          isConsumed: false,
          regrowthTimer: 0,
        },
        {
          id: 'glyph-1',
          name: 'Steppe Petroglyph Tablet',
          type: 'glyph',
          x: 490,
          y: 320,
          radius: 26,
          color: '#eab308',
          signature: 'Mathematical boundary inscription: $x^2 - 6x + 8 = 0$. Roots resolve survival path.',
          inscription: '$x^2 - 6x + 8 = 0 \\implies x_1 = 4, x_2 = 2$',
        },
        {
          id: 'anomaly-death',
          name: 'Volcanic Magma Vent',
          type: 'anomaly',
          x: 740,
          y: 350,
          radius: 36,
          color: '#f43f5e',
          signature: 'Scorching lava fissure! Emits severe thermal waves.',
          inscription: 'Thermal Hazard: $\\lim_{t \\to 0} V(t) = 0$',
        },
        {
          id: 'beacon-safe',
          name: 'Steppe Spring Oasis',
          type: 'beacon',
          x: 180,
          y: 320,
          radius: 22,
          color: '#10b981',
          signature: 'Natural spring providing hydration and cellular protection.',
        },
      ]);
    } else if (presetKey === 'labyrinth') {
      // Stone Mangrove Biome
      setEntities([
        {
          id: 'spore-mangrove',
          name: 'Canopy Spore Pod',
          type: 'nutrient',
          x: 280,
          y: 320,
          radius: 18,
          color: '#10b981',
          signature: 'Forest fruit nourishing the organism amidst stone barriers.',
          nutritionValue: 45,
          isConsumed: false,
          regrowthTimer: 0,
        },
        {
          id: 'b1',
          name: 'Weathered Stratum Verge',
          type: 'barrier',
          x: 450,
          y: 200,
          radius: 35,
          color: '#64748b',
          signature: 'Ancient stone stratum wall in the soil.',
        },
        {
          id: 'b2',
          name: 'Basalt Rock Verge',
          type: 'barrier',
          x: 450,
          y: 440,
          radius: 35,
          color: '#64748b',
          signature: 'Impenetrable basalt stratum forming a natural gorge.',
        },
        {
          id: 'm1',
          name: 'Heartwood Megalith',
          type: 'monolith',
          x: 700,
          y: 320,
          radius: 28,
          color: '#06b6d4',
          signature: 'Central granite stone nestled deep within the mangrove grove.',
        },
        {
          id: 'g1',
          name: 'Fossilized Petroglyph',
          type: 'glyph',
          x: 250,
          y: 480,
          radius: 22,
          color: '#eab308',
          signature: 'Inscribed field equation: $\\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}$.',
          inscription: 'Faraday Law of Induction',
        },
      ]);
    }
  };

  // Keyboard navigation for manual piloting (Organic, measured speeds)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (controlMode !== 'manual') return;
      const agent = agentRef.current;
      const turnSpeed = 0.05;
      const moveSpeed = 1.0;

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
          agent.maxSpeed = 0.88;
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
          agent.maxSpeed = 1.05;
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
          agent.maxSpeed = 1.25;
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

          // Natural Organic Target Speeds based on intent
          let targetSpeed = 0.62;
          if (agent.motorIntent === 'FEEDING') targetSpeed = 0.16;
          else if (agent.motorIntent === 'INSPECTING' || agent.motorIntent === 'ORBITING') targetSpeed = 0.38;
          else if (agent.motorIntent === 'FORAGING') targetSpeed = 0.72;
          else if (agent.motorIntent === 'RETREATING') targetSpeed = 0.95;
          else if (agent.motorIntent === 'SEEKING_SANCTUARY') targetSpeed = 0.78;
          else targetSpeed = 0.55;

          targetSpeed = Math.min(targetSpeed, agent.maxSpeed);

          // Smooth natural acceleration / deceleration
          agent.currentSpeed += (targetSpeed - agent.currentSpeed) * 0.05 * speed;

          // Smooth heading interpolation (gentle organic banking)
          let headingDiff = agent.targetHeading - agent.heading;
          while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
          while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
          agent.heading += headingDiff * 0.038 * speed;

          // Velocity vector
          const effectiveSpeed = agent.currentSpeed * speed;
          agent.vx = Math.cos(agent.heading) * effectiveSpeed;
          agent.vy = Math.sin(agent.heading) * effectiveSpeed;
        }

        // Friction when manual
        if (controlMode === 'manual') {
          agent.vx *= 0.94;
          agent.vy *= 0.94;
        }

        // Update articulated trailing body segments for realistic animal locomotion
        if (!agent.bodySegments || agent.bodySegments.length === 0) {
          agent.bodySegments = Array.from({ length: 6 }, () => ({ x: agent.x, y: agent.y }));
        } else {
          let prevX = agent.x;
          let prevY = agent.y;
          agent.bodySegments.forEach((seg) => {
            const followRate = 0.35;
            seg.x += (prevX - seg.x) * followRate;
            seg.y += (prevY - seg.y) * followRate;
            prevX = seg.x;
            prevY = seg.y;
          });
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

      // 4. DRAW GRAPHICS (Earthly Cyber-Terrarium Biosphere)
      ctx.clearRect(0, 0, width, height);

      // Living Terrarium Earth Substrate
      const terrariumGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        60,
        width / 2,
        height / 2,
        Math.hypot(width / 2, height / 2)
      );
      terrariumGrad.addColorStop(0, '#0f2418'); // fertile moss forest basin
      terrariumGrad.addColorStop(0.45, '#0a1710'); // rich dark humus & loam
      terrariumGrad.addColorStop(0.85, '#07100b'); // deep mineral bedrock
      terrariumGrad.addColorStop(1, '#040906'); // edge soil
      ctx.fillStyle = terrariumGrad;
      ctx.fillRect(0, 0, width, height);

      // Topographical Elevation Contour Isolines (Geographical Elevation Map)
      ctx.save();
      const contourSteps = 5;
      for (let c = 1; c <= contourSteps; c++) {
        const factor = c / contourSteps;
        ctx.beginPath();
        const rx = (width / 2) * factor * 1.08;
        const ry = (height / 2) * factor * 1.12;
        const segments = 32;
        for (let s = 0; s <= segments; s++) {
          const theta = (s / segments) * Math.PI * 2;
          const wobble = Math.sin(theta * 3 + c * 1.5) * 16 + Math.cos(theta * 4) * 8;
          const px = width / 2 + Math.cos(theta) * (rx + wobble);
          const py = height / 2 + Math.sin(theta) * (ry + wobble);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = c % 2 === 0 ? 'rgba(52, 211, 153, 0.06)' : 'rgba(217, 119, 6, 0.04)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 8]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      // Soft Natural Soil Surveying Grid
      const gridSize = 48;
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.05)';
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

      // Delicate natural soil survey coordinates
      ctx.fillStyle = 'rgba(110, 160, 130, 0.25)';
      ctx.font = '9px monospace';
      for (let x = 96; x < width; x += 192) {
        ctx.fillText(`GEO:${x}`, x + 4, 15);
      }
      for (let y = 96; y < height; y += 192) {
        ctx.fillText(`ALT:${y}`, 6, y - 4);
      }

      // Volumetric Canopy Sunlight Beam from top-left foliage
      ctx.save();
      const sunbeam = ctx.createLinearGradient(0, 0, width * 0.75, height * 0.75);
      sunbeam.addColorStop(0, 'rgba(254, 240, 138, 0.04)');
      sunbeam.addColorStop(0.4, 'rgba(52, 211, 153, 0.015)');
      sunbeam.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = sunbeam;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // Atmospheric Drifting Bio-Spores & Fireflies
      ambientSporesRef.current.forEach((spore) => {
        spore.x += spore.vx;
        spore.y += spore.vy + Math.sin(time * 0.002 + spore.pulse) * 0.15;
        if (spore.x < 0) spore.x = width;
        if (spore.x > width) spore.x = 0;
        if (spore.y < 0) spore.y = height;
        if (spore.y > height) spore.y = 0;

        const glow = 0.2 + Math.sin(time * 0.003 + spore.pulse) * 0.2;
        ctx.beginPath();
        ctx.arc(spore.x, spore.y, spore.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(167, 243, 208, ${glow})`;
        ctx.fill();
      });

      // Perimeter Terrarium Boundary Ring (Earthen Stone Verge)
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 16, width - 32, height - 32);

      // Sonar Echo Pulse Wave (Biological Sensory Echolocation)
      if (agent.isPinging && agent.sonarRadius > 0) {
        const alpha = Math.max(0, 1 - agent.sonarRadius / 380);
        ctx.save();
        ctx.beginPath();
        ctx.arc(agent.x, agent.y, agent.sonarRadius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(52, 211, 153, ${alpha * 0.75})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      // Sensory Vision Cone (FOV - Organic Olfactory & Visual Field)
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
      coneGradient.addColorStop(0, 'rgba(34, 197, 94, 0.22)');
      coneGradient.addColorStop(0.65, 'rgba(16, 185, 129, 0.08)');
      coneGradient.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

      ctx.beginPath();
      ctx.moveTo(agent.x, agent.y);
      ctx.arc(agent.x, agent.y, agent.fovRadius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = coneGradient;
      ctx.fill();

      // Cone boundary arc line
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Organic radar sensor filament sweep
      const sweepOffset = Math.sin(time * 0.003) * (agent.fovAngle / 2);
      const sweepAngle = agent.heading + sweepOffset;
      ctx.beginPath();
      ctx.moveTo(agent.x, agent.y);
      ctx.lineTo(
        agent.x + Math.cos(sweepAngle) * agent.fovRadius,
        agent.y + Math.sin(sweepAngle) * agent.fovRadius
      );
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.6)';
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
          ctx.fillText('??? [Uncharted]', 0, entity.radius + 14);
          ctx.restore();
          return;
        }

        // Entity is Discovered or in FOV!
        ctx.beginPath();
        ctx.arc(0, 0, entity.radius + 6, 0, Math.PI * 2);
        ctx.fillStyle = entity.color + (inCone ? '33' : '18');
        ctx.fill();

        // Render Realistic Earthly Shapes
        if (entity.type === 'nutrient') {
          if (!entity.isConsumed) {
            // Active Botanical Spore Pod / Berry Sprout
            const pulse = Math.sin(time * 0.007) * 3;
            // Chlorophyll glow halo
            const nutGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, entity.radius + 9 + pulse);
            nutGrad.addColorStop(0, '#86efac');
            nutGrad.addColorStop(0.5, 'rgba(34, 197, 94, 0.6)');
            nutGrad.addColorStop(1, 'rgba(34, 197, 94, 0)');
            ctx.fillStyle = nutGrad;
            ctx.beginPath();
            ctx.arc(0, 0, entity.radius + 9 + pulse, 0, Math.PI * 2);
            ctx.fill();

            // Organic Botanical Core (Sprouting seed cluster)
            ctx.beginPath();
            ctx.arc(0, 0, entity.radius * 0.75, 0, Math.PI * 2);
            ctx.fillStyle = '#15803d';
            ctx.fill();
            ctx.strokeStyle = '#bbf7d0';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Three sprouting green leaf petals
            for (let i = 0; i < 3; i++) {
              const leafAng = (i * Math.PI * 2) / 3 + Math.sin(time * 0.003) * 0.2;
              const lx = Math.cos(leafAng) * (entity.radius * 0.9);
              const ly = Math.sin(leafAng) * (entity.radius * 0.9);
              ctx.beginPath();
              ctx.arc(lx, ly, 4, 0, Math.PI * 2);
              ctx.fillStyle = '#4ade80';
              ctx.fill();
            }

            // Orbiting golden pollen spores
            const sporeRot = time * 0.003;
            for (let i = 0; i < 4; i++) {
              const ang = sporeRot + (i * Math.PI * 2) / 4;
              const sx = Math.cos(ang) * (entity.radius + 5);
              const sy = Math.sin(ang) * (entity.radius + 5);
              ctx.beginPath();
              ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
              ctx.fillStyle = '#fde047';
              ctx.fill();
            }
          } else {
            // Dormant Fertile Soil Root Node with regrowth countdown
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

            // Regrowth countdown
            ctx.fillStyle = '#86efac';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${Math.ceil(curRegrowth)}s`, 0, 3);
          }
        } else if (entity.type === 'monolith') {
          // Weathered Mossy Granite Boulder / Megalith
          ctx.beginPath();
          const sides = 7;
          for (let i = 0; i < sides; i++) {
            const a = (i * Math.PI * 2) / sides;
            const r = entity.radius * (0.8 + ((i * 17) % 5) * 0.06);
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          // Slate granite gradient
          const rockGrad = ctx.createLinearGradient(-entity.radius, -entity.radius, entity.radius, entity.radius);
          rockGrad.addColorStop(0, '#475569');
          rockGrad.addColorStop(0.7, '#1e293b');
          rockGrad.addColorStop(1, '#0f172a');
          ctx.fillStyle = rockGrad;
          ctx.fill();
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Moss patch on top edge
          ctx.beginPath();
          ctx.arc(0, -entity.radius * 0.45, entity.radius * 0.4, 0, Math.PI);
          ctx.fillStyle = '#22c55e';
          ctx.fill();
        } else if (entity.type === 'glyph') {
          // Ancient Bedrock Petroglyph Stone Tablet
          ctx.fillStyle = '#292524'; // Stone slate
          ctx.fillRect(-entity.radius * 0.8, -entity.radius * 0.8, entity.radius * 1.6, entity.radius * 1.6);
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-entity.radius * 0.8, -entity.radius * 0.8, entity.radius * 1.6, entity.radius * 1.6);

          // Glowing inscribed golden runes
          ctx.fillStyle = '#f59e0b';
          ctx.font = 'bold 11px serif';
          ctx.textAlign = 'center';
          ctx.fillText('𝜙', 0, 4);
        } else if (entity.type === 'anomaly') {
          // Volcanic Thermal Fissure / Magma Vent
          const spikes = 9;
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
          const lavaGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, entity.radius);
          lavaGrad.addColorStop(0, '#fef08a'); // yellow heat
          lavaGrad.addColorStop(0.4, '#ea580c'); // orange magma
          lavaGrad.addColorStop(1, '#7f1d1d'); // dark basalt crust
          ctx.fillStyle = lavaGrad;
          ctx.fill();
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (entity.type === 'beacon') {
          // Sacred Freshwater Spring Oasis (Restorative Well)
          const ripple = (time * 0.003) % 1;
          for (let r = 0; r < 3; r++) {
            const ripR = (entity.radius * (r + ripple)) / 2;
            ctx.beginPath();
            ctx.arc(0, 0, ripR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(6, 182, 212, ${0.7 - (ripR / (entity.radius * 1.5)) * 0.7})`;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(0, 0, entity.radius * 0.6, 0, Math.PI * 2);
          ctx.fillStyle = '#0284c7';
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          // Earth Barrier / Timber Stratum
          ctx.fillStyle = '#44403c';
          ctx.fillRect(-entity.radius, -entity.radius * 0.5, entity.radius * 2, entity.radius);
          ctx.strokeStyle = '#78716c';
          ctx.lineWidth = 2;
          ctx.strokeRect(-entity.radius, -entity.radius * 0.5, entity.radius * 2, entity.radius);
        }

        // Entity Name Tag
        ctx.fillStyle = inCone ? '#ffffff' : '#a7f3d0';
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
              : 'rgba(52, 211, 153, 0.6)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.stroke();

          // Distance badge
          const midX = (agent.x + entity.x) / 2;
          const midY = (agent.y + entity.y) / 2;
          ctx.fillStyle = '#091510';
          ctx.fillRect(midX - 28, midY - 9, 56, 18);
          ctx.strokeStyle =
            entity.type === 'nutrient'
              ? 'rgba(34, 197, 94, 0.6)'
              : 'rgba(52, 211, 153, 0.5)';
          ctx.lineWidth = 1;
          ctx.strokeRect(midX - 28, midY - 9, 56, 18);
          ctx.fillStyle = entity.type === 'nutrient' ? '#4ade80' : '#6ee7b7';
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(dist)}px`, midX, midY + 3);
          ctx.restore();
        }
      });

      // Draw Pheromone Stigmergy Trail (Natural scent markers on soil)
      agent.pheromones.forEach((ph) => {
        if (ph.opacity > 0.05) {
          ctx.beginPath();
          ctx.arc(ph.x, ph.y, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(34, 197, 94, ${ph.opacity * 0.35})`;
          ctx.fill();
        }
      });

      // Olfactory Scent Filaments (Hunger Navigation toward Spores)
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
              ctx.strokeStyle = `rgba(74, 222, 128, ${Math.max(0.08, (1 - dist / 420) * 0.45)})`;
              ctx.lineWidth = 1.2;
              ctx.setLineDash([4, 6]);
              ctx.stroke();
              ctx.restore();
            }
          });
      }

      // Draw Articulated Trailing Body Segments (Natural Organism Anatomy)
      if (agent.bodySegments && agent.bodySegments.length > 0) {
        ctx.save();
        for (let i = agent.bodySegments.length - 1; i >= 0; i--) {
          const seg = agent.bodySegments[i];
          const segRatio = (agent.bodySegments.length - i) / agent.bodySegments.length;
          const segRadius = 3 + segRatio * 6.5;

          // Undulating body segment
          ctx.beginPath();
          ctx.arc(seg.x, seg.y, segRadius, 0, Math.PI * 2);
          const segGrad = ctx.createRadialGradient(seg.x, seg.y, 1, seg.x, seg.y, segRadius);
          segGrad.addColorStop(0, '#a7f3d0');
          segGrad.addColorStop(0.6, agent.health < 30 ? '#f43f5e' : '#059669');
          segGrad.addColorStop(1, '#064e3b');
          ctx.fillStyle = segGrad;
          ctx.fill();
          ctx.strokeStyle = 'rgba(167, 243, 208, 0.4)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw Organism Head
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
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Living Membrane Outer Ring (Color adapts to health, hunger, epoch)
      const membraneBreath = Math.sin(time * 0.005) * 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + membraneBreath, 0, Math.PI * 2);
      let ringColor = 'rgba(52, 211, 153, 0.85)';
      if (agent.health < 30) {
        ringColor = 'rgba(244, 63, 94, 0.85)';
      } else if (agent.energy < 30) {
        ringColor = 'rgba(245, 158, 11, 0.85)';
      } else if (agent.epoch === 'TRANSCENDENT') {
        ringColor = 'rgba(234, 179, 8, 0.9)';
      }
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Sensory Eyespot Antennae (Protruding forward in heading direction)
      ctx.rotate(agent.heading);
      const antennaLen = 16;
      [-0.35, 0.35].forEach((angle) => {
        const sway = Math.sin(time * 0.008 + angle) * 0.1;
        const ax = Math.cos(angle + sway) * (14 + antennaLen);
        const ay = Math.sin(angle + sway) * (14 + antennaLen);
        ctx.beginPath();
        ctx.moveTo(10, Math.sin(angle) * 6);
        ctx.lineTo(ax, ay);
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Glowing sensory tip
        ctx.beginPath();
        ctx.arc(ax, ay, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#6ee7b7';
        ctx.fill();
      });

      // Directional Heading Rostrum
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(10, -5);
      ctx.lineTo(12, 0);
      ctx.lineTo(10, 5);
      ctx.closePath();
      ctx.fillStyle = ringColor;
      ctx.fill();

      // Inner Biomorphic Core Nucleus
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      const agentGradient = ctx.createRadialGradient(0, 0, 2, 0, 0, 9.5);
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
        agentGradient.addColorStop(0.5, awakeningPhaseRef.current === 'ACTIVE' ? '#10b981' : '#059669');
        agentGradient.addColorStop(1, '#064e3b');
      }
      ctx.fillStyle = agentGradient;
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();

      // Label below Organism with Epoch and Vitality summary
      ctx.fillStyle = '#a7f3d0';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      const agentName = session?.agentConfig?.agentA?.name ? session.agentConfig.agentA.name : 'Proto-Organism';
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
      {/* Cyber-Biological Vitality Dashboard (Earthly Biosphere Theme) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 rounded-2xl bg-[#0c1811]/90 border border-emerald-800/40 backdrop-blur-xl shadow-2xl">
        {/* 1. Structural Health / Integrity */}
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#07110c]/80 border border-emerald-950/60">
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
              <span className="font-semibold text-emerald-100">Membrane Integrity</span>
              <span className={`font-mono font-bold ${agentTelemetry.health < 30 ? 'text-rose-400' : 'text-emerald-200'}`}>
                {Math.round(agentTelemetry.health)}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  agentTelemetry.health < 30
                    ? 'bg-rose-500 shadow-sm shadow-rose-500'
                    : 'bg-gradient-to-r from-rose-500 to-amber-500'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, agentTelemetry.health))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-emerald-600/80 mt-1 font-mono">
              <span>{agentTelemetry.health < 30 ? '⚠️ CELLULAR TRAUMA' : 'Stable Cellular Wall'}</span>
              <span>Spring Oasis: +7.5/s</span>
            </div>
          </div>
        </div>

        {/* 2. Metabolic Energy / Hunger Pressure */}
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#07110c]/80 border border-emerald-950/60">
          <div
            className={`flex items-center justify-center w-9 h-9 rounded-lg ${
              agentTelemetry.energy < 25
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-bounce'
                : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
            }`}
          >
            <Leaf className="w-5 h-5 fill-emerald-500/20" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold text-emerald-100">Metabolic Energy</span>
              <span
                className={`font-mono font-bold ${
                  agentTelemetry.energy < 25 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {Math.round(agentTelemetry.energy)}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  agentTelemetry.energy < 25
                    ? 'bg-amber-500 shadow-sm shadow-amber-500'
                    : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, agentTelemetry.energy))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-emerald-600/80 mt-1 font-mono">
              <span>Hunger: {Math.round(100 - agentTelemetry.energy)}%</span>
              <span className="text-emerald-400">Harvested: {agentTelemetry.foodsEaten} spores</span>
            </div>
          </div>
        </div>

        {/* 3. Sapience / Evolutionary Epoch */}
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#07110c]/80 border border-emerald-950/60">
          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/25">
            <Brain className="w-5 h-5 fill-amber-500/20" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold text-emerald-100">Sapience & Epoch</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                {agentTelemetry.epoch}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-500 via-emerald-400 to-teal-300 transition-all duration-300"
                style={{ width: `${Math.max(0, Math.min(100, agentTelemetry.sapience))}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-emerald-600/80 mt-1 font-mono">
              <span>Cognition: {Math.round(agentTelemetry.sapience)}%</span>
              <span className="text-amber-300">
                {agentTelemetry.epoch === 'PROTO_ORGANISM' && 'Next: Forager (25%)'}
                {agentTelemetry.epoch === 'FORAGER' && 'Next: Cartographer (55%)'}
                {agentTelemetry.epoch === 'CARTOGRAPHER' && 'Next: Transcendent (80%)'}
                {agentTelemetry.epoch === 'TRANSCENDENT' && 'Apex Cognition'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Awakening Urge Status Ribbon (Terrarium Ambience) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#0c1811]/90 border border-emerald-800/40 backdrop-blur-xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            {awakeningPhase === 'ACTIVE' ? (
              <Sprout className="w-4 h-4 text-emerald-400 animate-pulse" />
            ) : (
              <Lock className="w-4 h-4 text-emerald-700" />
            )}
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Biosphere State:
              </span>
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                  awakeningPhase === 'ACTIVE'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : awakeningPhase === 'THE_URGE'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
                    : 'bg-emerald-950/60 text-emerald-600 border border-emerald-900/40'
                }`}
              >
                {awakeningPhase === 'DORMANT' && 'STAGE 0: DORMANT IN FERTILE SOIL (AT REST)'}
                {awakeningPhase === 'CALIBRATING' && 'STAGE 1: ROOT & SENSOR CALIBRATION'}
                {awakeningPhase === 'THE_URGE' && 'STAGE 2: METABOLIC HUNGER MOUNTING (THE URGE)'}
                {awakeningPhase === 'ACTIVE' && 'STAGE 3: SYMMETRY BROKEN / ACTIVE BIOSPHERE EXPLORATION'}
              </span>
            </div>
            <span className="text-[11px] text-emerald-500/80">
              {awakeningPhase === 'ACTIVE'
                ? 'Organism navigates terrain with measured pace, forages for spores, and catalogs biosphere landmarks.'
                : 'Organism is dormant in soil. Epistemic and metabolic pressure accumulates until locomotion begins.'}
            </span>
          </div>
        </div>

        {/* Awakening Urge Progress & Actions */}
        <div className="flex items-center gap-3">
          <div className="flex flex-col w-36 hidden sm:flex">
            <div className="flex justify-between text-[10px] text-emerald-400/80 mb-0.5 font-mono">
              <span>Urge Pressure:</span>
              <span className="text-emerald-300 font-bold">{awakeningProgress}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-600 via-amber-500 to-teal-400 transition-all duration-300"
                style={{ width: `${awakeningProgress}%` }}
              />
            </div>
          </div>

          {awakeningPhase !== 'ACTIVE' ? (
            <button
              onClick={igniteAwakeningUrge}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all hover:scale-[1.02]"
            >
              <Sprout className="w-3.5 h-3.5" />
              <span>Awaken Organism</span>
            </button>
          ) : (
            <button
              onClick={resetToStillness}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#07110c] hover:bg-emerald-950/60 text-emerald-300 border border-emerald-800/40 text-xs font-semibold transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Rest in Soil</span>
            </button>
          )}
        </div>
      </div>

      {/* Top Tactical Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0c1811]/95 border border-emerald-800/40 backdrop-blur-xl shadow-lg">
        {/* Left: Playback & Mode Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsRunning(!isRunning)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              isRunning ? 'bg-amber-600/20 text-amber-300 border border-amber-500/30' : 'bg-emerald-600 text-white shadow-sm'
            }`}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isRunning ? 'Pause Terrarium' : 'Resume Life'}</span>
          </button>

          <button
            onClick={triggerSonar}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-all"
            title="Fire an organic echolocation pulse across the terrarium (Spacebar)"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <span>Echo Pulse</span>
          </button>

          <button
            onClick={feedOrganismNow}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold transition-all hover:scale-[1.02]"
            title="Drop fresh botanical flora spore pod directly ahead of the organism"
          >
            <Sprout className="w-3.5 h-3.5 text-emerald-400" />
            <span>Feed Spore</span>
          </button>

          {/* Speed Selector */}
          <div className="flex items-center bg-[#07110c] p-1 rounded-lg border border-emerald-950 text-xs font-medium">
            <span className="text-emerald-600/80 px-1 text-[11px]">Pace:</span>
            {[1, 2, 4].map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`px-2 py-0.5 rounded text-[11px] ${
                  speed === s ? 'bg-emerald-600 text-white font-bold' : 'text-emerald-400/70 hover:text-white'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          {/* Autonomy vs Manual */}
          <div className="flex items-center bg-[#07110c] p-1 rounded-lg border border-emerald-950 text-xs font-medium">
            <button
              onClick={() => setControlMode('auto')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
                controlMode === 'auto' ? 'bg-emerald-600 text-white shadow-sm' : 'text-emerald-400/70 hover:text-white'
              }`}
            >
              Wild Instinct
            </button>
            <button
              onClick={() => setControlMode('manual')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
                controlMode === 'manual' ? 'bg-emerald-600 text-white shadow-sm' : 'text-emerald-400/70 hover:text-white'
              }`}
            >
              Manual Guide (WASD)
            </button>
          </div>
        </div>

        {/* Center: Presets */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-emerald-500/80 uppercase tracking-wider hidden xl:inline">
            Biomes:
          </span>
          <button
            onClick={() => loadPreset('awakening')}
            className="px-2.5 py-1 rounded-lg bg-[#07110c] hover:bg-emerald-950/60 text-emerald-200 text-xs font-medium border border-emerald-800/40 transition-all"
          >
            Pristine Glade
          </button>
          <button
            onClick={() => loadPreset('quadratic')}
            className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-medium border border-amber-500/30 transition-all"
          >
            Enchanted Steppe
          </button>
          <button
            onClick={() => loadPreset('labyrinth')}
            className="px-2.5 py-1 rounded-lg bg-[#07110c] hover:bg-emerald-950/60 text-emerald-200 text-xs font-medium border border-emerald-800/40 transition-all"
          >
            Stone Mangrove
          </button>
        </div>

        {/* Right: Oracle Inject Palette */}
        <div className="flex items-center gap-1.5 bg-[#07110c] p-1 rounded-xl border border-emerald-950">
          <span className="text-[10px] uppercase font-bold text-emerald-500/80 px-2">Seed:</span>
          {[
            { id: 'inspect', label: 'Pointer', icon: Eye, color: 'text-stone-300' },
            { id: 'nutrient', label: 'Spore Pod', icon: Sprout, color: 'text-emerald-400' },
            { id: 'monolith', label: 'Megalith', icon: Mountain, color: 'text-teal-400' },
            { id: 'glyph', label: 'Petroglyph', icon: Sparkles, color: 'text-amber-400' },
            { id: 'anomaly', label: 'Thermal Vent', icon: Flame, color: 'text-rose-400' },
            { id: 'beacon', label: 'Spring Oasis', icon: Waves, color: 'text-cyan-400' },
            { id: 'barrier', label: 'Rock Verge', icon: Shield, color: 'text-stone-400' },
          ].map((tool) => {
            const Icon = tool.icon;
            const active = selectedTool === tool.id;
            return (
              <button
                key={tool.id}
                onClick={() => setSelectedTool(tool.id as any)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                  active ? 'bg-emerald-600 text-white font-semibold shadow-sm' : `${tool.color} hover:bg-emerald-950/60`
                }`}
                title={`Click terrarium to place ${tool.label}`}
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
        <div className="lg:col-span-8 flex flex-col rounded-2xl bg-[#0c1811]/90 border border-emerald-800/40 overflow-hidden relative shadow-2xl backdrop-blur-xl">
          {/* Canvas HUD Header Overlay */}
          <div className="absolute top-3 left-4 right-4 z-10 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2 bg-[#07110c]/90 border border-emerald-800/40 rounded-xl px-3 py-1.5 backdrop-blur-md pointer-events-auto">
              <Compass className="w-4 h-4 text-emerald-400 animate-spin-slow" />
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="text-emerald-500/80">
                  POS: <strong className="text-emerald-100">({agentTelemetry.x}, {agentTelemetry.y})</strong>
                </span>
                <span className="text-emerald-500/80">
                  SPEED: <strong className="text-emerald-300">{agentTelemetry.speed} px/f</strong>
                </span>
                <span className="text-emerald-500/80">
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
                  title="Remove selected entity from terrarium"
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
          <div className="px-4 py-2 border-t border-emerald-800/40 bg-[#07110c]/95 flex items-center justify-between text-xs text-emerald-400/80">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  awakeningPhase === 'ACTIVE' ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'
                }`}
              />
              <span>
                {awakeningPhase !== 'ACTIVE'
                  ? 'Organism rests in fertile soil. Watch epistemic hunger build or click "Ignite Vital Urge".'
                  : controlMode === 'auto'
                  ? 'Organism foraging actively: uncataloged botanical spores and megaliths recorded into memory.'
                  : 'Manual guiding active: Use [W,A,S,D] or Arrow keys to steer organism.'}
              </span>
            </div>
            <div className="text-[11px] font-mono text-emerald-400/80">
              Discovered: <strong className="text-emerald-300">{discoveredEntityIds.length}</strong> / {entities.length} Biome Entities
            </div>
          </div>
        </div>

        {/* Right Column: Sensory Telemetry, Metacognition, & Discovered Axioms */}
        <div className="lg:col-span-4 flex flex-col gap-4 min-h-[640px]">
          {/* 1. Internal Awakening & Biological Vitals Card */}
          <div className="rounded-2xl bg-[#0c1811]/90 border border-emerald-800/40 p-4 shadow-xl backdrop-blur-xl flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-emerald-800/40 pb-2.5">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                  Organism Telemetry
                </h3>
              </div>
              <span className="text-[11px] text-emerald-300 font-mono font-semibold px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30">
                {agentTelemetry.intent}
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              {/* Metabolic Hunger & Food Counter */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="flex items-center gap-1.5 text-emerald-400/80">
                    <Leaf className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Metabolic Energy</span>
                  </span>
                  <span className="font-mono text-emerald-300 font-semibold">
                    {Math.round(agentTelemetry.energy)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#07110c] overflow-hidden border border-emerald-950">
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
                  <span className="flex items-center gap-1.5 text-emerald-400/80">
                    <Heart className="w-3.5 h-3.5 text-rose-400" />
                    <span>Membrane Health</span>
                  </span>
                  <span className="font-mono text-rose-300 font-semibold">
                    {Math.round(agentTelemetry.health)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#07110c] overflow-hidden border border-emerald-950">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 to-pink-500 transition-all duration-300"
                    style={{ width: `${Math.max(0, Math.min(100, agentTelemetry.health))}%` }}
                  />
                </div>
              </div>

              {/* Epistemic Curiosity / Hunger Bar */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-emerald-400/80">Epistemic Curiosity / Drive</span>
                  <span className="font-mono text-cyan-300 font-semibold">
                    {Math.round(agentTelemetry.curiosity * 100)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#07110c] overflow-hidden border border-emerald-950">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
                    style={{ width: `${Math.round(agentTelemetry.curiosity * 100)}%` }}
                  />
                </div>
              </div>

              {/* Substrate Stability Bar */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-emerald-400/80">Substrate Coherence</span>
                  <span className="font-mono text-teal-300 font-semibold">
                    {Math.round(agentTelemetry.stability * 100)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#07110c] overflow-hidden border border-emerald-950">
                  <div
                    className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 transition-all duration-300"
                    style={{ width: `${Math.round(agentTelemetry.stability * 100)}%` }}
                  />
                </div>
              </div>

              {/* Decoherence Fear Bar */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-emerald-400/80">Decoherence Alarm (Fear)</span>
                  <span className="font-mono text-amber-300 font-semibold">
                    {Math.round(agentTelemetry.fear * 100)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#07110c] overflow-hidden border border-emerald-950">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-300"
                    style={{ width: `${Math.round(agentTelemetry.fear * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Sensory Radar Feed */}
          <div className="rounded-2xl bg-[#0c1811]/90 border border-emerald-800/40 p-4 shadow-xl backdrop-blur-xl flex flex-col gap-2.5 flex-1 max-h-[220px] overflow-hidden">
            <div className="flex items-center justify-between border-b border-emerald-800/40 pb-2">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                  Sensory Visual Cone ({perceivedEntities.length})
                </h3>
              </div>
              <span className="text-[10px] text-emerald-400/70 font-mono">
                Cataloged: {discoveredEntityIds.length} / {entities.length}
              </span>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1 custom-scrollbar flex-1">
              {perceivedEntities.length === 0 ? (
                <div className="p-3 rounded-xl bg-[#06100a]/70 border border-emerald-900/40 text-emerald-500/80 text-xs italic text-center">
                  Biosphere tranquil. No entities intersect sensory visual cone.
                </div>
              ) : (
                perceivedEntities.map(({ entity, distance, bearingDeg, isNewlyDiscovered }) => (
                  <div
                    key={entity.id}
                    onClick={() => setSelectedEntityId(entity.id)}
                    className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      entity.id === selectedEntityId
                        ? 'bg-emerald-950/80 border-emerald-500/80 shadow-md'
                        : 'bg-[#06100a]/70 border-emerald-900/40 hover:border-emerald-700/60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-emerald-100">{entity.name}</span>
                        {isNewlyDiscovered && (
                          <span className="px-1 py-0.2 rounded text-[9px] bg-emerald-500/30 text-emerald-300 font-bold border border-emerald-500/40">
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
                    <div className="flex items-center justify-between text-[11px] text-emerald-400/70 font-mono">
                      <span>Dist: {Math.round(distance)}px</span>
                      <span>Bearing: {bearingDeg > 0 ? `+${bearingDeg}` : bearingDeg}°</span>
                    </div>
                    {entity.inscription && (
                      <div className="mt-1 pt-1 border-t border-emerald-900/50 text-[11px] text-emerald-300">
                        <FormattedMessage content={entity.inscription} />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 3. Stream of Consciousness & Discovered Axioms */}
          <div className="rounded-2xl bg-[#0c1811]/90 border border-emerald-800/40 p-4 shadow-xl backdrop-blur-xl flex flex-col gap-3 flex-1">
            <div className="flex items-center justify-between border-b border-emerald-800/40 pb-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                  Organism Consciousness Stream
                </h3>
              </div>
              <button
                onClick={triggerReflection}
                disabled={isReflecting}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold shadow-md shadow-emerald-500/20 transition-all disabled:opacity-50"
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
            <div className="p-3 rounded-xl bg-[#06100a]/85 border border-emerald-800/60 text-xs text-emerald-100 italic leading-relaxed border-l-2 border-l-emerald-400">
              <FormattedMessage content={`"${innerMonologue}"`} />
            </div>

            {/* Formulated Spatial Axioms */}
            <div className="flex flex-col gap-2 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400/80">
                  Discovered Terrarium Axioms ({axioms.length})
                </span>
                <span className="text-[10px] text-emerald-400 font-mono">Organic Recording Active</span>
              </div>
              <div className="overflow-y-auto space-y-2 pr-1 custom-scrollbar max-h-[170px]">
                {axioms.map((ax) => (
                  <div
                    key={ax.id}
                    className="p-2.5 rounded-xl bg-[#06100a]/60 border border-emerald-900/40 text-xs text-emerald-200 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between text-[10px] text-emerald-500/80 font-mono">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        <span>Axiom #{ax.turn}</span>
                        {ax.category && (
                          <span className="px-1 py-0.2 rounded bg-emerald-950/80 text-[9px] text-emerald-300 uppercase border border-emerald-900/40">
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
