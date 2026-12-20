import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Activity,
  Code2,
  Radio,
  Server,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { STUDIO_PRESETS, cloneConfig, getDefaultConfig } from './data/presets';
import { defaultCostInputsFromConfig } from './lib/cost';
import { parseImportedConfig } from './lib/importConfig';
import { sanitizeConfigForExport } from './lib/sanitize';
import { appendSimulatorAction, generateInitialTrace, type SimulatorAction } from './lib/simulator';
import { getNextTabId } from './lib/tabNavigation';
import { decodeConfigFromHash, encodeConfigToHash } from './lib/urlState';
import { validateConfig } from './lib/validator';
import type { CostInputs, SimulatedEvent, StudioConfig } from './types/grok';
import { HeaderBar } from './components/HeaderBar';
import { SessionAudioPanel } from './components/SessionAudioPanel';
import { ToolsPanel } from './components/ToolsPanel';
import { ProtocolSimulatorPanel } from './components/ProtocolSimulatorPanel';
import { CodeExporterPanel } from './components/CodeExporterPanel';
import { ValidatorCostPanel } from './components/ValidatorCostPanel';
import { ByokLiveConsolePanel } from './components/ByokLiveConsolePanel';

type LeftTab = 'session' | 'tools';
type RightTab = 'simulator' | 'exporter' | 'validator' | 'live';

const LEFT_TAB_IDS: ReadonlyArray<LeftTab> = ['session', 'tools'];
const RIGHT_TAB_IDS: ReadonlyArray<RightTab> = ['simulator', 'exporter', 'validator', 'live'];
const TAB_FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-cyan-400 dark:focus-visible:ring-offset-zinc-900';

