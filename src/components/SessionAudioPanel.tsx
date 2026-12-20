import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  AudioWaveform,
  BookOpen,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Sliders,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  AUDIO_CODECS,
  BUILTIN_VOICES,
  PCM_SAMPLE_RATES,
  PROMPT_STARTER_TEMPLATES,
  SUPPORTED_LANGUAGE_HINTS,
  VOICE_MODELS,
} from '../data/catalog';
import type { AudioCodec, PcmSampleRate, StudioConfig } from '../types/grok';
import { getRealtimeWsUrl, getRestEndpoint } from '../lib/schema';

interface SessionAudioPanelProps {
  config: StudioConfig;
  onChange: (updater: (prev: StudioConfig) => StudioConfig) => void;
  onTestForceMessage: () => void;
}

export function SessionAudioPanel({ config, onChange, onTestForceMessage }: SessionAudioPanelProps) {
  const [voiceQuery, setVoiceQuery] = useState('');
  const [keytermDraft, setKeytermDraft] = useState('');

  const filteredVoices = useMemo(() => {
    const q = voiceQuery.trim().toLowerCase();
    if (!q) return BUILTIN_VOICES;
    return BUILTIN_VOICES.filter(
      (v) => v.id.includes(q) || v.tone.toLowerCase().includes(q) || v.style.toLowerCase().includes(q)
    );
  }, [voiceQuery]);

  const handleInputCodecChange = (codec: AudioCodec) => {
    onChange((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        input: {
          ...prev.audio.input,
          codec,
          rate: codec === 'audio/pcmu' || codec === 'audio/pcma' ? 8000 : codec === 'audio/opus' ? 24000 : prev.audio.input.rate,
        },
      },
    }));
  };

  const handleOutputCodecChange = (codec: AudioCodec) => {
    onChange((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        output: {
          ...prev.audio.output,
          codec,
          rate: codec === 'audio/pcmu' || codec === 'audio/pcma' ? 8000 : codec === 'audio/opus' ? 24000 : prev.audio.output.rate,
        },
      },
    }));
  };

  const addKeyterms = () => {
    const parts = keytermDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    onChange((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        input: {
          ...prev.audio.input,
          transcription: {
            ...prev.audio.input.transcription,
            keyterms: Array.from(new Set([...prev.audio.input.transcription.keyterms, ...parts])),
          },
        },
      },
    }));
    setKeytermDraft('');
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Endpoint & Model */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Sliders className="h-4 w-4 text-cyan-500" />
            Endpoint & Model
          </h2>
          <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            {getRealtimeWsUrl(config)}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300">API Host</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['api.grok.com', 'api.x.ai'] as const).map((host) => (
                <button
                  key={host}
                  type="button"
                  onClick={() => onChange((prev) => ({ ...prev, apiHost: host }))}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                    config.apiHost === host
                      ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="font-mono font-medium">{host}</div>
                  <div className="text-[10px] opacity-80">
                    {host === 'api.grok.com' ? 'Primary default' : 'Legacy fallback'}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300">
              Ephemeral Token TTL (10–3600s)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={10}
                max={3600}
                value={config.ephemeralTokenTtlSeconds}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    ephemeralTokenTtlSeconds: Number(e.target.value) || 600,
                  }))
                }
                className="w-28 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-cyan-500 focus:outline-none"
              />
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                POST {getRestEndpoint(config, '/v1/realtime/client_secrets')}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {VOICE_MODELS.map((m) => {
            const selected = config.model === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, model: m.id }))}
                className={`rounded-lg border p-2.5 text-left transition ${
                  selected
                    ? m.deprecated
                      ? 'border-amber-500/60 bg-amber-500/10'
                      : 'border-cyan-500/60 bg-cyan-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">{m.label}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      m.deprecated
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                    }`}
                  >
                    {m.badge}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">{m.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Voice Picker (All 28 Built-in + Custom Voice ID) */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Volume2 className="h-4 w-4 text-cyan-500" />
            Voice ({BUILTIN_VOICES.length} Built-In + Custom)
          </h2>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={config.useCustomVoice}
              onChange={(e) => onChange((prev) => ({ ...prev, useCustomVoice: e.target.checked }))}
              className="rounded border-zinc-300 dark:border-zinc-700 accent-cyan-500"
            />
            Use Custom Voice ID
          </label>
        </div>

        {config.useCustomVoice ? (
          <div className="space-y-2">
            <input
              type="text"
              value={config.customVoiceId}
              onChange={(e) => onChange((prev) => ({ ...prev, customVoiceId: e.target.value }))}
              placeholder="voice_custom_01j9... (from GET /v1/custom-voices)"
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-cyan-500 focus:outline-none"
            />
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Provide a cloned/custom voice ID returned by{' '}
              <code className="font-mono text-cyan-600 dark:text-cyan-400">GET /v1/custom-voices</code>.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={voiceQuery}
                onChange={(e) => setVoiceQuery(e.target.value)}
                placeholder="Filter 28 built-in voices (eve, ara, leo, sal, orion, liora...)"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4">
              {filteredVoices.map((v) => {
                const active = config.voice === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onChange((prev) => ({ ...prev, voice: v.id }))}
                    className={`rounded-lg border px-2.5 py-1.5 text-left transition ${
                      active
                        ? 'border-cyan-500/70 bg-cyan-500/15 text-cyan-900 dark:text-cyan-100'
                        : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-950/50 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="font-mono text-xs font-semibold">{v.id}</div>
                    <div className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">{v.tone}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* System Instructions & Session Behavior */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <BookOpen className="h-4 w-4 text-cyan-500" />
            Instructions, Reasoning & Turn Detection
          </h2>
          <div className="flex flex-wrap items-center gap-1">
            {PROMPT_STARTER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, instructions: tpl.instructions }))}
                className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:text-zinc-300 hover:border-cyan-500/50 hover:text-cyan-700 dark:hover:text-cyan-300"
              >
                + {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={5}
          value={config.instructions}
          onChange={(e) => onChange((prev) => ({ ...prev, instructions: e.target.value }))}
          placeholder="Define role, voice pacing, and Remote MCP tool usage policy..."
          className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5 font-mono text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:border-cyan-500 focus:outline-none"
        />

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {/* Reasoning Effort */}
          <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-2.5">
            <div className="mb-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">reasoning.effort</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['high', 'none'] as const).map((eff) => (
                <button
                  key={eff}
                  type="button"
                  onClick={() => onChange((prev) => ({ ...prev, reasoningEffort: eff }))}
                  className={`rounded-md border py-1 font-mono text-xs transition ${
                    config.reasoningEffort === eff
                      ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {eff}
                </button>
              ))}
            </div>
          </div>

          {/* Turn Detection */}
          <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-2.5">
            <div className="mb-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">turn_detection</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    turnDetection: { ...prev.turnDetection, mode: 'server_vad' },
                  }))
                }
                className={`rounded-md border py-1 font-mono text-[11px] transition ${
                  config.turnDetection.mode === 'server_vad'
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                server_vad
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    turnDetection: { ...prev.turnDetection, mode: 'manual' },
                  }))
                }
                className={`rounded-md border py-1 font-mono text-[11px] transition ${
                  config.turnDetection.mode === 'manual'
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                null (manual)
              </button>
            </div>
            {config.turnDetection.mode === 'server_vad' && (
              <div className="mt-2 flex items-center gap-1.5">
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400">idle_timeout_ms:</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  placeholder="off"
                  value={config.turnDetection.idle_timeout_ms ?? ''}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      turnDetection: {
                        ...prev.turnDetection,
                        idle_timeout_ms: e.target.value === '' ? null : Number(e.target.value),
                      },
                    }))
                  }
                  className="w-20 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-1.5 py-0.5 font-mono text-[11px] text-zinc-900 dark:text-zinc-100"
                />
              </div>
            )}
          </div>

          {/* Resumption */}
          <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <RefreshCw className="h-3.5 w-3.5 text-cyan-500" />
                resumption
              </span>
              <input
                type="checkbox"
                checked={config.resumption.enabled}
                onChange={(e) => onChange((prev) => ({ ...prev, resumption: { enabled: e.target.checked } }))}
                className="rounded accent-cyan-500"
              />
            </div>
            <p className="mt-1.5 text-[10px] leading-snug text-zinc-500 dark:text-zinc-400">
              Server caches turns for 30m idle. Reconnect with{' '}
              <code className="font-mono">?conversation_id=&lt;id&gt;</code> (opt-in both ways).
            </p>
          </div>
        </div>
      </section>

      {/* Audio Input & Output + grok-transcribe */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          <AudioWaveform className="h-4 w-4 text-cyan-500" />
          Audio Codecs, Transport & grok-transcribe
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Input Audio */}
          <div className="space-y-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Mic className="h-3.5 w-3.5 text-cyan-500" />
                audio.input
              </span>
              <span className="text-[10px] text-zinc-500 dark:text-zinc-400">Dual-accepts JSON & Binary</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Codec</label>
                <select
                  value={config.audio.input.codec}
                  onChange={(e) => handleInputCodecChange(e.target.value as AudioCodec)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  {AUDIO_CODECS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Sample Rate</label>
                {config.audio.input.codec === 'audio/pcm' ? (
                  <select
                    value={config.audio.input.rate}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        audio: {
                          ...prev.audio,
                          input: { ...prev.audio.input, rate: Number(e.target.value) as PcmSampleRate },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100"
                  >
                    {PCM_SAMPLE_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r} Hz
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-100/70 dark:bg-zinc-950/40 px-2 py-1.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    Fixed {config.audio.input.codec === 'audio/opus' ? '24000' : '8000'} Hz
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Transport</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['json', 'binary'] as const).map((tr) => (
                  <button
                    key={tr}
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        audio: { ...prev.audio, input: { ...prev.audio.input, transport: tr } },
                      }))
                    }
                    className={`rounded-md border py-1 font-mono text-xs ${
                      config.audio.input.transport === tr
                        ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {tr}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Output Audio */}
          <div className="space-y-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <Volume2 className="h-3.5 w-3.5 text-cyan-500" />
                audio.output
              </span>
              <span className="text-[10px] text-zinc-500 dark:text-zinc-400">Strict transport (boundary-applied)</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Codec</label>
                <select
                  value={config.audio.output.codec}
                  onChange={(e) => handleOutputCodecChange(e.target.value as AudioCodec)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  {AUDIO_CODECS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id}
                    </option>
                  ))}
                </select>
              </div>

              {config.audio.output.codec === 'audio/pcm' ? (
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Sample Rate</label>
                  <select
                    value={config.audio.output.rate}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        audio: {
                          ...prev.audio,
                          output: { ...prev.audio.output, rate: Number(e.target.value) as PcmSampleRate },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100"
                  >
                    {PCM_SAMPLE_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r} Hz
                      </option>
                    ))}
                  </select>
                </div>
              ) : config.audio.output.codec === 'audio/opus' ? (
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Opus ptime_ms (24kHz)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([10, 20] as const).map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() =>
                          onChange((prev) => ({
                            ...prev,
                            audio: { ...prev.audio, output: { ...prev.audio.output, ptime_ms: pt } },
                          }))
                        }
                        className={`rounded-md border py-1 font-mono text-xs ${
                          config.audio.output.ptime_ms === pt
                            ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {pt}ms
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Sample Rate</label>
                  <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-100/70 dark:bg-zinc-950/40 px-2 py-1.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    Fixed 8000 Hz
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Transport</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['json', 'binary'] as const).map((tr) => (
                    <button
                      key={tr}
                      type="button"
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          audio: { ...prev.audio, output: { ...prev.audio.output, transport: tr } },
                        }))
                      }
                      className={`rounded-md border py-1 font-mono text-xs ${
                        config.audio.output.transport === tr
                          ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {tr}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>Speed</span>
                  <span className="font-mono text-cyan-600 dark:text-cyan-400">
                    {config.audio.output.speed.toFixed(2)}x
                  </span>
                </label>
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={config.audio.output.speed}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      audio: { ...prev.audio, output: { ...prev.audio.output, speed: Number(e.target.value) } },
                    }))
                  }
                  className="mt-1 w-full accent-cyan-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* grok-transcribe */}
        <div className="mt-4 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Live Input Captions (<code className="font-mono text-cyan-600 dark:text-cyan-400">grok-transcribe</code>)
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Streams <code className="font-mono">conversation.item.input_audio_transcription.updated</code> events.
              </p>
            </div>
            <input
              type="checkbox"
              checked={config.audio.input.transcription.enabled}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  audio: {
                    ...prev.audio,
                    input: {
                      ...prev.audio.input,
                      transcription: { ...prev.audio.input.transcription, enabled: e.target.checked },
                    },
                  },
                }))
              }
              className="h-4 w-4 rounded accent-cyan-500"
            />
          </div>

          {config.audio.input.transcription.enabled && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                  language_hint (20 official BCP-47 codes — no bare es / pt)
                </label>
                <select
                  value={config.audio.input.transcription.language_hint}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      audio: {
                        ...prev.audio,
                        input: {
                          ...prev.audio.input,
                          transcription: { ...prev.audio.input.transcription, language_hint: e.target.value },
                        },
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  <option value="">Auto-detect (omit language_hint)</option>
                  {SUPPORTED_LANGUAGE_HINTS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                  keyterms ({config.audio.input.transcription.keyterms.length}/100, max 50 chars each)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={keytermDraft}
                    onChange={(e) => setKeytermDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addKeyterms();
                      }
                    }}
                    placeholder="Comma-separated terms, press Enter"
                    className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={addKeyterms}
                    className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800 px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:border-cyan-500/50"
                  >
                    Add
                  </button>
                </div>
                {config.audio.input.transcription.keyterms.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {config.audio.input.transcription.keyterms.map((term) => (
                      <span
                        key={term}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300"
                      >
                        {term}
                        <button
                          type="button"
                          onClick={() =>
                            onChange((prev) => ({
                              ...prev,
                              audio: {
                                ...prev.audio,
                                input: {
                                  ...prev.audio.input,
                                  transcription: {
                                    ...prev.audio.input.transcription,
                                    keyterms: prev.audio.input.transcription.keyterms.filter((t) => t !== term),
                                  },
                                },
                              },
                            }))
                          }
                          className="text-zinc-400 hover:text-rose-500"
                          aria-label={`Remove ${term}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Pronunciation Replace Map */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Pronunciation <code className="font-mono text-cyan-600 dark:text-cyan-400">replace</code> Map
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Up to 200 respellings or <code className="font-mono">/IPA/</code> overrides (alters spoken audio without modifying transcript).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                replace: [...prev.replace, { id: `rep-${Date.now()}`, key: '', value: '' }],
              }))
            }
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Entry
          </button>
        </div>

        {config.replace.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-3 text-center text-xs text-zinc-500">
            No pronunciation overrides configured.
          </div>
        ) : (
          <div className="space-y-1.5">
            {config.replace.map((item) => (
              <div key={item.id} className="flex items-center gap-2">
                <input
                  type="text"
                  value={item.key}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      replace: prev.replace.map((r) => (r.id === item.id ? { ...r, key: e.target.value } : r)),
                    }))
                  }
                  placeholder="Term (<=100 chars, e.g. nginx)"
                  className="w-1/3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100"
                />
                <span className="text-xs text-zinc-400">→</span>
                <input
                  type="text"
                  value={item.value}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      replace: prev.replace.map((r) => (r.id === item.id ? { ...r, value: e.target.value } : r)),
                    }))
                  }
                  placeholder="Respelling or /IPA/ (<=128 chars)"
                  className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange((prev) => ({ ...prev, replace: prev.replace.filter((r) => r.id !== item.id) }))
                  }
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500"
                  aria-label="Delete replace entry"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SpaceXSI Realtime Extensions */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          <Zap className="h-4 w-4 text-violet-500" />
          SpaceXSI Realtime Extensions
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-violet-700 dark:text-violet-300">force_message</span>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={config.forceMessage.interruptible}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      forceMessage: { ...prev.forceMessage, interruptible: e.target.checked },
                    }))
                  }
                  className="rounded accent-violet-500"
                />
                interruptible
              </label>
            </div>
            <textarea
              rows={3}
              value={config.forceMessage.text}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  forceMessage: { ...prev.forceMessage, text: e.target.value },
                }))
              }
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2 text-xs text-zinc-900 dark:text-zinc-100"
            />
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>Do NOT send response.create</strong> — <code className="font-mono">force_message</code> IS the turn.
              </span>
            </div>
            <button
              type="button"
              onClick={onTestForceMessage}
              className="w-full rounded-lg border border-violet-500/40 bg-violet-500/15 py-1.5 text-xs font-medium text-violet-800 dark:text-violet-200 hover:bg-violet-500/25 transition"
            >
              Inject force_message in Simulator →
            </button>
          </div>

          <div className="space-y-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-3">
            <div className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300">
              response.create (per-response instructions)
            </div>
            <textarea
              rows={5}
              value={config.responseOverride.instructions}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  responseOverride: { instructions: e.target.value },
                }))
              }
              placeholder="Temporary turn-scoped instructions override..."
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2 text-xs text-zinc-900 dark:text-zinc-100"
            />
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Applies only to a single <code className="font-mono">response.create</code> turn (ideal for idle timeout check-ins or brief summaries).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
