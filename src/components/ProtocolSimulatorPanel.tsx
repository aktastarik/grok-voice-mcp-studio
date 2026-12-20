import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Clock,
  FastForward,
  Layers,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  SkipForward,
  Terminal,
  Zap,
} from 'lucide-react';
import type { SimEventCategory, SimulatedEvent, StudioConfig } from '../types/grok';
import type { SimulatorAction } from '../lib/simulator';
import { getActiveVoice } from '../lib/schema';
import { JsonViewer } from './JsonViewer';

interface ProtocolSimulatorPanelProps {
  config: StudioConfig;
  events: SimulatedEvent[];
  visibleCount: number;
  isPlaying: boolean;
  speed: 0.5 | 1 | 2;
  conversationId: string;
  onTogglePlay: () => void;
  onStep: () => void;
  onReset: () => void;
  onChangeSpeed: (speed: 0.5 | 1 | 2) => void;
  onTriggerAction: (action: SimulatorAction) => void;
}

const CATEGORY_OPTIONS: Array<{ id: 'all' | SimEventCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'session', label: 'Session' },
  { id: 'audio', label: 'Audio' },
  { id: 'mcp', label: 'Remote MCP' },
  { id: 'tools', label: 'Tools' },
  { id: 'transcript', label: 'Transcript' },
  { id: 'control', label: 'Control' },
];

const ACTION_BUTTONS: Array<{
  action: SimulatorAction;
  label: string;
  hint: string;
  accent: string;
}> = [
  {
    action: 'user_turn',
    label: 'User Voice Turn',
    hint: 'Audio + VAD + grok-transcribe',
    accent: 'border-cyan-500/35 hover:border-cyan-400 text-cyan-700 dark:text-cyan-300 bg-cyan-500/5',
  },
  {
    action: 'mcp_call',
    label: 'Remote MCP Call',
    hint: 'Server-side mcp_call lifecycle',
    accent: 'border-violet-500/35 hover:border-violet-400 text-violet-700 dark:text-violet-300 bg-violet-500/5',
  },
  {
    action: 'force_message',
    label: 'force_message',
    hint: 'SpaceXSI turn (no response.create)',
    accent: 'border-amber-500/35 hover:border-amber-400 text-amber-700 dark:text-amber-300 bg-amber-500/5',
  },
  {
    action: 'idle_timeout',
    label: 'Idle Timeout',
    hint: 'timeout_triggered + override',
    accent: 'border-rose-500/35 hover:border-rose-400 text-rose-700 dark:text-rose-300 bg-rose-500/5',
  },
  {
    action: 'resumption_reconnect',
    label: 'Resumption Reconnect',
    hint: '?conversation_id= 30m cache',
    accent: 'border-emerald-500/35 hover:border-emerald-400 text-emerald-700 dark:text-emerald-300 bg-emerald-500/5',
  },
  {
    action: 'parallel_functions',
    label: 'Parallel Functions',
    hint: 'Batched outputs + playback drain',
    accent: 'border-blue-500/35 hover:border-blue-400 text-blue-700 dark:text-blue-300 bg-blue-500/5',
  },
];

const CATEGORY_BADGE_CLASS: Record<SimEventCategory, string> = {
  session: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
  audio: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
  mcp: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25',
  tools: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25',
  transcript: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  control: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
};

