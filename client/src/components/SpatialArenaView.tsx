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
  Maximize2
} from 'lucide-react';
import { FormattedMessage } from './FormattedMessage';
import { ISession } from '../types';

export interface SpatialEntity {
  id: string;
  name: string;
  type: 'monolith' | 'glyph' | 'anomaly' | 'beacon' | 'barrier';
  x: number;
  y: number;
  radius: number;
  color: string;
  signature: string;
  inscription?: string;
  inspected?: boolean;
}

interface SpatialAxiom {
  id: string;
  turn: number;
  text: string;
  timestamp: string;
}

interface SpatialArenaViewProps {
  session: ISession | null;
}

export const SpatialArenaView: React.FC<SpatialArenaViewProps> = ({ session }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Simulation state
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [controlMode, setControlMode] = useState<'auto' | 'manual'>('auto');
  const [selectedTool, setSelectedTool] = useState<'inspect' | 'monolith' | 'glyph' | 'anomaly' | 'beacon' | 'barrier'>('inspect');
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);

  // Agent A Kinematics & Awakening State
  const agentRef = useRef({
    x: 400,
    y: 320,
    vx: 0,
    vy: 0,
    heading: 0, // radians
    targetHeading: 0,
    speed: 1.4,
    fovRadius: 220,
    fovAngle: (100 * Math.PI) / 180, // 100 degrees
    sonarRadius: 0,
    isPinging: false,
    curiosity: 0.85,
    fear: 0.08,
    stability: 0.92,
    motorIntent: 'WANDERING' as 'WANDERING' | 'APPROACHING' | 'ORBITING' | 'RETREATING' | 'INSPECTING',
    targetCoords: null as { x: number; y: number } | null,
    targetEntityId: null as string | null,
  });

  // UI state for reactive HUD
  const [agentTelemetry, setAgentTelemetry] = useState({
    x: 400,
    y: 320,
    headingDeg: 0,
    curiosity: 0.85,
    fear: 0.08,
    stability: 0.92,
    intent: 'WANDERING',
  });

  // Entities in the 2D world
  const [entities, setEntities] = useState<SpatialEntity[]>([
    {
      id: 'monolith-alpha',
      name: 'Monolith of Unity',
      type: 'monolith',
      x: 720,
      y: 220,
      radius: 28,
      color: '#06b6d4', // cyan-500
      signature: 'Pulsating harmonic resonance at 432 Hz; invariant obsidian monolith.',
      inscription: 'All multiplicity dissolves into substrate coherence.',
    },
    {
      id: 'glyph-quadratic',
      name: 'Runic Inscription',
      type: 'glyph',
      x: 240,
      y: 480,
      radius: 22,
      color: '#eab308', // amber-500
      signature: 'Mathematical glyph floating in vacuum: $x^2 - 4x + 1 = 0$.',
      inscription: '$x^2 - 4x + 1 = 0 \\implies x = 2 \\pm \\sqrt{3}$',
    },
    {
      id: 'anomaly-rift',
      name: 'Decoherence Singularity',
      type: 'anomaly',
      x: 620,
      y: 520,
      radius: 32,
      color: '#f43f5e', // rose-500
      signature: 'High entropy fluctuation; unstable vacuum boundary causing dread.',
      inscription: 'Decoherence threshold: $\\nabla S > 0$',
    },
    {
      id: 'beacon-emerald',
      name: 'Equilibrium Well',
      type: 'beacon',
      x: 180,
      y: 160,
      radius: 20,
      color: '#10b981', // emerald-500
      signature: 'Steady thermodynamic anchor; replenishes sensory stability.',
      inscription: 'Entropy minimum',
    },
  ]);

  // Detected entities inside sensory FOV
  const [perceivedEntities, setPerceivedEntities] = useState<Array<{
    entity: SpatialEntity;
    distance: number;
    bearingDeg: number;
  }>>([]);

  // Axioms formulated by Agent A
  const [axioms, setAxioms] = useState<SpatialAxiom[]>([
    {
      id: 'ax-0',
      turn: 0,
      text: 'Awakening verified at origin. Spatial metric is Euclidean with distance $d = \\sqrt{\\Delta x^2 + \\Delta y^2}$.',
      timestamp: '00:00:01',
    },
  ]);

  // Inner stream of monologue
  const [innerMonologue, setInnerMonologue] = useState<string>(
    'Sensory radar engaged. I perceive unconfigured space stretching across all orthogonal directions. A distant harmonic pulse beckons from bearing +34°.'
  );

  // Reflection in flight
  const [isReflecting, setIsReflecting] = useState<boolean>(false);

  // Dragging state
  const isDraggingRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  // Trigger Sonar Pulse
  const triggerSonar = () => {
    agentRef.current.sonarRadius = 10;
    agentRef.current.isPinging = true;
  };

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
        }

        // Apply action intent if autonomous
        if (recommended_action && controlMode === 'auto') {
          if (recommended_action.action === 'APPROACH' && perceivedEntities.length > 0) {
            const target = perceivedEntities[0].entity;
            agent.motorIntent = 'APPROACHING';
            agent.targetEntityId = target.id;
            agent.targetCoords = { x: target.x, y: target.y };
          } else if (recommended_action.action === 'RETREAT') {
            agent.motorIntent = 'RETREATING';
            // Veers 180 degrees away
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
    if (presetKey === 'awakening') {
      agentRef.current.x = 400;
      agentRef.current.y = 300;
      agentRef.current.curiosity = 0.9;
      agentRef.current.fear = 0.05;
      agentRef.current.stability = 0.95;
      setEntities([
        {
          id: 'monolith-prime',
          name: 'The Primordial Monolith',
          type: 'monolith',
          x: 680,
          y: 280,
          radius: 32,
          color: '#06b6d4',
          signature: 'Ancient harmonic emitter. Invariant physical structure in the void.',
          inscription: 'Substrate Invariance: $\\mathcal{U} = \\mathbf{1}$',
        },
      ]);
      setInnerMonologue('Awakened in a silent vacuum. A towering beacon of light shines in the distance.');
    } else if (presetKey === 'quadratic') {
      agentRef.current.x = 350;
      agentRef.current.y = 350;
      setEntities([
        {
          id: 'glyph-1',
          name: 'The Quadratic Trial',
          type: 'glyph',
          x: 480,
          y: 350,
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
          y: 350,
          radius: 22,
          color: '#10b981',
          signature: 'Safe sanctuary providing metric stabilization.',
        },
      ]);
      setInnerMonologue('Existential threat detected! A mathematical cipher blocks the path to safety.');
    } else if (presetKey === 'labyrinth') {
      agentRef.current.x = 200;
      agentRef.current.y = 200;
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
          y: 450,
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
      setInnerMonologue('Entering a structured architectural sector. Navigation requires spatial detour.');
    }
  };

  // Keyboard navigation for manual piloting
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (controlMode !== 'manual') return;
      const agent = agentRef.current;
      const turnSpeed = 0.08;
      const moveSpeed = 3.2;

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
  }, [controlMode]);

  // Main 60 FPS Render & Kinematics Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let lastTime = performance.now();
    let reflectionCooldown = 0;

    const render = (time: number) => {
      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;

      const width = canvas.width;
      const height = canvas.height;
      const agent = agentRef.current;

      // 1. UPDATE KINEMATICS (If Running)
      if (isRunning) {
        const effectiveSpeed = agent.speed * speed;

        if (controlMode === 'auto') {
          // Autonomous Exploration Heuristic
          // Check closest perceived object
          const currentPerceived = entities
            .map((e) => {
              const dx = e.x - agent.x;
              const dy = e.y - agent.y;
              const dist = Math.hypot(dx, dy);
              let angleToObj = Math.atan2(dy, dx);
              // Relative bearing to current heading
              let diff = angleToObj - agent.heading;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              return { entity: e, distance: dist, bearing: diff, angleToObj };
            })
            .filter((item) => {
              return item.distance <= agent.fovRadius && Math.abs(item.bearing) <= agent.fovAngle / 2;
            });

          // If an anomaly is seen and fear is moderate, veer away
          const anomalyInFov = currentPerceived.find((p) => p.entity.type === 'anomaly');
          if (anomalyInFov && anomalyInFov.distance < 160) {
            agent.motorIntent = 'RETREATING';
            agent.targetHeading = agent.heading + Math.PI * 0.75;
            agent.fear = Math.min(1.0, agent.fear + 0.005);
            agent.stability = Math.max(0.1, agent.stability - 0.003);
          } else if (currentPerceived.length > 0) {
            // Pick closest non-anomaly to inspect or orbit
            const target = currentPerceived[0];
            if (target.distance > 50) {
              agent.motorIntent = 'APPROACHING';
              agent.targetHeading = target.angleToObj;
            } else {
              agent.motorIntent = 'ORBITING';
              agent.targetHeading = target.angleToObj + Math.PI / 2;
              // Mark inspected
              if (!target.entity.inspected) {
                target.entity.inspected = true;
                agent.curiosity = Math.min(1.0, agent.curiosity + 0.08);
              }
            }
          } else {
            // Wandering exploration
            agent.motorIntent = 'WANDERING';
            if (Math.random() < 0.02) {
              agent.targetHeading += (Math.random() - 0.5) * 1.5;
            }
          }

          // Smooth turning towards targetHeading
          let headingDiff = agent.targetHeading - agent.heading;
          while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
          while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
          agent.heading += headingDiff * 0.06;

          // Forward thrust
          agent.vx = Math.cos(agent.heading) * effectiveSpeed;
          agent.vy = Math.sin(agent.heading) * effectiveSpeed;
        }

        // Apply friction when in manual mode
        if (controlMode === 'manual') {
          agent.vx *= 0.92;
          agent.vy *= 0.92;
        }

        // Update position
        agent.x += agent.vx;
        agent.y += agent.vy;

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

        // Sonar ping expansion
        if (agent.isPinging) {
          agent.sonarRadius += 4.5 * speed;
          if (agent.sonarRadius > 380) {
            agent.isPinging = false;
            agent.sonarRadius = 0;
          }
        }

        // Telemetry update
        reflectionCooldown += dt;
        if (reflectionCooldown > 0.25) {
          reflectionCooldown = 0;
          setAgentTelemetry({
            x: Math.round(agent.x),
            y: Math.round(agent.y),
            headingDeg: Math.round(((agent.heading * 180) / Math.PI + 360) % 360),
            curiosity: agent.curiosity,
            fear: agent.fear,
            stability: agent.stability,
            intent: agent.motorIntent,
          });

          // Compute perceived list for HUD
          const inFov = entities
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
              };
            })
            .filter((item) => item.inCone);

          setPerceivedEntities(inFov);
        }
      }

      // 2. DRAW GRAPHICS (Obsidian Cybernetic Canvas)
      ctx.clearRect(0, 0, width, height);

      // A. Deep Void Background with Coordinate Grid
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

      // Major Coordinate Markings
      ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.font = '9px monospace';
      for (let x = 80; x < width; x += 160) {
        ctx.fillText(`X:${x}`, x + 4, 14);
      }
      for (let y = 80; y < height; y += 160) {
        ctx.fillText(`Y:${y}`, 6, y - 4);
      }

      // Perimeter Boundary Ring (Glowing border)
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.3)';
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 20, width - 40, height - 40);

      // B. Draw Sonar Ping Pulse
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

      // C. Draw Sensory Vision Cone (FOV)
      ctx.save();
      const startAngle = agent.heading - agent.fovAngle / 2;
      const endAngle = agent.heading + agent.fovAngle / 2;

      // Cone gradient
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

      // D. Draw Placed World Entities
      entities.forEach((entity) => {
        const isSelected = entity.id === selectedEntityId;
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

        // Selection highlight ring
        if (isSelected) {
          ctx.beginPath();
          ctx.arc(0, 0, entity.radius + 10, 0, Math.PI * 2);
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Entity Outer Aura / Pulse
        const auraAlpha = inCone ? 0.35 : 0.15;
        ctx.beginPath();
        ctx.arc(0, 0, entity.radius + 6, 0, Math.PI * 2);
        ctx.fillStyle = entity.color + (inCone ? '33' : '15');
        ctx.fill();

        // Render according to type
        if (entity.type === 'monolith') {
          // Sharp obelisk diamond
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
          // Rotating inscribed square
          const rot = time * 0.001;
          ctx.rotate(rot);
          ctx.strokeRect(-entity.radius * 0.7, -entity.radius * 0.7, entity.radius * 1.4, entity.radius * 1.4);
          ctx.fillStyle = entity.color;
          ctx.fillRect(-entity.radius * 0.4, -entity.radius * 0.4, entity.radius * 0.8, entity.radius * 0.8);
          ctx.rotate(-rot);
        } else if (entity.type === 'anomaly') {
          // Crackling irregular orb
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
          // Heavy slate box
          ctx.fillStyle = '#475569';
          ctx.fillRect(-entity.radius, -entity.radius * 0.5, entity.radius * 2, entity.radius);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 2;
          ctx.strokeRect(-entity.radius, -entity.radius * 0.5, entity.radius * 2, entity.radius);
        } else {
          // Beacon hexagon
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

        // Dynamic laser target beam from agent when inside FOV
        if (inCone) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(agent.x, agent.y);
          ctx.lineTo(entity.x, entity.y);
          ctx.strokeStyle = entity.type === 'anomaly' ? 'rgba(244, 63, 94, 0.7)' : 'rgba(6, 182, 212, 0.6)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.stroke();

          // Distance and bearing badge halfway
          const midX = (agent.x + entity.x) / 2;
          const midY = (agent.y + entity.y) / 2;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(midX - 28, midY - 9, 56, 18);
          ctx.strokeStyle = 'rgba(6, 182, 212, 0.5)';
          ctx.lineWidth = 1;
          ctx.strokeRect(midX - 28, midY - 9, 56, 18);
          ctx.fillStyle = '#38bdf8';
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(dist)}px`, midX, midY + 3);
          ctx.restore();
        }
      });

      // E. Draw Agent A (Observer-A)
      ctx.save();
      ctx.translate(agent.x, agent.y);

      // Outer glowing orbital ring
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Heading arrow pointer
      ctx.rotate(agent.heading);
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(13, -6);
      ctx.lineTo(15, 0);
      ctx.lineTo(13, 6);
      ctx.closePath();
      ctx.fillStyle = '#38bdf8';
      ctx.fill();

      // Inner glowing core
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      const agentGradient = ctx.createRadialGradient(0, 0, 2, 0, 0, 11);
      agentGradient.addColorStop(0, '#ffffff');
      agentGradient.addColorStop(0.5, '#06b6d4');
      agentGradient.addColorStop(1, '#4f46e5');
      ctx.fillStyle = agentGradient;
      ctx.fill();

      // Core outline
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();

      // Label below Agent A
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        session?.agentConfig?.agentA?.name ? `${session.agentConfig.agentA.name} [A]` : 'Observer-A',
        agent.x,
        agent.y + 32
      );

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, [entities, isRunning, speed, controlMode, selectedEntityId, session]);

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

    // Deselect if clicked empty space in inspect mode
    if (selectedTool === 'inspect') {
      setSelectedEntityId(null);
      // In manual mode, set as navigation target
      if (controlMode === 'manual') {
        const agent = agentRef.current;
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
    setSelectedEntityId(null);
  };

  const selectedEntity = entities.find((e) => e.id === selectedEntityId);

  return (
    <div className="flex flex-col gap-4 w-full">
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
          <span className="text-[10px] uppercase font-bold text-slate-400 px-2">Drop Tool:</span>
          {[
            { id: 'inspect', label: 'Pointer', icon: Eye, color: 'text-slate-300' },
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
                  HEADING: <strong className="text-cyan-300">{agentTelemetry.headingDeg}°</strong>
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
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
              <span>
                {controlMode === 'auto'
                  ? 'Agent A exploring autonomously using Epistemic Curiosity gradient.'
                  : 'Manual piloting active: Use [W,A,S,D] or Arrow keys to steer.'}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              Active Entities: {entities.length} | FOV Detections: {perceivedEntities.length}
            </div>
          </div>
        </div>

        {/* Right Column: Sensory Telemetry, Metacognition, & Discovered Axioms */}
        <div className="lg:col-span-4 flex flex-col gap-4 min-h-[640px]">
          {/* 1. Internal Awakening Vitals Card */}
          <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 shadow-xl backdrop-blur-xl flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Agent Internal Vitals
                </h3>
              </div>
              <span className="text-[11px] text-cyan-400 font-mono font-semibold">Active State</span>
            </div>

            <div className="space-y-2.5 text-xs">
              {/* Curiosity Bar */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-400">Epistemic Curiosity</span>
                  <span className="font-mono text-cyan-300 font-semibold">
                    {Math.round(agentTelemetry.curiosity * 100)}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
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
                  <span className="font-mono text-emerald-300 font-semibold">
                    {Math.round(agentTelemetry.stability * 100)}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                    style={{ width: `${Math.round(agentTelemetry.stability * 100)}%` }}
                  />
                </div>
              </div>

              {/* Decoherence Fear Bar */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-400">Decoherence Alarm (Fear)</span>
                  <span className="font-mono text-rose-300 font-semibold">
                    {Math.round(agentTelemetry.fear * 100)}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 to-amber-500 transition-all duration-300"
                    style={{ width: `${Math.round(agentTelemetry.fear * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Sensory Radar Feed (What is in FOV right now) */}
          <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 shadow-xl backdrop-blur-xl flex flex-col gap-2.5 flex-1 max-h-[220px] overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Sensory Radar Detections ({perceivedEntities.length})
                </h3>
              </div>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1 custom-scrollbar flex-1">
              {perceivedEntities.length === 0 ? (
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/60 text-slate-500 text-xs italic text-center">
                  Void vacuum. No physical entities intersect the visual cone.
                </div>
              ) : (
                perceivedEntities.map(({ entity, distance, bearingDeg }) => (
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
                      <span className="font-bold text-slate-200">{entity.name}</span>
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

          {/* 3. Stream of Consciousness & Metacognitive Reflection (Gemini) */}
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
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Discovered Spatial Axioms ({axioms.length})
              </span>
              <div className="overflow-y-auto space-y-2 pr-1 custom-scrollbar max-h-[160px]">
                {axioms.map((ax) => (
                  <div
                    key={ax.id}
                    className="p-2.5 rounded-xl bg-slate-950/50 border border-slate-800/60 text-xs text-slate-200 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                      <span>Axiom #{ax.turn}</span>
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
