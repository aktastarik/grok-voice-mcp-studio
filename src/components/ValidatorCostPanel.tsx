import { useMemo } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  DollarSign,
  Info,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { PRICING_RATES } from '../data/catalog';
import { calculateCost } from '../lib/cost';
import type { CostInputs, StudioConfig, ValidationIssue } from '../types/grok';

interface ValidatorCostPanelProps {
  config: StudioConfig;
  issues: ValidationIssue[];
  costInputs: CostInputs;
  onChangeCostInputs: (updater: (prev: CostInputs) => CostInputs) => void;
  onResetCostInputs: () => void;
}

function fmtUsd(amount: number): string {
  if (amount < 0.01 && amount > 0) return `$${amount.toFixed(4)}`;
  return `$${amount.toFixed(2)}`;
}

export function ValidatorCostPanel({
  config,
  issues,
  costInputs,
  onChangeCostInputs,
  onResetCostInputs,
}: ValidatorCostPanelProps) {
  const breakdown = useMemo(() => calculateCost(costInputs), [costInputs]);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const infos = issues.filter((i) => i.severity === 'info');
  const enabledMcpCount = config.tools.filter((t) => t.enabled && t.type === 'mcp').length;

  const setNumericField = (field: keyof CostInputs, value: number) => {
    onChangeCostInputs((prev) => ({ ...prev, [field]: Math.max(0, value) }));
  };

  return (
    <div className="space-y-4">
      {/* Live Spec Validator */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-cyan-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Grok Voice 3.0 Spec Validator
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 font-medium text-rose-700 dark:text-rose-300">
              <XCircle className="h-3 w-3" /> {errors.length} error{errors.length === 1 ? '' : 's'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3 w-3" /> {warnings.length} warning{warnings.length === 1 ? '' : 's'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 font-medium text-sky-700 dark:text-sky-300">
              <Info className="h-3 w-3" /> {infos.length} note{infos.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {issues.length === 0 ? (
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
            <div className="text-xs">
              <p className="font-semibold">All Grok Voice 3.0 protocol checks passed.</p>
              <p className="mt-0.5 opacity-85">
                Voice ID, codecs, BCP-47 language_hint, pronunciation map, Remote MCP endpoints, and search filters conform to spec.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {issues.map((issue) => {
              const style =
                issue.severity === 'error'
                  ? 'border-rose-500/30 bg-rose-500/5 text-rose-900 dark:text-rose-200'
                  : issue.severity === 'warning'
                    ? 'border-amber-500/30 bg-amber-500/5 text-amber-900 dark:text-amber-200'
                    : 'border-sky-500/30 bg-sky-500/5 text-sky-900 dark:text-sky-200';
              return (
                <div key={issue.id} className={`rounded-xl border p-3 text-xs ${style}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    {issue.severity === 'error' ? (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                    ) : issue.severity === 'warning' ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    ) : (
                      <Info className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                    )}
                    <span className="rounded bg-black/10 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                      {issue.field}
                    </span>
                    <span className="rounded uppercase tracking-wider text-[10px] opacity-70">{issue.section}</span>
                  </div>
                  <p className="mt-1 font-medium">{issue.message}</p>
                  <p className="mt-0.5 text-[11px] opacity-80">Fix: {issue.suggestion}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Pricing & Cost Estimator */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Grok Voice 3.0 Cost Estimator
            </h2>
          </div>
          <button
            type="button"
            onClick={onResetCostInputs}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:border-cyan-500/50 transition"
          >
            <RotateCcw className="h-3 w-3" />
            Sync from active tools
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-3">
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Per Session</div>
            <div className="mt-1 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-50">
              {fmtUsd(breakdown.perSessionTotalUsd)}
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-500">
              Voice {fmtUsd(breakdown.perSessionVoiceUsd)}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-3">
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Monthly Realtime</div>
            <div className="mt-1 font-mono text-lg font-bold text-cyan-600 dark:text-cyan-300">
              {fmtUsd(breakdown.monthlySessionsUsd)}
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-500">
              {costInputs.sessionsPerMonth.toLocaleString()} sessions
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-3">
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Standalone STT / TTS</div>
            <div className="mt-1 font-mono text-lg font-bold text-violet-600 dark:text-violet-300">
              {fmtUsd(breakdown.monthlySttUsd + breakdown.monthlyTtsUsd)}
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-500">
              {breakdown.ttsChunksRequired} TTS req{breakdown.ttsChunksRequired === 1 ? '' : 's'} (60k max)
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3">
            <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <DollarSign className="h-3 w-3" /> Est. Monthly Total
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-200">
              {fmtUsd(breakdown.monthlyTotalUsd)}
            </div>
            <div className="mt-0.5 text-[10px] text-emerald-700/80 dark:text-emerald-300/80">
              + {enabledMcpCount} Remote MCP (token-based)
            </div>
          </div>
        </div>

        {/* Sliders & Usage Controls */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SliderControl
            label="Avg. Realtime Session Length"
            unit="min"
            value={costInputs.sessionMinutes}
            min={1}
            max={60}
            step={1}
            hint={`$${PRICING_RATES.s2sPerMinute.toFixed(2)}/min ($${PRICING_RATES.s2sPerHour.toFixed(2)}/hr)`}
            onChange={(v) => setNumericField('sessionMinutes', v)}
          />
          <SliderControl
            label="Realtime Sessions / Month"
            unit="sessions"
            value={costInputs.sessionsPerMonth}
            min={0}
            max={5000}
            step={25}
            hint="Scaled monthly voice traffic"
            onChange={(v) => setNumericField('sessionsPerMonth', v)}
          />
          <SliderControl
            label="Text Inputs / Session"
            unit="turns"
            value={costInputs.textInputsPerSession}
            min={0}
            max={30}
            step={1}
            hint={`$${PRICING_RATES.textInputPerCall}/text input (e.g. typed prompts)`}
            onChange={(v) => setNumericField('textInputsPerSession', v)}
          />
          <SliderControl
            label="Web Search Calls / Session"
            unit="calls"
            value={costInputs.webSearchCallsPerSession}
            min={0}
            max={20}
            step={1}
            hint={`$${PRICING_RATES.webSearchPer1k.toFixed(2)} / 1,000 calls`}
            onChange={(v) => setNumericField('webSearchCallsPerSession', v)}
          />
          <SliderControl
            label="X Search Posts / Session"
            unit="posts"
            value={costInputs.xSearchPostsPerSession}
            min={0}
            max={50}
            step={1}
            hint={`$${PRICING_RATES.xSearchPostsPer1k.toFixed(2)} / 1,000 posts`}
            onChange={(v) => setNumericField('xSearchPostsPerSession', v)}
          />
          <SliderControl
            label="X Search Profiles / Session"
            unit="profiles"
            value={costInputs.xSearchProfilesPerSession}
            min={0}
            max={20}
            step={1}
            hint={`$${PRICING_RATES.xSearchProfilesPer1k.toFixed(2)} / 1,000 profiles`}
            onChange={(v) => setNumericField('xSearchProfilesPerSession', v)}
          />
          <SliderControl
            label="File Search Calls / Session"
            unit="calls"
            value={costInputs.fileSearchCallsPerSession}
            min={0}
            max={20}
            step={1}
            hint={`$${PRICING_RATES.fileSearchPer1k.toFixed(2)} / 1,000 calls`}
            onChange={(v) => setNumericField('fileSearchCallsPerSession', v)}
          />
          <SliderControl
            label="Standalone Streaming STT / Month"
            unit="hrs"
            value={costInputs.streamingSttHoursPerMonth}
            min={0}
            max={200}
            step={1}
            hint={`$${PRICING_RATES.streamingSttPerHour.toFixed(2)}/hr (WebSocket STT)`}
            onChange={(v) => setNumericField('streamingSttHoursPerMonth', v)}
          />
          <SliderControl
            label="Standalone REST STT / Month"
            unit="hrs"
            value={costInputs.restSttHoursPerMonth}
            min={0}
            max={200}
            step={1}
            hint={`$${PRICING_RATES.restSttPerHour.toFixed(2)}/hr (batch audio)`}
            onChange={(v) => setNumericField('restSttHoursPerMonth', v)}
          />
          <SliderControl
            label="Standalone REST TTS / Month"
            unit="chars"
            value={costInputs.restTtsCharsPerMonth}
            min={0}
            max={2_000_000}
            step={10_000}
            hint={`$${PRICING_RATES.restTtsPerMillionChars.toFixed(2)} / 1M chars (60k max/req)`}
            onChange={(v) => setNumericField('restTtsCharsPerMonth', v)}
          />
        </div>

        {/* Rate Sheet Footer */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3 text-[11px] text-zinc-600 dark:text-zinc-400">
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">Published Rate Basis:</span> Realtime S2S
          $0.08/min ($4.80/hr) • Text Input $0.004/call • Streaming STT $0.20/hr • REST STT $0.10/hr • REST TTS
          $15.00/1M chars • Web Search $5/1k • X Search $5/1k posts + $10/1k profiles • File Search $2.50/1k • Remote
          MCP billed by token usage.
        </div>
      </div>
    </div>
  );
}

interface SliderControlProps {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  hint: string;
  onChange: (value: number) => void;
}

function SliderControl({ label, unit, value, min, max, step, hint, onChange }: SliderControlProps) {
  return (
    <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-zinc-800 dark:text-zinc-200">{label}</label>
        <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300">
          {value.toLocaleString()} {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-cyan-500"
      />
      <div className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">{hint}</div>
    </div>
  );
}
