import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { Play, Pause, SkipForward, Plus, Zap, ShieldCheck, Activity, Radio, Brain, Download } from 'lucide-react';

const SOCKET_SERVER_URL = (import.meta as any).env?.VITE_SOCKET_URL || 'http://127.0.0.1:5000';

interface WorldSnapshot {
  worldId: string;
  name: string;
  status: string;
  tick: number;
  manifest: any;
  organisms: any[];
  entities: any[];
  beacons: any[];
  summaryMetrics: {
    aliveCount: number;
    totalBorn: number;
    totalDied: number;
    meanPredictionError: number;
    cooperationEvents: number;
  };
}

export const WorldV2View: React.FC = () => {
  const [world, setWorld] = useState<WorldSnapshot | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [beliefs, setBeliefs] = useState<any[]>([]);
  const [councils, setCouncils] = useState<any[]>([]);
  const [seedInput, setSeedInput] = useState<number>(42);
  const [promptMode, setPromptMode] = useState<'minimal' | 'guided'>('guided');
  const [signalingMode, setSignalingMode] = useState<'natural' | 'symbolic'>('natural');
  const [creating, setCreating] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const socket = io(SOCKET_SERVER_URL, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('world:delta', (snap: WorldSnapshot) => {
      setWorld(snap);
    });

    socket.on('world:council', (evt: any) => {
      if (evt?.council) {
        setCouncils((prev) => [evt.council, ...prev].slice(0, 20));
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!world?.worldId || !socketRef.current) return;
    socketRef.current.emit('world:join', { worldId: world.worldId });
    return () => {
      socketRef.current?.emit('world:leave', { worldId: world.worldId });
    };
  }, [world?.worldId]);

  useEffect(() => {
    if (!world?.worldId || !selectedOrgId) return;
    fetch(`/api/worlds/${world.worldId}/organisms/${selectedOrgId}/beliefs`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setBeliefs(d.data || []);
      })
      .catch(() => {});
  }, [world?.worldId, world?.tick, selectedOrgId]);

  // Thin Canvas Renderer (server is authoritative)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !world) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = world.manifest?.width || 1100;
    const h = world.manifest?.height || 700;
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 55) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 55) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Beacons (DROP_SIGNAL)
    for (const b of world.beacons || []) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * Math.max(0.25, b.strength), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(168, 85, 247, ${0.35 * b.strength})`;
      ctx.stroke();
      ctx.fillStyle = `rgba(216, 180, 254, ${0.9 * b.strength})`;
      ctx.font = '10px monospace';
      ctx.fillText(`◈ ${b.symbol}`, b.x - 16, b.y - 6);
    }

    // Entities (nutrients & hazards)
    for (const ent of world.entities || []) {
      if (!ent.active) continue;
      ctx.beginPath();
      ctx.arc(ent.x, ent.y, ent.radius, 0, Math.PI * 2);
      ctx.fillStyle = ent.kind === 'nutrient' ? 'rgba(16, 185, 129, 0.25)' : 'rgba(244, 63, 94, 0.25)';
      ctx.fill();
      ctx.strokeStyle = ent.kind === 'nutrient' ? '#10B981' : '#F43F5E';
      ctx.stroke();
    }

    // Organisms
    for (const org of world.organisms || []) {
      const alive = org.status === 'ALIVE';
      const { x, y } = org.position;

      if (alive) {
        // FOV cone
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, org.traits.fovRadius, org.headingRad - 0.65, org.headingRad + 0.65);
        ctx.closePath();
        ctx.fillStyle = org.id === selectedOrgId ? 'rgba(56, 189, 248, 0.12)' : 'rgba(148, 163, 184, 0.05)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(x, y, alive ? 10 : 6, 0, Math.PI * 2);
      ctx.fillStyle = alive ? org.colorTheme : '#475569';
      ctx.fill();
      if (org.id === selectedOrgId) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.fillStyle = alive ? '#E2E8F0' : '#64748B';
      ctx.font = '11px sans-serif';
      ctx.fillText(`${org.name} (${Math.round(org.vitals.energy)}%)`, x + 13, y + 4);

      if (org.speechBubble?.text) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(x - 60, y - 34, 150, 20);
        ctx.fillStyle = '#67E8F9';
        ctx.font = '10px sans-serif';
        ctx.fillText(org.speechBubble.text.slice(0, 26), x - 55, y - 20);
      }
    }
  }, [world, selectedOrgId]);

  const handleCreateWorld = async () => {
    setCreating(true);
    try {
      const res = await fetch('/api/worlds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `v2 Seed #${seedInput}`,
          initialOrganisms: 4,
          manifest: { seed: seedInput, promptMode, signalingMode },
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setWorld(data.data);
        setSelectedOrgId(data.data.organisms?.[0]?.id || null);
        setCouncils([]);
        setBeliefs([]);
      }
    } finally {
      setCreating(false);
    }
  };

  const callAction = async (path: string, body?: any) => {
    if (!world?.worldId) return;
    const res = await fetch(`/api/worlds/${world.worldId}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (data.success && data.data) setWorld(data.data);
  };

  const handleExportWorld = async (format: 'md' | 'json') => {
    if (!world?.worldId) return;
    try {
      const res = await fetch(`/api/worlds/${world.worldId}/export`);
      const data = await res.json();
      if (!data.success || !data.data) return;

      const content =
        format === 'md' ? data.data.markdown : JSON.stringify(data.data, null, 2);
      const mime = format === 'md' ? 'text/markdown;charset=utf-8;' : 'application/json';
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Synthetica_WorldV2_${world.worldId.slice(-6)}_T${world.tick}.${format}`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export World v2 state:', err);
    }
  };

  const selectedOrg = world?.organisms?.find((o) => o.id === selectedOrgId) || world?.organisms?.[0];

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Top World v2 Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            value={seedInput}
            onChange={(e) => setSeedInput(Number(e.target.value))}
            className="w-20 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
            title="PRNG Seed"
          />
          <select
            value={promptMode}
            onChange={(e) => setPromptMode(e.target.value as any)}
            className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
          >
            <option value="guided">Guided Prompt</option>
            <option value="minimal">Minimal (Uncoached)</option>
          </select>
          <select
            value={signalingMode}
            onChange={(e) => setSignalingMode(e.target.value as any)}
            className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
          >
            <option value="natural">Natural Language</option>
            <option value="symbolic">Symbolic (A0..C1)</option>
          </select>
          <button
            onClick={handleCreateWorld}
            disabled={creating}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" /> {creating ? 'Spawning...' : 'New Headless World'}
          </button>
        </div>

        {world && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-cyan-300">
              Tick {world.tick} · {world.status}
            </span>
            {world.status !== 'RUNNING' ? (
              <button onClick={() => callAction('start')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">
                <Play className="w-3.5 h-3.5" /> Run
              </button>
            ) : (
              <button onClick={() => callAction('pause')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold">
                <Pause className="w-3.5 h-3.5" /> Pause
              </button>
            )}
            <button onClick={() => callAction('step')} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">
              <SkipForward className="w-3.5 h-3.5 text-cyan-400" /> Step
            </button>
            <button
              onClick={() => callAction('shock', { message: 'Drought: nutrient patches depleted!', effect: 'drought' })}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 border border-rose-500/40 text-xs font-bold"
            >
              <Zap className="w-3.5 h-3.5" /> Drought Shock
            </button>
            <button
              onClick={() => handleExportWorld('md')}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 text-cyan-300 border border-cyan-500/40 text-xs font-bold"
              title="Export World v2 Report (.md)"
            >
              <Download className="w-3.5 h-3.5" /> .md
            </button>
            <button
              onClick={() => handleExportWorld('json')}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-300 border border-indigo-500/40 text-xs font-bold"
              title="Export World v2 Full State (.json)"
            >
              <Download className="w-3.5 h-3.5" /> .json
            </button>
          </div>
        )}
      </div>

      {!world ? (
        <div className="h-[520px] rounded-2xl border border-dashed border-slate-800 flex flex-col items-center justify-center text-slate-400 gap-2">
          <Activity className="w-8 h-8 text-indigo-400" />
          <p className="text-sm font-semibold text-slate-200">Synthetica v2 Headless World</p>
          <p className="text-xs text-slate-400">Click &ldquo;New Headless World&rdquo; to launch the server-side tick engine with Outcome-Verified Trust.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Thin Canvas */}
          <div className="lg:col-span-8 rounded-2xl overflow-hidden border border-slate-800 bg-[#090D16] flex flex-col">
            <canvas
              ref={canvasRef}
              width={world.manifest?.width || 1100}
              height={world.manifest?.height || 700}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const sx = ((e.clientX - rect.left) / rect.width) * (world.manifest?.width || 1100);
                const sy = ((e.clientY - rect.top) / rect.height) * (world.manifest?.height || 700);
                const hit = world.organisms.find((o) => Math.hypot(o.position.x - sx, o.position.y - sy) < 25);
                if (hit) setSelectedOrgId(hit.id);
              }}
              className="w-full h-auto cursor-pointer"
            />
            <div className="p-2.5 border-t border-slate-800 flex flex-wrap gap-4 text-[11px] font-mono text-slate-400">
              <span>Alive: <strong className="text-emerald-300">{world.summaryMetrics.aliveCount}</strong></span>
              <span>Born/Died: <strong className="text-slate-200">{world.summaryMetrics.totalBorn}/{world.summaryMetrics.totalDied}</strong></span>
              <span>MAPE: <strong className="text-cyan-300">{world.summaryMetrics.meanPredictionError}</strong></span>
              <span>Coop Events: <strong className="text-amber-300">{world.summaryMetrics.cooperationEvents}</strong></span>
              <span>Beacons: <strong className="text-purple-300">{world.beacons.length}</strong></span>
            </div>
          </div>

          {/* Right: Subjective Inspector, Outcome-Verified Trust & Encounters */}
          <div className="lg:col-span-4 flex flex-col gap-3 max-h-[620px] overflow-y-auto">
            {selectedOrg && (
              <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Brain className="w-3.5 h-3.5 text-cyan-400" /> {selectedOrg.name} (Gen {selectedOrg.generation})
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    E:{Math.round(selectedOrg.vitals.energy)}% · H:{Math.round(selectedOrg.vitals.health)}%
                  </span>
                </div>
                {selectedOrg.lastObservation && (
                  <p className="text-[11px] text-slate-300 italic border-l-2 border-cyan-500/50 pl-2">
                    {selectedOrg.lastObservation}
                  </p>
                )}

                {/* Outcome-Verified Trust Map */}
                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-bold text-emerald-300 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Outcome-Verified Trust
                  </div>
                  {(selectedOrg.trustMap || []).length === 0 ? (
                    <p className="text-[10px] text-slate-500">No verified peer outcomes yet.</p>
                  ) : (
                    selectedOrg.trustMap.map((t: any) => {
                      const peer = world.organisms.find((o) => o.id === t.targetOrganismId);
                      return (
                        <div key={t.targetOrganismId} className="flex items-center justify-between text-[10px] font-mono bg-slate-950/80 px-2 py-1 rounded border border-slate-800">
                          <span className="text-slate-200">{peer?.name || t.targetOrganismId.slice(-5)}</span>
                          <span className={t.score >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                            {t.score >= 0 ? `+${t.score}` : t.score} ({t.verifiedHelpful}✓ / {t.verifiedHarmful}✗)
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Subjective Beliefs */}
                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-bold text-indigo-300">
                    Subjective Beliefs ({beliefs.length})
                  </div>
                  {beliefs.slice(0, 5).map((b) => (
                    <div key={b._id} className="p-2 rounded bg-slate-950/80 border border-slate-800 text-[10px] space-y-0.5">
                      <div className="flex justify-between font-mono text-slate-400">
                        <span className="uppercase text-cyan-300">{b.source}</span>
                        <span>conf={b.confidence}</span>
                      </div>
                      <p className="text-slate-200">{b.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Encounters */}
            <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2">
              <div className="text-[10px] uppercase font-bold text-amber-300 flex items-center gap-1">
                <Radio className="w-3 h-3" /> Isolated Encounters ({councils.length})
              </div>
              {councils.slice(0, 6).map((c: any, idx: number) => (
                <div key={c._id || idx} className="p-2 rounded bg-slate-950/80 border border-slate-800 text-[10px] space-y-1">
                  <div className="flex justify-between font-mono text-slate-400">
                    <span>Tick {c.startedAtTick}</span>
                    <span className="text-emerald-300">conv={(c.metrics?.semanticConvergence * 100 || 70).toFixed(0)}%</span>
                  </div>
                  {(c.turns || []).map((t: any, i: number) => (
                    <p key={i} className="text-slate-200">
                      <strong className="text-indigo-300">{t.speakerId.slice(-5)}:</strong> {t.message}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