export function ProtocolSimulatorPanel({
  config,
  events,
  visibleCount,
  isPlaying,
  speed,
  conversationId,
  onTogglePlay,
  onStep,
  onReset,
  onChangeSpeed,
  onTriggerAction,
}: ProtocolSimulatorPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | SimEventCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(['evt_0003']));

  const visibleEvents = useMemo(() => events.slice(0, visibleCount), [events, visibleCount]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleEvents.filter((ev) => {
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        ev.type.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        JSON.stringify(ev.payload).toLowerCase().includes(q)
      );
    });
  }, [visibleEvents, categoryFilter, searchQuery]);

  const captions = useMemo(() => {
    const map = new Map<string, { id: string; role: 'user' | 'assistant' | 'system'; text: string; final: boolean }>();
    let anonSeq = 0;
    for (const ev of visibleEvents) {
      if (!ev.captionUpdate) continue;
      const key = ev.captionUpdate.itemId ?? `sys_${++anonSeq}`;
      map.set(key, {
        id: key,
        role: ev.captionUpdate.role,
        text: ev.captionUpdate.text,
        final: ev.captionUpdate.final,
      });
    }
    return Array.from(map.values());
  }, [visibleEvents]);

  const mcpBadges = useMemo(() => {
    const latestByServer = new Map<string, { serverLabel: string; toolName: string; status: 'listing' | 'calling' | 'completed' }>();
    for (const ev of visibleEvents) {
      if (ev.mcpBadge) {
        latestByServer.set(`${ev.mcpBadge.serverLabel}:${ev.mcpBadge.toolName}`, ev.mcpBadge);
      }
    }
    return Array.from(latestByServer.values()).slice(-4);
  }, [visibleEvents]);

  const lastEvent = visibleEvents[visibleEvents.length - 1];
  const isAudioActive = isPlaying || lastEvent?.category === 'audio';
  const activeVoice = getActiveVoice(config);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const waveHeights = [0.45, 0.85, 0.62, 1, 0.72, 0.9, 0.5, 0.82, 0.65, 0.95, 0.55, 0.75];

  return (
    <div className="space-y-4">
      {/* Hero: Simulated Conversation & Caption Preview */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-gradient-to-br from-white via-zinc-50 to-cyan-50/40 dark:from-zinc-900/95 dark:via-zinc-950 dark:to-cyan-950/20 p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 items-center gap-1 rounded-xl border border-cyan-500/25 bg-zinc-950 px-3">
              {waveHeights.map((h, i) => (
                <span
                  key={i}
                  className={`w-1 rounded-full bg-gradient-to-t from-cyan-400 to-violet-400 transition-all ${
                    isAudioActive ? 'animate-wave-bar' : 'opacity-45'
                  }`}
                  style={{
                    height: `${Math.round(h * 22)}px`,
                    animationDelay: `${i * 75}ms`,
                  }}
                />
              ))}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Simulated Conversation &amp; Caption Preview
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Simulation Mode • Offline Trace
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span className="rounded bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 font-mono text-zinc-800 dark:text-zinc-200">
                  {config.model}
                </span>
                <span className="rounded bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 font-mono">
                  voice:{activeVoice}
                </span>
                <span className="rounded bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 font-mono">
                  {config.audio.output.codec} ({config.audio.output.transport})
                </span>
                <span className="rounded bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 font-mono">
                  sim-conv:{conversationId}
                </span>
              </div>
            </div>
          </div>

          {/* Playback Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-cyan-500 transition"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pause' : visibleCount >= events.length ? 'Replay' : 'Play'}
            </button>
            <button
              type="button"
              onClick={onStep}
              disabled={visibleCount >= events.length}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50 disabled:opacity-40 transition"
              title="Advance one protocol event"
            >
              <SkipForward className="h-3.5 w-3.5" />
              Step
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50 transition"
              title="Reset trace to handshake"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <div className="inline-flex items-center rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-0.5 text-[11px]">
              <FastForward className="mx-1 h-3 w-3 text-zinc-400" />
              {([0.5, 1, 2] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeSpeed(s)}
                  className={`rounded-md px-1.5 py-0.5 font-mono font-medium transition ${
                    speed === s
                      ? 'bg-cyan-600 text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Active MCP Execution Badges */}
        {mcpBadges.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              <Server className="h-3 w-3 text-violet-500" />
              Remote MCP Activity:
            </span>
            {mcpBadges.map((b, i) => (
              <span
                key={`${b.serverLabel}-${b.toolName}-${i}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  b.status === 'completed'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    b.status === 'completed' ? 'bg-emerald-500' : 'bg-violet-500 animate-pulse'
                  }`}
                />
                <span className="font-mono">{b.serverLabel}.{b.toolName}</span>
                <span className="opacity-75">({b.status})</span>
              </span>
            ))}
          </div>
        )}

        {/* Live Captions Stream */}
        <div className="mt-3 max-h-48 space-y-2 overflow-y-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-950/70 p-3">
          {captions.length === 0 ? (
            <div className="flex items-center gap-2 py-4 text-xs text-zinc-500 dark:text-zinc-400">
              <MessageSquare className="h-4 w-4 text-cyan-500" />
              <span>Press Play or Step to watch realtime captions, grok-transcribe partials, and spoken turns unfold.</span>
            </div>
          ) : (
            captions.map((cap) => (
              <div
                key={cap.id}
                className={`flex items-start gap-2.5 text-xs ${
                  cap.role === 'system' ? 'justify-center' : ''
                }`}
              >
                {cap.role === 'system' ? (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                    <RefreshCw className="h-3 w-3" />
                    {cap.text}
                  </div>
                ) : (
                  <>
                    <span
                      className={`mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        cap.role === 'user'
                          ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                          : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                      }`}
                    >
                      {cap.role === 'user' ? 'Caller' : activeVoice}
                    </span>
                    <p
                      className={`leading-relaxed ${
                        cap.final
                          ? 'text-zinc-800 dark:text-zinc-100'
                          : 'italic text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {cap.text}
                      {!cap.final && (
                        <span className="ml-1.5 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-medium not-italic text-amber-600 dark:text-amber-300">
                          partial
                        </span>
                      )}
                    </p>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Interactive Scenario Action Triggers */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            <Zap className="h-3.5 w-3.5 text-cyan-500" />
            Inject Protocol Scenarios
          </div>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Showing <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">{visibleCount}</span> /{' '}
            <span className="font-mono">{events.length}</span> events
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ACTION_BUTTONS.map((btn) => (
            <button
              key={btn.action}
              type="button"
              onClick={() => onTriggerAction(btn.action)}
              className={`rounded-xl border px-2.5 py-2 text-left transition ${btn.accent}`}
            >
              <div className="text-xs font-semibold">{btn.label}</div>
              <div className="mt-0.5 text-[10px] opacity-80">{btn.hint}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Event Stream Filter & Timeline */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-1">
            {CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                  categoryFilter === cat.id
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <div className="relative min-w-[190px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter event type or JSON..."
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 py-1.5 pl-8 pr-2.5 text-xs text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 max-h-[540px] space-y-2 overflow-y-auto pr-1">
          {filteredEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
              <Terminal className="mb-2 h-5 w-5 opacity-50" />
              <p>No protocol events match your current filter.</p>
            </div>
          ) : (
            filteredEvents.map((ev, idx) => {
              const isExpanded = expandedIds.has(ev.id);
              const isLatest = idx === filteredEvents.length - 1;
              return (
                <div
                  key={ev.id}
                  className={`rounded-xl border transition ${
                    isLatest
                      ? 'border-cyan-500/40 bg-cyan-500/[0.03] dark:bg-cyan-500/[0.04]'
                      : 'border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(ev.id)}
                    className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left"
                  >
                    <span className="mt-0.5 text-zinc-400">
                      {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] text-zinc-400">#{ev.index}</span>
                        <span
                          className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            ev.direction === 'client'
                              ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {ev.direction === 'client' ? (
                            <ArrowUpRight className="h-2.5 w-2.5" />
                          ) : (
                            <ArrowDownLeft className="h-2.5 w-2.5" />
                          )}
                          {ev.direction}
                        </span>
                        <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {ev.type}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${CATEGORY_BADGE_CLASS[ev.category]}`}
                        >
                          {ev.category}
                        </span>
                        {ev.isBinary && (
                          <span className="inline-flex items-center gap-1 rounded border border-fuchsia-500/30 bg-fuchsia-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-fuchsia-700 dark:text-fuchsia-300">
                            <Layers className="h-2.5 w-2.5" />
                            BIN {ev.binaryBytes ?? 1920}B
                          </span>
                        )}
                        <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                          <Clock className="h-2.5 w-2.5" />+{ev.latencyMs}ms
                          <span className="opacity-60">({ev.timestampMs}ms)</span>
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{ev.summary}</p>
                    </div>
                  </button>
                  {isExpanded && (
                    <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 px-3 py-2.5">
                      <JsonViewer value={ev.payload} compact maxHeightClass="max-h-72" />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Activity className="h-3 w-3 text-cyan-500" />
            Trace adapts dynamically when you edit voice, codecs, transport, VAD, or Remote MCP tools.
          </span>
        </div>
      </div>
    </div>
  );
}
