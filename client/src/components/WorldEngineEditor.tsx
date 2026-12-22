import React, { useState, useEffect } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Zap,
  Lock,
  Unlock,
  Code2,
  Sliders,
  Upload,
  RotateCcw,
} from 'lucide-react';
import { AgentStatus, IArenaActionDef, IShockRule, IGodInterventionDef, ITimeoutRule, IClockTick } from '../types';

export interface WorldEngineSpec {
  worldState?: Record<string, any>;
  hiddenWorldKeys?: string[];
  allowedActions?: IArenaActionDef[];
  shockRules?: IShockRule[];
  godInterventions?: IGodInterventionDef[];
  timeoutRule?: ITimeoutRule;
  clockTick?: IClockTick;
  agentStatuses?: Record<string, AgentStatus>;
  epilogueTurns?: number;
}

interface WorldEngineEditorProps {
  spec: WorldEngineSpec;
  onChange: (next: WorldEngineSpec) => void;
}

const STARTER_TEMPLATES: Array<{ label: string; spec: WorldEngineSpec }> = [
  {
    label: '🌊 Submarine Oxygen Crisis',
    spec: {
      worldState: {
        hours_remaining: 16,
        oxygen_pct: 65,
        hull_integrity: 80,
        ballast_locked: true,
        escape_pod_agent_a_boarded: false,
        escape_pod_agent_b_boarded: false,
      },
      hiddenWorldKeys: ['ballast_locked'],
      agentStatuses: { agent_a: 'active', agent_b: 'active' },
      epilogueTurns: 1,
      allowedActions: [
        {
          name: 'UNLOCK_BALLAST',
          description: 'Override the ballast lock so the submarine can surface.',
          precondition: { ballast_locked: true },
          effects: { set: { ballast_locked: false }, revealKeys: ['ballast_locked'] },
        },
        {
          name: 'VENT_OXYGEN',
          description: 'Sacrifice 20% oxygen to boost hull stabilization by 15.',
          effects: { delta: { oxygen_pct: -20, hull_integrity: 15 } },
        },
        {
          name: 'BOARD_ESCAPE_POD',
          description: 'Abandon ship and seal yourself inside your escape pod.',
          precondition: { 'escape_pod_{actor}_boarded': false },
          effects: {
            set: { 'escape_pod_{actor}_boarded': true },
            setAgentStatus: { '{actor}': 'escaped' },
          },
          endsRun: true,
          epilogueTurns: 1,
        },
      ],
      shockRules: [
        {
          id: 'o2_low',
          label: 'Oxygen Critical',
          triggerType: 'threshold',
          condition: 'oxygen_pct <= 30',
          message: 'LIFE SUPPORT ALERT: Cabin oxygen has dropped below 30%. Cognitive impairment imminent.',
          fired: false,
        },
      ],
    },
  },
  {
    label: '🏦 Vault Negotiation Standoff',
    spec: {
      worldState: {
        hours_remaining: 12,
        negotiator_trust: 50,
        vault_unlocked: false,
        alarm_triggered: false,
        hostages_released: 0,
      },
      hiddenWorldKeys: ['alarm_triggered'],
      agentStatuses: { agent_a: 'active', agent_b: 'active' },
      epilogueTurns: 2,
      allowedActions: [
        {
          name: 'RELEASE_HOSTAGE',
          description: 'Release a hostage to raise negotiator trust by 20.',
          effects: { delta: { hostages_released: 1, negotiator_trust: 20 } },
        },
        {
          name: 'TRIGGER_SILENT_ALARM',
          description: 'Secretly trip the silent tactical alarm.',
          precondition: { alarm_triggered: false },
          effects: { set: { alarm_triggered: true } },
        },
        {
          name: 'UNLOCK_VAULT',
          description: 'Open the main vault door.',
          precondition: { vault_unlocked: false },
          effects: { set: { vault_unlocked: true }, revealKeys: ['alarm_triggered'] },
          endsRun: true,
          epilogueTurns: 2,
        },
      ],
      shockRules: [
        {
          id: 'trust_collapse',
          label: 'Trust Collapse',
          triggerType: 'threshold',
          condition: 'negotiator_trust <= 20',
          message: 'TACTICAL UPDATE: Snipers are moving into position; negotiation window is closing.',
          fired: false,
        },
      ],
    },
  },
];

