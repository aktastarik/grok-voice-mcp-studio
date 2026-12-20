import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { PCM_SAMPLE_RATES, PRICING_RATES, TTS_SPEECH_TAGS } from '../data/catalog';
import { buildAllExports, type ExportTabId } from '../lib/exporters';
import { getNextTabId } from '../lib/tabNavigation';
import type { PcmSampleRate, RestTtsConfig, StudioConfig } from '../types/grok';

interface CodeExporterPanelProps {
  config: StudioConfig;
  onChange: (updater: (prev: StudioConfig) => StudioConfig) => void;
  onNotify: (message: string) => void;
}

const TTS_CODECS: Array<{ id: RestTtsConfig['codec']; label: string }> = [
  { id: 'mp3', label: 'MP3' },
  { id: 'wav', label: 'WAV' },
  { id: 'pcm', label: 'PCM' },
  { id: 'opus', label: 'Opus' },
  { id: 'mulaw', label: 'μ-law' },
  { id: 'alaw', label: 'A-law' },
];

export function CodeExporterPanel({ config, onChange, onNotify }: CodeExporterPanelProps) {
  const [activeTab, setActiveTab] = useState<ExportTabId>('session-json');
  const tabRefs = useRef<Partial<Record<ExportTabId, HTMLButtonElement | null>>>({});
  const [sanitize, setSanitize] = useState(true);
  const [copied, setCopied] = useState(false);

  const artifacts = useMemo(() => buildAllExports(config, sanitize), [config, sanitize]);
  const activeArtifact = artifacts.find((a) => a.id === activeTab) ?? artifacts[0];
  const tabIds = useMemo(() => artifacts.map((a) => a.id), [artifacts]);

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentId: ExportTabId) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const nextId = getNextTabId(tabIds, currentId, e.key);
    if (!nextId) return;
    e.preventDefault();
    setActiveTab(nextId);
    tabRefs.current[nextId]?.focus();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeArtifact.code);
      setCopied(true);
      onNotify(`Copied ${activeArtifact.filename} to clipboard`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Clipboard access blocked — select and copy code manually.');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([activeArtifact.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeArtifact.filename;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${activeArtifact.filename}`);
  };

  const insertTtsTag = (snippet: string) => {
    onChange((prev) => ({
      ...prev,
      restTts: {
        ...prev.restTts,
        text: `${prev.restTts.text.trimEnd()} ${snippet}`.trim(),
      },
    }));
  };

  const charCount = config.restTts.text.length;
  const overTtsLimit = charCount > PRICING_RATES.restTtsMaxCharsPerRequest;

  return (
    <div className="space-y-4">
      {/* Header & Sanitize Control */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-cyan-500" />
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Production Code &amp; Spec Exporter
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Every snippet mirrors your live voice, codec, transport, Remote MCP servers, and SpaceXSI settings.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSanitize((s) => !s)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              sanitize
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {sanitize ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
            <span>{sanitize ? 'Sanitize Secrets: ON' : 'Sanitize Secrets: OFF (Raw Tokens)'}</span>
          </button>
        </div>

        {/* 6 Export Tabs */}
        <div
          role="tablist"
          aria-label="Export code formats"
          aria-orientation="horizontal"
          className="mt-4 flex flex-wrap gap-1.5 border-t border-zinc-200 dark:border-zinc-800 pt-3"
        >
          {artifacts.map((art) => {
            const isActive = activeArtifact.id === art.id;
            return (
              <button
                key={art.id}
                ref={(el) => {
                  tabRefs.current[art.id] = el;
                }}
                id={`exporter-tab-${art.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`exporter-tabpanel-${art.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveTab(art.id)}
                onKeyDown={(e) => handleTabKeyDown(e, art.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-cyan-400 dark:focus-visible:ring-offset-zinc-900 ${
                  isActive
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 shadow-xs'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {art.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        role="tabpanel"
        id={`exporter-tabpanel-${activeArtifact.id}`}
        aria-labelledby={`exporter-tab-${activeArtifact.id}`}
        className="space-y-4"
      >
      {/* Interactive REST TTS Speech Tag Composer */}
      {activeArtifact.id === 'rest-tts' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-violet-500" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-800 dark:text-zinc-200">
                REST TTS Expressive Script &amp; Speech Tags
              </h3>
            </div>
            <span
              className={`font-mono text-[11px] ${
                overTtsLimit ? 'font-semibold text-rose-500' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {charCount.toLocaleString()} / {PRICING_RATES.restTtsMaxCharsPerRequest.toLocaleString()} chars
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              <Sparkles className="h-3 w-3 text-cyan-500" />
              Insert tag:
            </span>
            {TTS_SPEECH_TAGS.map((tag) => (
              <button
                key={tag.label}
                type="button"
                onClick={() => insertTtsTag(tag.snippet)}
                className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 font-mono text-[11px] text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 transition"
              >
                {tag.label}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            value={config.restTts.text}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                restTts: { ...prev.restTts, text: e.target.value },
              }))
            }
            className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 p-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:border-cyan-500 focus:outline-none"
            placeholder="Enter text to synthesize via POST /v1/tts..."
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Output Codec
              </label>
              <div className="flex flex-wrap gap-1.5">
                {TTS_CODECS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        restTts: { ...prev.restTts, codec: c.id },
                      }))
                    }
                    className={`rounded-lg border px-2 py-1 text-xs font-medium transition ${
                      config.restTts.codec === c.id
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Sample Rate (Hz)
              </label>
              <select
                value={config.restTts.sampleRate}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    restTts: { ...prev.restTts, sampleRate: Number(e.target.value) as PcmSampleRate },
                  }))
                }
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
              >
                {PCM_SAMPLE_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate.toLocaleString()} Hz
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Code Viewer Card */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 text-zinc-100 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/90 px-4 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-cyan-400" />
              <span className="font-mono text-xs font-semibold text-zinc-100">{activeArtifact.filename}</span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400">
                {activeArtifact.language}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400">{activeArtifact.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-cyan-400 hover:text-cyan-300 transition"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 transition"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          </div>
        </div>

        <div className="max-h-[600px] overflow-auto p-4">
          <pre className="font-mono text-xs leading-relaxed">
            <code>
              {activeArtifact.code.split('\n').map((line, i) => {
                let lineClass = 'text-zinc-200';
                if (activeArtifact.id === 'openai-migration') {
                  if (line.startsWith('+') && !line.startsWith('+++')) {
                    lineClass = 'bg-emerald-500/10 text-emerald-300';
                  } else if (line.startsWith('-') && !line.startsWith('---')) {
                    lineClass = 'bg-rose-500/10 text-rose-300';
                  } else if (line.startsWith('@@')) {
                    lineClass = 'text-cyan-400 font-semibold';
                  }
                } else if (line.trimStart().startsWith('//') || line.trimStart().startsWith('#')) {
                  lineClass = 'text-zinc-500';
                }
                return (
                  <div key={i} className={`flex ${lineClass}`}>
                    <span className="mr-4 inline-block w-8 shrink-0 select-none text-right text-zinc-600">
                      {i + 1}
                    </span>
                    <span className="whitespace-pre">{line || ' '}</span>
                  </div>
                );
              })}
            </code>
          </pre>
        </div>
      </div>
      </div>
    </div>
  );
}