function loadInitialState(): { config: StudioConfig; presetId: string | null } {
  if (typeof window !== 'undefined' && window.location.hash) {
    const decoded = decodeConfigFromHash(window.location.hash);
    if (decoded) {
      return { config: decoded, presetId: null };
    }
  }
  return { config: getDefaultConfig(), presetId: STUDIO_PRESETS[0].id };
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const [config, setConfig] = useState<StudioConfig>(initial.config);
  const [activePresetId, setActivePresetId] = useState<string | null>(initial.presetId);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem('gvms-theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [leftTab, setLeftTab] = useState<LeftTab>('session');
  const [rightTab, setRightTab] = useState<RightTab>('simulator');
  const leftTabRefs = useRef<Partial<Record<LeftTab, HTMLButtonElement | null>>>({});
  const rightTabRefs = useRef<Partial<Record<RightTab, HTMLButtonElement | null>>>({});

  const handleLeftTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentId: LeftTab) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const nextId = getNextTabId(LEFT_TAB_IDS, currentId, e.key);
    if (!nextId) return;
    e.preventDefault();
    setLeftTab(nextId);
    leftTabRefs.current[nextId]?.focus();
  };

  const handleRightTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentId: RightTab) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const nextId = getNextTabId(RIGHT_TAB_IDS, currentId, e.key);
    if (!nextId) return;
    e.preventDefault();
    handleSelectRightTab(nextId);
    rightTabRefs.current[nextId]?.focus();
  };
  const [mobilePane, setMobilePane] = useState<'builder' | 'workspace'>('workspace');

  const [costInputs, setCostInputs] = useState<CostInputs>(() => defaultCostInputsFromConfig(initial.config));
  const [toast, setToast] = useState<string | null>(null);

  // Protocol Simulator state
  const initialTrace = useMemo(() => generateInitialTrace(initial.config), [initial.config]);
  const [simEvents, setSimEvents] = useState<SimulatedEvent[]>(initialTrace.events);
  const [simConversationId, setSimConversationId] = useState<string>(initialTrace.conversationId);
  const [visibleCount, setVisibleCount] = useState<number>(initialTrace.events.length);
  const [isPlaying, setIsPlaying] = useState(false);
  const [simSpeed, setSimSpeed] = useState<0.5 | 1 | 2>(1);

  // Sync theme class on document root
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('gvms-theme', theme);
  }, [theme]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Regenerate dynamic protocol trace whenever config changes
  useEffect(() => {
    const trace = generateInitialTrace(config);
    setSimEvents(trace.events);
    setSimConversationId(trace.conversationId);
    setVisibleCount(trace.events.length);
    setIsPlaying(false);
  }, [config]);

  // Playback interval
  useEffect(() => {
    if (!isPlaying) return;
    if (visibleCount >= simEvents.length) {
      setIsPlaying(false);
      return;
    }
    const intervalMs = Math.round(620 / simSpeed);
    const timer = window.setInterval(() => {
      setVisibleCount((prev) => {
        if (prev + 1 >= simEvents.length) {
          setIsPlaying(false);
          return simEvents.length;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, simSpeed, simEvents.length, visibleCount]);

  const validationIssues = useMemo(() => validateConfig(config), [config]);
  const errorCount = useMemo(
    () => validationIssues.filter((i) => i.severity === 'error').length,
    [validationIssues]
  );
  const warningCount = useMemo(
    () => validationIssues.filter((i) => i.severity === 'warning').length,
    [validationIssues]
  );

  const enabledToolCount = useMemo(() => config.tools.filter((t) => t.enabled).length, [config.tools]);

  const notify = (message: string) => setToast(message);

  const handleSelectRightTab = (nextTab: RightTab) => {
    if (nextTab !== rightTab) {
      if (nextTab !== 'simulator') {
        setIsPlaying(false);
      }
      if (rightTab === 'live' || nextTab === 'live') {
        setToast(null);
      }
      setRightTab(nextTab);
    }
  };

  const updateConfig = (updater: (prev: StudioConfig) => StudioConfig) => {
    setConfig((prev) => updater(prev));
    setActivePresetId(null);
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = STUDIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const cloned = cloneConfig(preset.config);
    setConfig(cloned);
    setActivePresetId(preset.id);
    setCostInputs(defaultCostInputsFromConfig(cloned));
    notify(`Loaded preset: ${preset.name}`);
  };

  const handleShareLink = async () => {
    const { hash, strippedCount } = encodeConfigToHash(config);
    window.history.replaceState(null, '', hash);
    const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify(
        strippedCount > 0
          ? `Share URL copied (${strippedCount} secret field${strippedCount === 1 ? '' : 's'} auto-stripped)`
          : 'Shareable Studio URL copied to clipboard'
      );
    } catch {
      notify('Share hash updated in address bar (copy URL to share).');
    }
  };

  const handleExportJson = () => {
    const sanitized = sanitizeConfigForExport(config);
    const blob = new Blob([JSON.stringify(sanitized, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'grok-voice-mcp-studio-config.json';
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported sanitized Studio JSON config');
  };

  const handleImportJson = async (file: File) => {
    try {
      const raw = await file.text();
      const result = parseImportedConfig(raw);
      if (!result.ok) {
        notify(result.error);
        return;
      }
      setConfig(result.config);
      setActivePresetId(null);
      setCostInputs(defaultCostInputsFromConfig(result.config));
      notify(
        result.warnings.length > 0
          ? `Imported ${file.name} (${result.warnings.length} missing field${result.warnings.length === 1 ? '' : 's'} defaulted)`
          : `Imported configuration from ${file.name}`
      );
    } catch {
      notify('Failed to read JSON file.');
    }
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (visibleCount >= simEvents.length) {
      setVisibleCount(1);
    }
    setIsPlaying(true);
  };

  const handleStep = () => {
    setIsPlaying(false);
    setVisibleCount((prev) => Math.min(simEvents.length, prev + 1));
  };

  const handleReset = () => {
    setIsPlaying(false);
    setVisibleCount(Math.min(4, simEvents.length));
  };

  const handleTriggerAction = (action: SimulatorAction) => {
    const appended = appendSimulatorAction(config, simEvents, simConversationId, action);
    const startAt = simEvents.length;
    const nextEvents = [...simEvents, ...appended];
    setSimEvents(nextEvents);
    setVisibleCount(Math.min(nextEvents.length, startAt + 1));
    setIsPlaying(true);
    handleSelectRightTab('simulator');
    setMobilePane('workspace');
  };

  const handleTestForceMessage = () => {
    handleTriggerAction('force_message');
    notify('Injected SpaceXSI force_message turn into Protocol Simulator');
  };

  const rightTabs: Array<{ id: RightTab; label: string; icon: typeof Activity; badge?: string }> = [
    { id: 'simulator', label: 'Protocol Simulator', icon: Activity },
    { id: 'exporter', label: 'Code Exporter', icon: Code2, badge: '6' },
    {
      id: 'validator',
      label: 'Validator & Cost',
      icon: ShieldCheck,
      badge: errorCount > 0 ? `${errorCount}!` : warningCount > 0 ? `${warningCount}` : undefined,
    },
    { id: 'live', label: 'BYOK Live Console', icon: Radio },
  ];

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 flex flex-col">
      <HeaderBar
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        onShareLink={handleShareLink}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        errorCount={errorCount}
        warningCount={warningCount}
        onOpenValidator={() => {
          handleSelectRightTab('validator');
          setMobilePane('workspace');
        }}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      {/* Mobile Pane Switcher */}
      <div className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-2 lg:hidden">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMobilePane('builder')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              mobilePane === 'builder'
                ? 'bg-cyan-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            1. Builder (Session &amp; MCP)
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('workspace')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              mobilePane === 'workspace'
                ? 'bg-cyan-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            2. Simulator, Code &amp; Live
          </button>
        </div>
      </div>

      {/* Main 2-Pane Responsive Studio */}
      <main className="mx-auto grid w-full max-w-[1640px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* Left Pane: Configuration Composer */}
        <section
          className={`lg:col-span-5 flex flex-col space-y-3 ${mobilePane === 'builder' ? 'block' : 'hidden lg:flex'}`}
        >
          <div
            role="tablist"
            aria-label="Builder configuration sections"
            aria-orientation="horizontal"
            className="flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-1"
          >
            <button
              ref={(el) => {
                leftTabRefs.current.session = el;
              }}
              id="left-tab-session"
              type="button"
              role="tab"
              aria-selected={leftTab === 'session'}
              aria-controls="left-tabpanel-session"
              tabIndex={leftTab === 'session' ? 0 : -1}
              onClick={() => setLeftTab('session')}
              onKeyDown={(e) => handleLeftTabKeyDown(e, 'session')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${TAB_FOCUS_RING} ${
                leftTab === 'session'
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              Session &amp; Audio
            </button>
            <button
              ref={(el) => {
                leftTabRefs.current.tools = el;
              }}
              id="left-tab-tools"
              type="button"
              role="tab"
              aria-selected={leftTab === 'tools'}
              aria-controls="left-tabpanel-tools"
              tabIndex={leftTab === 'tools' ? 0 : -1}
              onClick={() => setLeftTab('tools')}
              onKeyDown={(e) => handleLeftTabKeyDown(e, 'tools')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${TAB_FOCUS_RING} ${
                leftTab === 'tools'
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Server className="h-3.5 w-3.5" />
              Tools &amp; Remote MCP
              <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-600 dark:text-cyan-300">
                {enabledToolCount}
              </span>
            </button>
          </div>

          <div
            role="tabpanel"
            id={`left-tabpanel-${leftTab}`}
            aria-labelledby={`left-tab-${leftTab}`}
            className="lg:max-h-[calc(100vh-195px)] lg:overflow-y-auto lg:pr-1"
          >
            {leftTab === 'session' ? (
              <SessionAudioPanel
                config={config}
                onChange={updateConfig}
                onTestForceMessage={handleTestForceMessage}
              />
            ) : (
              <ToolsPanel config={config} onChange={updateConfig} />
            )}
          </div>
        </section>

        {/* Right Pane: Hero Workspace (Simulator / Exporter / Validator / BYOK Live) */}
        <section
          className={`lg:col-span-7 flex flex-col space-y-3 ${mobilePane === 'workspace' ? 'block' : 'hidden lg:flex'}`}
        >
          <div
            role="tablist"
            aria-label="Workspace views"
            aria-orientation="horizontal"
            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-1"
          >
            {rightTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = rightTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    rightTabRefs.current[tab.id] = el;
                  }}
                  id={`right-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`right-tabpanel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => handleSelectRightTab(tab.id)}
                  onKeyDown={(e) => handleRightTabKeyDown(e, tab.id)}
                  className={`flex flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${TAB_FOCUS_RING} ${
                    isActive
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`right-tabpanel-${rightTab}`}
            aria-labelledby={`right-tab-${rightTab}`}
            className="lg:max-h-[calc(100vh-195px)] lg:overflow-y-auto lg:pr-1"
          >
            {rightTab === 'simulator' && (
              <ProtocolSimulatorPanel
                config={config}
                events={simEvents}
                visibleCount={visibleCount}
                isPlaying={isPlaying}
                speed={simSpeed}
                conversationId={simConversationId}
                onTogglePlay={handleTogglePlay}
                onStep={handleStep}
                onReset={handleReset}
                onChangeSpeed={setSimSpeed}
                onTriggerAction={handleTriggerAction}
              />
            )}
            {rightTab === 'exporter' && (
              <CodeExporterPanel config={config} onChange={updateConfig} onNotify={notify} />
            )}
            {rightTab === 'validator' && (
              <ValidatorCostPanel
                config={config}
                issues={validationIssues}
                costInputs={costInputs}
                onChangeCostInputs={setCostInputs}
                onResetCostInputs={() => {
                  setCostInputs(defaultCostInputsFromConfig(config));
                  notify('Synced cost sliders with active tools');
                }}
              />
            )}
            {rightTab === 'live' && <ByokLiveConsolePanel config={config} onNotify={notify} />}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800/80 bg-white/70 dark:bg-zinc-950/70 px-4 py-2.5 text-[11px] text-zinc-500 dark:text-zinc-400">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2">
          <span>
            Grok Voice MCP Studio — Open-source Workbench for Grok Voice 3.0 Realtime API (<code className="font-mono">grok-voice-latest</code>) &amp; Remote MCP
          </span>
          <span>100% client-side • Zero login • Secrets auto-redacted in shares &amp; exports • MIT License</span>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-xl border border-cyan-500/40 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-100 shadow-lg shadow-cyan-950/30"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