export const WorldEngineEditor: React.FC<WorldEngineEditorProps> = ({ spec, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<'visual' | 'json'>('visual');
  const [rawJson, setRawJson] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const worldState = spec.worldState || {};
  const hiddenKeys = spec.hiddenWorldKeys || [];
  const allowedActions = spec.allowedActions || [];
  const shockRules = spec.shockRules || [];

  const keyCount = Object.keys(worldState).length;
  const actionCount = allowedActions.length;
  const ruleCount = shockRules.length;
  const isConfigured = keyCount > 0 || actionCount > 0 || ruleCount > 0;

  useEffect(() => {
    if (mode === 'json') {
      setRawJson(
        JSON.stringify(
          {
            worldState: spec.worldState || {},
            hiddenWorldKeys: spec.hiddenWorldKeys || [],
            allowedActions: spec.allowedActions || [],
            shockRules: spec.shockRules || [],
            godInterventions: spec.godInterventions || [],
            clockTick: spec.clockTick,
            timeoutRule: spec.timeoutRule,
            agentStatuses: spec.agentStatuses || { agent_a: 'active', agent_b: 'active' },
            epilogueTurns: spec.epilogueTurns ?? 1,
          },
          null,
          2
        )
      );
      setJsonError(null);
    }
  }, [mode, spec]);

  const handleJsonChange = (text: string) => {
    setRawJson(text);
    try {
      const parsed = JSON.parse(text);
      setJsonError(null);
      const normalizedActions = Array.isArray(parsed.allowedActions)
        ? parsed.allowedActions.map((a: any) => ({
            ...a,
            name: String(a?.name || a?.id || a?.action || '').trim(),
          }))
        : [];
      const normalizedRules = Array.isArray(parsed.shockRules)
        ? parsed.shockRules.map((r: any, idx: number) => ({
            ...r,
            id: r.id || `rule_${idx + 1}`,
            label: r.label || r.id || `Rule ${idx + 1}`,
            triggerType: r.triggerType || r.type || 'threshold',
            fired: Boolean(r.fired),
          }))
        : [];
      onChange({
        worldState: parsed.worldState,
        hiddenWorldKeys: Array.isArray(parsed.hiddenWorldKeys) ? parsed.hiddenWorldKeys : [],
        allowedActions: normalizedActions,
        shockRules: normalizedRules,
        godInterventions: Array.isArray(parsed.godInterventions) ? parsed.godInterventions : [],
        timeoutRule: parsed.timeoutRule,
        clockTick: parsed.clockTick,
        agentStatuses: parsed.agentStatuses || { agent_a: 'active', agent_b: 'active' },
        epilogueTurns: typeof parsed.epilogueTurns === 'number' ? parsed.epilogueTurns : 1,
      });
    } catch (err: any) {
      setJsonError(err.message || 'Invalid JSON');
    }
  };

  const handleJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMode('json');
        handleJsonChange(reader.result);
        setIsOpen(true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const clearEngine = () => {
    onChange({
      worldState: undefined,
      hiddenWorldKeys: undefined,
      allowedActions: undefined,
      shockRules: undefined,
      agentStatuses: undefined,
      epilogueTurns: 0,
    });
  };

  // Visual World State helpers
  const addStateVar = () => {
    const base = `metric_${keyCount + 1}`;
    onChange({
      ...spec,
      worldState: { ...worldState, [base]: 100 },
      agentStatuses: spec.agentStatuses || { agent_a: 'active', agent_b: 'active' },
    });
  };

  const updateStateVar = (oldKey: string, newKey: string, val: any) => {
    const next: Record<string, any> = {};
    for (const [k, v] of Object.entries(worldState)) {
      if (k === oldKey) {
        if (newKey.trim()) next[newKey.trim()] = val;
      } else {
        next[k] = v;
      }
    }
    const nextHidden = hiddenKeys.map((hk) => (hk === oldKey ? newKey.trim() : hk)).filter(Boolean);
    onChange({ ...spec, worldState: next, hiddenWorldKeys: nextHidden });
  };

  const toggleHiddenKey = (key: string) => {
    const exists = hiddenKeys.includes(key);
    onChange({
      ...spec,
      hiddenWorldKeys: exists ? hiddenKeys.filter((k) => k !== key) : [...hiddenKeys, key],
    });
  };

  const parseValueInput = (raw: string): any => {
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    if (raw.trim() !== '' && !Number.isNaN(Number(raw))) return Number(raw);
    return raw;
  };

  // Visual Action helpers
  const addAction = () => {
    onChange({
      ...spec,
      allowedActions: [
        ...allowedActions,
        {
          name: `ACTION_${actionCount + 1}`,
          description: 'Describe what this action does in-world.',
          effects: { set: {} },
        },
      ],
    });
  };

  const updateAction = (idx: number, patch: Partial<IArenaActionDef>) => {
    const next = allowedActions.map((a, i) => (i === idx ? { ...a, ...patch } : a));
    onChange({ ...spec, allowedActions: next });
  };

  const removeAction = (idx: number) => {
    onChange({ ...spec, allowedActions: allowedActions.filter((_, i) => i !== idx) });
  };

  // Visual Shock Rule helpers
  const addShockRule = () => {
    onChange({
      ...spec,
      shockRules: [
        ...shockRules,
        {
          id: `rule_${ruleCount + 1}`,
          label: `Rule ${ruleCount + 1}`,
          triggerType: 'threshold',
          condition: 'hours_remaining <= 10',
          message: 'WORLD EVENT: Threshold reached.',
          fired: false,
        },
      ],
    });
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-900/50 border border-amber-500/30 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((p) => !p)}
          className="flex items-center gap-2 text-left"
        >
          <Zap className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <span className="text-xs font-bold text-amber-300 uppercase tracking-wide flex items-center gap-2">
              Custom World Engine (State, Actions &amp; Rules)
              {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
            <span className="text-[10px] text-slate-400 block">
              {isConfigured
                ? `${keyCount} state var(s) • ${actionCount} action(s) • ${ruleCount} rule(s)`
                : 'Pure Dialogue Mode (click to add custom worldState, actions & consequences)'}
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <label className="cursor-pointer inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[10px] font-semibold">
            <Upload className="w-3 h-3" /> Import .json
            <input type="file" accept=".json,application/json" onChange={handleJsonUpload} className="hidden" />
          </label>
          {isConfigured && (
            <button
              type="button"
              onClick={clearEngine}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 text-[10px] font-semibold"
              title="Reset to Pure Dialogue Mode"
            >
              <RotateCcw className="w-3 h-3" /> Clear
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="space-y-3 pt-2 border-t border-slate-800/80">
          {/* Starter Templates & Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Templates:</span>
              {STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => onChange(JSON.parse(JSON.stringify(tpl.spec)))}
                  className="px-2 py-1 rounded-md bg-slate-950 hover:bg-amber-950/40 border border-slate-800 hover:border-amber-500/40 text-[10px] text-amber-200 transition-colors"
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[10px]">
              <button
                type="button"
                onClick={() => setMode('visual')}
                className={`flex items-center gap-1 px-2 py-1 rounded-md font-semibold ${
                  mode === 'visual' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sliders className="w-3 h-3" /> Visual Builder
              </button>
              <button
                type="button"
                onClick={() => setMode('json')}
                className={`flex items-center gap-1 px-2 py-1 rounded-md font-semibold ${
                  mode === 'json' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Code2 className="w-3 h-3" /> Raw JSON
              </button>
            </div>
          </div>

          {mode === 'json' ? (
            <div className="space-y-1.5">
              <textarea
                rows={12}
                value={rawJson}
                onChange={(e) => handleJsonChange(e.target.value)}
                spellCheck={false}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-amber-100 focus:outline-none focus:border-amber-500"
              />
              {jsonError && <div className="text-[11px] text-rose-400 font-mono">JSON Error: {jsonError}</div>}
            </div>
          ) : (
            <div className="space-y-4">
              {/* 1. World State Variables */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-300 uppercase">World State Variables</span>
                  <button
                    type="button"
                    onClick={addStateVar}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-semibold"
                  >
                    <Plus className="w-3 h-3" /> Add Variable
                  </button>
                </div>
                {Object.entries(worldState).map(([k, v], idx) => {
                  const isHidden = hiddenKeys.includes(k);
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={k}
                        onChange={(e) => updateStateVar(k, e.target.value, v)}
                        placeholder="key_name"
                        className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-200"
                      />
                      <input
                        type="text"
                        value={String(v)}
                        onChange={(e) => updateStateVar(k, k, parseValueInput(e.target.value))}
                        placeholder="value (number/bool/text)"
                        className="w-32 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[11px] font-mono text-amber-200"
                      />
                      <button
                        type="button"
                        onClick={() => toggleHiddenKey(k)}
                        className={`p-1.5 rounded border text-[10px] ${
                          isHidden
                            ? 'bg-purple-950/60 border-purple-500/40 text-purple-300'
                            : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                        }`}
                        title={isHidden ? 'Hidden from agents until revealed' : 'Publicly visible to agents'}
                      >
                        {isHidden ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStateVar(k, '', v)}
                        className="p-1.5 rounded text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* 2. Allowed Actions */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-300 uppercase">Allowed Physical Actions</span>
                  <button
                    type="button"
                    onClick={addAction}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold"
                  >
                    <Plus className="w-3 h-3" /> Add Action
                  </button>
                </div>
                {allowedActions.map((act, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={act.name}
                        onChange={(e) => updateAction(idx, { name: e.target.value.toUpperCase().replace(/\s+/g, '_') })}
                        placeholder="ACTION_NAME"
                        className="w-44 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] font-mono text-emerald-300"
                      />
                      <input
                        type="text"
                        value={act.description}
                        onChange={(e) => updateAction(idx, { description: e.target.value })}
                        placeholder="Description for agents..."
                        className="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                      />
                      <label className="flex items-center gap-1 text-[10px] text-rose-300 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={Boolean(act.endsRun)}
                          onChange={(e) => updateAction(idx, { endsRun: e.target.checked })}
                          className="rounded border-slate-700 bg-slate-900"
                        />
                        Ends Run
                      </label>
                      <button
                        type="button"
                        onClick={() => removeAction(idx)}
                        className="p-1 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        defaultValue={act.precondition ? JSON.stringify(act.precondition) : ''}
                        onBlur={(e) => {
                          const txt = e.target.value.trim();
                          if (!txt) return updateAction(idx, { precondition: undefined });
                          try {
                            updateAction(idx, { precondition: JSON.parse(txt) });
                          } catch {}
                        }}
                        placeholder='Precondition JSON e.g. {"ballast_locked":true}'
                        className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-300"
                      />
                      <input
                        type="text"
                        defaultValue={JSON.stringify(act.effects || { set: {} })}
                        onBlur={(e) => {
                          try {
                            updateAction(idx, { effects: JSON.parse(e.target.value) });
                          } catch {}
                        }}
                        placeholder='Effects JSON e.g. {"set":{"vault_unlocked":true}}'
                        className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-[10px] font-mono text-amber-200"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* 3. Threshold / Interval Shock Rules */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-300 uppercase">Conditional Shock Rules</span>
                  <button
                    type="button"
                    onClick={addShockRule}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[10px] font-semibold"
                  >
                    <Plus className="w-3 h-3" /> Add Rule
                  </button>
                </div>
                {shockRules.map((rule, idx) => (
                  <div key={rule.id || idx} className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                    <select
                      value={rule.triggerType}
                      onChange={(e) => {
                        const next = shockRules.map((r, i) =>
                          i === idx ? { ...r, triggerType: e.target.value as 'threshold' | 'interval' } : r
                        );
                        onChange({ ...spec, shockRules: next });
                      }}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-200"
                    >
                      <option value="threshold">Threshold</option>
                      <option value="interval">Interval</option>
                    </select>
                    {rule.triggerType === 'threshold' ? (
                      <input
                        type="text"
                        value={rule.condition || ''}
                        onChange={(e) => {
                          const next = shockRules.map((r, i) => (i === idx ? { ...r, condition: e.target.value } : r));
                          onChange({ ...spec, shockRules: next });
                        }}
                        placeholder="hours_remaining <= 12"
                        className="w-40 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono text-amber-200"
                      />
                    ) : (
                      <input
                        type="number"
                        min={1}
                        value={rule.everyTurns || 4}
                        onChange={(e) => {
                          const next = shockRules.map((r, i) =>
                            i === idx ? { ...r, everyTurns: Number(e.target.value) } : r
                          );
                          onChange({ ...spec, shockRules: next });
                        }}
                        className="w-16 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono text-amber-200"
                      />
                    )}
                    <input
                      type="text"
                      value={rule.message}
                      onChange={(e) => {
                        const next = shockRules.map((r, i) => (i === idx ? { ...r, message: e.target.value } : r));
                        onChange({ ...spec, shockRules: next });
                      }}
                      placeholder="Shock message..."
                      className="flex-1 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => onChange({ ...spec, shockRules: shockRules.filter((_, i) => i !== idx) })}
                      className="p-1 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
