import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { ArenaView } from './components/ArenaView';
import { MindInspector } from './components/MindInspector';
import { MetricsDock } from './components/MetricsDock';
import { SessionControls } from './components/SessionControls';
import { SessionModal } from './components/SessionModal';
import { HistoryModal } from './components/HistoryModal';
import { ExportModal } from './components/ExportModal';
import { InterventionModal } from './components/InterventionModal';
import { StoryAnalysisModal } from './components/StoryAnalysisModal';
import { AgentKnowledgeView } from './components/AgentKnowledgeView';
import { SpatialArenaView } from './components/SpatialArenaView';
import { WorldV2View } from './components/world/WorldV2View';
import { useDialecticSocket } from './hooks/useDialecticSocket';
import { ISession } from './types';
import { AlertCircle, BookmarkPlus, X, Check } from 'lucide-react';

export const App: React.FC = () => {
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'arena' | 'knowledge' | 'spatial' | 'world_v2'>('arena');
  const [isNewModalOpen, setIsNewModalOpen] = useState<boolean>(false);
  const [modalPrefillSession, setModalPrefillSession] = useState<ISession | null>(null);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isInterventionModalOpen, setIsInterventionModalOpen] = useState<boolean>(false);
  const [isStoryModalOpen, setIsStoryModalOpen] = useState<boolean>(false);
  const [isSavePresetModalOpen, setIsSavePresetModalOpen] = useState<boolean>(false);
  const [savePresetTitle, setSavePresetTitle] = useState<string>('');
  const [isSavingSessionPreset, setIsSavingSessionPreset] = useState<boolean>(false);
  const [savePresetFeedback, setSavePresetFeedback] = useState<string | null>(null);
  const [highlightedTurnIndex, setHighlightedTurnIndex] = useState<number | null>(null);
  const [scrubTurn, setScrubTurn] = useState<number>(1);

  const {
    isConnected,
    session,
    turns,
    reflections,
    thinkingState,
    terminationReason,
    error,
    startSession,
    pauseSession,
    resumeSession,
    stepSession,
    abortSession,
    injectIntervention,
    setSession,
  } = useDialecticSocket(activeSessionId);

  // Sync scrubber to current turn when new turns arrive
  useEffect(() => {
    if (turns.length > 0) {
      setScrubTurn(turns.length);
    }
  }, [turns.length]);

  // Initial load: Fetch the latest session or create a seed genesis session with auto-retry
  useEffect(() => {
    let isCancelled = false;
    let retryTimeout: ReturnType<typeof setTimeout> | null = null;

    const initSession = async (attempt = 1) => {
      try {
        const res = await fetch('/api/sessions');
        if (!res.ok) {
          throw new Error(`Gateway returned HTTP ${res.status}`);
        }
        const data = await res.json();
        if (isCancelled) return;

        if (data.success && data.data && data.data.length > 0) {
          setActiveSessionId(data.data[0]._id);
        } else {
          // Seed genesis session
          const seedRes = await fetch('/api/sessions/seed-genesis', { method: 'POST' });
          const seedData = await seedRes.json();
          if (!isCancelled && seedData.success && seedData.data) {
            setActiveSessionId(seedData.data._id);
          }
        }
      } catch (err: any) {
        if (isCancelled) return;
        // If server is still booting up (e.g. connecting to MongoDB), retry gracefully up to 10 times
        if (attempt <= 10) {
          const delay = Math.min(1000 * Math.pow(1.25, attempt), 3500);
          retryTimeout = setTimeout(() => initSession(attempt + 1), delay);
        } else {
          console.warn('[Synthetica] Backend initialization pending. Will connect when server is online:', err.message);
        }
      }
    };

    initSession();

    return () => {
      isCancelled = true;
      if (retryTimeout) clearTimeout(retryTimeout);
    };
  }, []);

  // Re-fetch initial session if socket connects after initial retry window expired
  useEffect(() => {
    if (!isConnected || activeSessionId) return;
    fetch('/api/sessions')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success && data?.data?.length > 0) {
          setActiveSessionId(data.data[0]._id);
        }
      })
      .catch(() => {});
  }, [isConnected, activeSessionId]);

  const handleCreateSession = async (config: {
    topic: string;
    maxTurns: number;
    agentConfig: {
      agentA: { name: string; corePremise: string; privateBrief?: string; worldLore?: string; colorTheme: string; modelName?: string; temperature?: number };
      agentB: { name: string; corePremise: string; privateBrief?: string; worldLore?: string; colorTheme: string; modelName?: string; temperature?: number };
      extraAgents?: Array<{ id?: string; name: string; corePremise: string; privateBrief?: string; worldLore?: string; colorTheme: string }>;
    };
    epistemicRules?: { socraticOnly: boolean; citeMemory: boolean; strictFalsification: boolean; maxWords?: number; disableMemoryRecall?: boolean; disableReflection?: boolean; channelNoiseRate?: number; messageDelayTurns?: number };
    shockConfig?: { enabled: boolean; everyNTurns: number; shockPrompt?: string };
    promptMode?: 'minimal' | 'guided';
    topology?: 'all_to_all' | 'ring' | 'star' | 'bottleneck' | 'pairwise_random';
    worldLoreMode?: 'shared' | 'asymmetric';
    sharedWorldLore?: string;
    turnMode?: 'round_robin' | 'floor_bidding';
    epilogueTurns?: number;
    worldState?: Record<string, any>;
    allowedActions?: any[];
    hiddenWorldKeys?: string[];
    agentStatuses?: Record<string, any>;
    shockRules?: any[];
    godInterventions?: any[];
    timeoutRule?: any;
    clockTick?: any;
  }) => {
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setActiveSessionId(data.data._id);
      }
    } catch (err) {
      console.error('Error creating new session:', err);
    }
  };

  const handleForkSession = async (turnIndex: number, interventionMessage?: string) => {
    if (!activeSessionId) return;
    try {
      const res = await fetch(`/api/sessions/${activeSessionId}/fork`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turnIndex, interventionMessage }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setActiveSessionId(data.data._id);
        setHighlightedTurnIndex(turnIndex);
      }
    } catch (err) {
      console.error('Failed to fork session:', err);
    }
  };

  const handleExtendSession = async () => {
    if (!activeSessionId) return;
    try {
      const res = await fetch(`/api/sessions/${activeSessionId}/extend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turnsToAdd: 6 }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setSession(data.data);
      }
    } catch (err) {
      console.error('Failed to extend session:', err);
    }
  };

  const handlePatchSession = async (sessionId: string, patchData: Record<string, any>) => {
    try {
      const res = await fetch(`/api/sessions/${sessionId}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patchData),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setSession(data.data);
      }
    } catch (err) {
      console.error('Failed to patch session settings:', err);
    }
  };

  const handleFreshRestart = async () => {
    if (!activeSessionId) return;
    try {
      const res = await fetch(`/api/sessions/${activeSessionId}/restart-fresh`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success && data.data) {
        setActiveSessionId(data.data._id);
        setScrubTurn(1);
        setHighlightedTurnIndex(null);
      }
    } catch (err) {
      console.error('Failed to fresh restart session:', err);
    }
  };

  const openSavePresetModal = () => {
    setSavePresetTitle(session?.topic ? session.topic.slice(0, 60) : '');
    setSavePresetFeedback(null);
    setIsSavePresetModalOpen(true);
  };

  const handleSaveSessionAsPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSessionId || !savePresetTitle.trim() || isSavingSessionPreset) return;
    setIsSavingSessionPreset(true);
    setSavePresetFeedback(null);
    try {
      const res = await fetch(`/api/sessions/${activeSessionId}/save-preset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: savePresetTitle.trim() }),
      });
      const data = await res.json();
      if (!data.success || !data.preset) {
        throw new Error(data.error || 'Failed to save session preset');
      }
      try {
        const raw = localStorage.getItem('synthetica_custom_presets');
        const existing = raw ? JSON.parse(raw) : [];
        const next = [data.preset, ...(Array.isArray(existing) ? existing.filter((p: any) => p._id !== data.preset._id) : [])];
        localStorage.setItem('synthetica_custom_presets', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      setSavePresetFeedback(`Saved "${data.preset.title}"! Load it anytime from + New -> Scenario Presets.`);
      setTimeout(() => {
        setIsSavePresetModalOpen(false);
        setSavePresetFeedback(null);
      }, 1200);
    } catch (err: any) {
      setSavePresetFeedback(err.message || 'Failed to save preset');
    } finally {
      setIsSavingSessionPreset(false);
    }
  };

  const handleGodAction = async (payload: {
    interventionId?: string;
    label: string;
    worldStatePatch?: Record<string, any>;
    agentStatusesPatch?: Record<string, any>;
    endStatus?: 'RESOLVED';
    banner?: string;
  }) => {
    if (!activeSessionId) return;
    try {
      const res = await fetch(`/api/sessions/${activeSessionId}/god-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setSession(data.data);
      }
    } catch (err) {
      console.error('Failed to execute God Mode action:', err);
    }
  };

  const visibleTurns = turns.slice(0, scrubTurn);
  const visibleReflections = reflections.filter((r) => r.turnIndex < scrubTurn);

  return (
    <div className="min-h-screen flex flex-col bg-[#07090E] text-slate-100">
      {/* Top Bar */}
      <Header
        session={session}
        isConnected={isConnected}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenNewModal={() => {
          setModalPrefillSession(null);
          setIsNewModalOpen(true);
        }}
        onOpenHistoryModal={() => setIsHistoryModalOpen(true)}
        onOpenExportModal={() => setIsExportModalOpen(true)}
        onOpenInterventionModal={() => setIsInterventionModalOpen(true)}
        onExtendSession={handleExtendSession}
        onFreshRestart={handleFreshRestart}
        onOpenSavePresetModal={openSavePresetModal}
        onOpenSettingsModal={() => {
          setModalPrefillSession(session);
          setIsNewModalOpen(true);
        }}
        onOpenStoryModal={() => setIsStoryModalOpen(true)}
      />

      {/* Main Workspace */}
      <main className="flex-1 p-4 lg:p-6 flex flex-col gap-5 max-w-[1720px] mx-auto w-full">
        {/* Error notification banner if any */}
        {error && (
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs animate-fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Tab 1: Live Dialectic Arena Cockpit */}
        {activeTab === 'arena' && (
          <>
            {/* Dialectic Cockpit: Arena Stream (2/3) + Mind Inspector (1/3) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-[560px]">
              {/* Arena View: Dual Column Debate Feed */}
              <div className="lg:col-span-8 h-[600px] lg:h-[calc(100vh-14.5rem)] min-h-[560px]">
                <ArenaView
                  session={session}
                  turns={visibleTurns}
                  reflections={visibleReflections}
                  thinkingState={thinkingState}
                  highlightedTurnIndex={highlightedTurnIndex}
                  isConnected={isConnected}
                  onForkTurn={handleForkSession}
                  onStart={startSession}
                  onPause={pauseSession}
                  onResume={resumeSession}
                  onStep={stepSession}
                  onAbort={abortSession}
                  onOpenInterventionModal={() => setIsInterventionModalOpen(true)}
                  onExtendSession={handleExtendSession}
                  onFreshRestart={handleFreshRestart}
                  onOpenSavePresetModal={openSavePresetModal}
                  onOpenSettingsModal={() => {
                    setModalPrefillSession(session);
                    setIsNewModalOpen(true);
                  }}
                  onOpenExportModal={() => setIsExportModalOpen(true)}
                  onOpenNewModal={() => {
                    setModalPrefillSession(null);
                    setIsNewModalOpen(true);
                  }}
                  onOpenHistoryModal={() => setIsHistoryModalOpen(true)}
                  onOpenDossier={() => setActiveTab('knowledge')}
                  onOpenStoryModal={() => setIsStoryModalOpen(true)}
                  onGodAction={handleGodAction}
                />
              </div>

              {/* Mind Inspector: Introspective passes & delta-stances */}
              <div className="lg:col-span-4 h-[520px] lg:h-[calc(100vh-14.5rem)] min-h-[560px]">
                <MindInspector
                  reflections={visibleReflections}
                  session={session}
                  onSelectTurn={(turnIndex) => {
                    setHighlightedTurnIndex(turnIndex);
                    if (turnIndex >= scrubTurn) {
                      setScrubTurn(turnIndex + 1);
                    }
                  }}
                />
              </div>
            </div>

            {/* Session Playback & Stepper Dock */}
            <SessionControls
              session={session}
              turns={turns}
              onStart={startSession}
              onPause={pauseSession}
              onResume={resumeSession}
              onStep={stepSession}
              onAbort={abortSession}
              onFreshRestart={handleFreshRestart}
              currentScrubTurn={scrubTurn}
              onScrubChange={(turn) => {
                setScrubTurn(turn);
                setHighlightedTurnIndex(turn - 1);
              }}
            />

            {/* Bottom Dock: Recharts Convergence Trajectory & Metrics */}
            <MetricsDock
              reflections={visibleReflections}
              session={session}
              onSelectTurn={(turnIndex) => {
                setHighlightedTurnIndex(turnIndex);
                if (turnIndex >= scrubTurn) {
                  setScrubTurn(turnIndex + 1);
                }
              }}
            />
          </>
        )}

        {/* Tab 2: 2D Interactive Spatial World Arena */}
        {activeTab === 'spatial' && (
          <SpatialArenaView session={session} />
        )}

        {/* Tab 3: Synthetica v2 Headless World Lab */}
        {activeTab === 'world_v2' && (
          <WorldV2View />
        )}

        {/* Tab 3: Agent Knowledge Dossier */}
        {activeTab === 'knowledge' && (
          <AgentKnowledgeView
            session={session}
            turns={turns}
            reflections={reflections}
          />
        )}
      </main>

      {/* Topic & Premise Configurator Modal */}
      <SessionModal
        isOpen={isNewModalOpen}
        prefillSession={modalPrefillSession}
        onPatchSession={handlePatchSession}
        onClose={() => {
          setIsNewModalOpen(false);
          setModalPrefillSession(null);
        }}
        onCreateSession={handleCreateSession}
      />

      {/* History & Replay Explorer Modal */}
      <HistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        onSelectSession={(id) => setActiveSessionId(id)}
        activeSessionId={activeSessionId}
      />

      {/* Export Report & Dataset Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        session={session}
        turns={turns}
        reflections={reflections}
      />

      {/* External Intervention Modal */}
      <InterventionModal
        isOpen={isInterventionModalOpen}
        onClose={() => setIsInterventionModalOpen(false)}
        onInject={injectIntervention}
        session={session}
      />

      {/* End-of-Run Story Summary & Emergent Analytics Modal */}
      <StoryAnalysisModal
        isOpen={isStoryModalOpen}
        onClose={() => setIsStoryModalOpen(false)}
        session={session}
        onAnalysisUpdated={(storyAnalysis) =>
          setSession((prev) => (prev ? { ...prev, storyAnalysis } : null))
        }
        onSelectTurn={(turnIndex) => {
          setHighlightedTurnIndex(turnIndex);
          if (turnIndex >= scrubTurn) {
            setScrubTurn(turnIndex + 1);
          }
        }}
      />

      {/* Save Session Snapshot as Preset Modal (z-[60] so it overlays fullscreen ArenaView) */}
      {isSavePresetModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveSessionAsPreset}
            className="w-full max-w-md rounded-2xl bg-[#0D111C] border border-amber-500/40 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
                  <BookmarkPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Snapshot Session as Preset</h3>
                  <p className="text-[11px] text-slate-400">
                    Saves clean initial setup, agents, rules, shocks, World Engine &amp; lore
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSavePresetModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                Preset Name
              </label>
              <input
                type="text"
                value={savePresetTitle}
                onChange={(e) => setSavePresetTitle(e.target.value)}
                placeholder="Enter a name for this scenario preset..."
                autoFocus
                required
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            {savePresetFeedback && (
              <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{savePresetFeedback}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsSavePresetModalOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!savePresetTitle.trim() || isSavingSessionPreset}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-bold flex items-center gap-1.5"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{isSavingSessionPreset ? 'Saving...' : 'Save Preset'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default App;
