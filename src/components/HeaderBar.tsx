import { useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Github,
  Moon,
  Share2,
  Sparkles,
  Sun,
  Upload,
  XCircle,
} from 'lucide-react';
import { STUDIO_PRESETS } from '../data/presets';

interface HeaderBarProps {
  activePresetId: string | null;
  onSelectPreset: (presetId: string) => void;
  onShareLink: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  errorCount: number;
  warningCount: number;
  onOpenValidator: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export function HeaderBar({
  activePresetId,
  onSelectPreset,
  onShareLink,
  onExportJson,
  onImportJson,
  errorCount,
  warningCount,
  onOpenValidator,
  theme,
  onToggleTheme,
}: HeaderBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800/90 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/30 bg-zinc-950 shadow-sm shadow-cyan-500/10">
            <svg viewBox="0 0 64 64" className="h-7 w-7" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="brand-g" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="55%" stopColor="#3b82f6" />
                  <stop offset="100%" stopColor="#a855f7" />
                </linearGradient>
              </defs>
              <path
                d="M14 35V29M22 44V20M30 50V14M38 42V22M46 46V18M54 36V28"
                stroke="url(#brand-g)"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <circle cx="49" cy="15" r="4" fill="#22d3ee" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-base">
                Grok Voice MCP Studio
              </h1>
              <span className="hidden rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-300 sm:inline-flex">
                Voice 3.0 + MCP
              </span>
            </div>
            <p className="hidden text-[11px] text-zinc-500 dark:text-zinc-400 md:block">
              Zero-login Realtime Speech-to-Speech Protocol Simulator, Remote MCP Composer & Code Exporter
            </p>
          </div>
        </div>

        {/* Utility Actions */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenValidator}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              errorCount > 0
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                : warningCount > 0
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
            }`}
            title="Open Validator & Cost Estimator"
          >
            {errorCount > 0 ? (
              <XCircle className="h-3.5 w-3.5" />
            ) : warningCount > 0 ? (
              <AlertTriangle className="h-3.5 w-3.5" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>
              {errorCount > 0
                ? `${errorCount} error${errorCount > 1 ? 's' : ''}`
                : warningCount > 0
                  ? `${warningCount} warning${warningCount > 1 ? 's' : ''}`
                  : 'Valid Spec'}
            </span>
          </button>

          <button
            type="button"
            onClick={onShareLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50 hover:text-cyan-700 dark:hover:text-cyan-300 transition"
            title="Copy shareable URL hash (secrets stripped automatically)"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50 hover:text-cyan-700 dark:hover:text-cyan-300 transition"
            title="Import Studio JSON config"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Import</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJson(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50 hover:text-cyan-700 dark:hover:text-cyan-300 transition"
            title="Download sanitized Studio JSON config"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Export</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-cyan-500/50 transition"
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <a
            href="https://github.com/aktastarik/grok-voice-mcp-studio"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-900 dark:bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-white dark:text-zinc-950 hover:opacity-90 transition"
          >
            <Github className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">GitHub</span>
          </a>
        </div>
      </div>

      {/* Starter Presets Strip */}
      <div className="border-t border-zinc-200/80 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-zinc-900/40">
        <div className="mx-auto flex max-w-[1640px] items-center gap-2 overflow-x-auto px-4 py-2">
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <Sparkles className="h-3 w-3 text-cyan-500" />
            Presets
          </span>
          <div className="flex items-center gap-1.5">
            {STUDIO_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  title={preset.tagline}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    isActive
                      ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 shadow-xs'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <span>{preset.shortName}</span>
                  <span
                    className={`rounded px-1.5 py-0.2 text-[10px] ${
                      isActive
                        ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-200'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {preset.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
}
