import { useState } from 'react';
import {
  AlertCircle,
  Code2,
  Database,
  Globe,
  Info,
  Plus,
  Server,
  Trash2,
  Twitter,
} from 'lucide-react';
import { MCP_TEMPLATES } from '../data/catalog';
import type {
  FileSearchToolConfig,
  FunctionToolConfig,
  McpToolConfig,
  StudioConfig,
  StudioToolConfig,
  WebSearchToolConfig,
  XSearchToolConfig,
} from '../types/grok';

interface ToolsPanelProps {
  config: StudioConfig;
  onChange: (updater: (prev: StudioConfig) => StudioConfig) => void;
}

function parseCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ToolsPanel({ config, onChange }: ToolsPanelProps) {
  const [showTemplates, setShowTemplates] = useState(true);

  const updateTool = <T extends StudioToolConfig>(id: string, patch: Partial<T>) => {
    onChange((prev) => ({
      ...prev,
      tools: prev.tools.map((t) => (t.id === id ? ({ ...t, ...patch } as StudioToolConfig) : t)),
    }));
  };

  const removeTool = (id: string) => {
    onChange((prev) => ({ ...prev, tools: prev.tools.filter((t) => t.id !== id) }));
  };

  const addMcpFromTemplate = (tplIndex?: number) => {
    const tpl = tplIndex !== undefined ? MCP_TEMPLATES[tplIndex] : null;
    const suffix = config.tools.filter((t) => t.type === 'mcp').length + 1;
    const next: McpToolConfig = {
      id: `tool-mcp-${Date.now()}`,
      enabled: true,
      type: 'mcp',
      server_url: tpl ? tpl.server_url : 'https://mcp.example.dev/mcp',
      server_label: tpl ? tpl.server_label : `mcp_server_${suffix}`,
      server_description: tpl ? tpl.server_description : 'Remote MCP tool server over Streaming HTTP/SSE.',
      allowed_tools: tpl ? [...tpl.allowed_tools] : [],
      authorization: tpl?.requiresAuth ? 'replace_with_bearer_token' : '',
      headers: [],
    };
    onChange((prev) => ({ ...prev, tools: [next, ...prev.tools] }));
  };

  const addBuiltInTool = (type: 'web_search' | 'x_search' | 'file_search' | 'function') => {
    let tool: StudioToolConfig;
    if (type === 'web_search') {
      tool = {
        id: `tool-web-${Date.now()}`,
        enabled: true,
        type: 'web_search',
        domain_mode: 'allowed',
        domains: ['docs.x.ai'],
        enable_image_understanding: false,
        location: { country: 'US', city: '', region: '', timezone: '' },
      } satisfies WebSearchToolConfig;
    } else if (type === 'x_search') {
      tool = {
        id: `tool-x-${Date.now()}`,
        enabled: true,
        type: 'x_search',
        handle_mode: 'allowed',
        handles: ['xai', 'grok'],
        from_date: '',
        to_date: '',
      } satisfies XSearchToolConfig;
    } else if (type === 'file_search') {
      tool = {
        id: `tool-file-${Date.now()}`,
        enabled: true,
        type: 'file_search',
        vector_store_ids: ['vs_knowledge_base_01'],
        max_num_results: 5,
      } satisfies FileSearchToolConfig;
    } else {
      tool = {
        id: `tool-fn-${Date.now()}`,
        enabled: true,
        type: 'function',
        name: `custom_action_${config.tools.length + 1}`,
        description: 'Execute a client-side application action and return JSON.',
        parametersJson: JSON.stringify(
          {
            type: 'object',
            properties: {
              query: { type: 'string', description: 'Search or action input' },
            },
            required: ['query'],
          },
          null,
          2
        ),
      } satisfies FunctionToolConfig;
    }
    onChange((prev) => ({ ...prev, tools: [...prev.tools, tool] }));
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Add Tool Toolbar */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Tools & Remote MCP Composer (<code className="font-mono text-cyan-600 dark:text-cyan-400">session.tools</code>)
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Combine multiple Remote MCP servers with Web Search, X Search, Collections, and client Functions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTemplates((s) => !s)}
            className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
          >
            {showTemplates ? 'Hide MCP Templates' : 'Show MCP Templates'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => addMcpFromTemplate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20"
          >
            <Server className="h-3.5 w-3.5" />
            + Remote MCP
          </button>
          <button
            type="button"
            onClick={() => addBuiltInTool('web_search')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50"
          >
            <Globe className="h-3.5 w-3.5 text-emerald-500" />
            + Web Search
          </button>
          <button
            type="button"
            onClick={() => addBuiltInTool('x_search')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50"
          >
            <Twitter className="h-3.5 w-3.5 text-sky-500" />
            + X Search
          </button>
          <button
            type="button"
            onClick={() => addBuiltInTool('file_search')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50"
          >
            <Database className="h-3.5 w-3.5 text-amber-500" />
            + File Search
          </button>
          <button
            type="button"
            onClick={() => addBuiltInTool('function')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50"
          >
            <Code2 className="h-3.5 w-3.5 text-violet-500" />
            + Custom Function
          </button>
        </div>

        {showTemplates && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {MCP_TEMPLATES.map((tpl, idx) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => addMcpFromTemplate(idx)}
                className="flex items-start justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-950/60 p-2.5 text-left hover:border-cyan-500/50 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <Plus className="h-3 w-3 text-cyan-500" />
                    {tpl.name}
                  </div>
                  <div className="truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">{tpl.server_url}</div>
                </div>
                <span className="shrink-0 rounded bg-zinc-200/70 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:text-zinc-300">
                  {tpl.requiresAuth ? 'Bearer' : 'Public'}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-cyan-500/25 bg-cyan-500/5 p-2.5 text-[11px] text-zinc-600 dark:text-zinc-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-500" />
          <span>
            <strong>Remote MCP execution is server-side</strong> on Grok Voice 3.0 (Streaming HTTP / SSE). OpenAI Responses API fields{' '}
            <code className="font-mono">require_approval</code> and <code className="font-mono">connector_id</code> are unsupported and omitted.
          </span>
        </div>
      </section>

      {/* Tool Cards */}
      {config.tools.length === 0 && (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
          No tools added yet. Add a Remote MCP server or built-in Grok search tool above.
        </div>
      )}

      {config.tools.map((tool) => {
        if (tool.type === 'mcp') {
          return (
            <div
              key={tool.id}
              className={`rounded-xl border p-4 transition ${
                tool.enabled
                  ? 'border-cyan-500/35 bg-white dark:bg-zinc-900/70'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 opacity-65'
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tool.enabled}
                    onChange={(e) => updateTool<McpToolConfig>(tool.id, { enabled: e.target.checked })}
                    className="rounded accent-cyan-500"
                  />
                  <Server className="h-4 w-4 text-cyan-500" />
                  <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    mcp:{tool.server_label || 'unnamed'}
                  </span>
                  <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-700 dark:text-cyan-300">
                    Server-Side MCP
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeTool(tool.id)}
                  className="rounded p-1 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500"
                  aria-label="Remove MCP server"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">server_label *</label>
                  <input
                    type="text"
                    value={tool.server_label}
                    onChange={(e) => updateTool<McpToolConfig>(tool.id, { server_label: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">server_url * (Streaming HTTP / SSE)</label>
                  <input
                    type="url"
                    value={tool.server_url}
                    onChange={(e) => updateTool<McpToolConfig>(tool.id, { server_url: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">server_description (optional)</label>
                  <input
                    type="text"
                    value={tool.server_description}
                    onChange={(e) => updateTool<McpToolConfig>(tool.id, { server_description: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">allowed_tools (comma-separated, optional)</label>
                  <input
                    type="text"
                    value={tool.allowed_tools.join(', ')}
                    onChange={(e) => updateTool<McpToolConfig>(tool.id, { allowed_tools: parseCsv(e.target.value) })}
                    placeholder="read_wiki_structure, ask_question"
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">authorization (optional Bearer token)</label>
                  <input
                    type="password"
                    value={tool.authorization}
                    onChange={(e) => updateTool<McpToolConfig>(tool.id, { authorization: e.target.value })}
                    placeholder="Stripped automatically on Share"
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              {/* Custom MCP Headers */}
              <div className="mt-3 border-t border-zinc-200/70 dark:border-zinc-800/70 pt-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">headers (optional)</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateTool<McpToolConfig>(tool.id, {
                        headers: [...tool.headers, { id: `h-${Date.now()}`, key: '', value: '' }],
                      })
                    }
                    className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                  >
                    + Add Header
                  </button>
                </div>
                <div className="space-y-1.5">
                  {tool.headers.map((hdr) => (
                    <div key={hdr.id} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={hdr.key}
                        placeholder="Header-Name"
                        onChange={(e) =>
                          updateTool<McpToolConfig>(tool.id, {
                            headers: tool.headers.map((h) => (h.id === hdr.id ? { ...h, key: e.target.value } : h)),
                          })
                        }
                        className="w-2/5 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 font-mono text-[11px]"
                      />
                      <input
                        type="text"
                        value={hdr.value}
                        placeholder="Value"
                        onChange={(e) =>
                          updateTool<McpToolConfig>(tool.id, {
                            headers: tool.headers.map((h) => (h.id === hdr.id ? { ...h, value: e.target.value } : h)),
                          })
                        }
                        className="flex-1 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateTool<McpToolConfig>(tool.id, {
                            headers: tool.headers.filter((h) => h.id !== hdr.id),
                          })
                        }
                        className="text-zinc-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        }

        if (tool.type === 'web_search') {
          return (
            <div
              key={tool.id}
              className={`rounded-xl border p-4 ${
                tool.enabled
                  ? 'border-emerald-500/35 bg-white dark:bg-zinc-900/70'
                  : 'border-zinc-200 dark:border-zinc-800 opacity-65'
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tool.enabled}
                    onChange={(e) => updateTool<WebSearchToolConfig>(tool.id, { enabled: e.target.checked })}
                    className="rounded accent-emerald-500"
                  />
                  <Globe className="h-4 w-4 text-emerald-500" />
                  <span className="font-mono text-xs font-semibold">web_search</span>
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                    $5 / 1k calls
                  </span>
                </div>
                <button type="button" onClick={() => removeTool(tool.id)} className="text-zinc-400 hover:text-rose-500">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Domain Filter Mode (mutually exclusive)</label>
                  <select
                    value={tool.domain_mode}
                    onChange={(e) =>
                      updateTool<WebSearchToolConfig>(tool.id, {
                        domain_mode: e.target.value as WebSearchToolConfig['domain_mode'],
                      })
                    }
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="none">No domain filter</option>
                    <option value="allowed">allowed_domains (max 5)</option>
                    <option value="excluded">excluded_domains (max 5)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Bare domains (no https:// or paths)</label>
                  <input
                    type="text"
                    disabled={tool.domain_mode === 'none'}
                    value={tool.domains.join(', ')}
                    onChange={(e) => updateTool<WebSearchToolConfig>(tool.id, { domains: parseCsv(e.target.value) })}
                    placeholder="docs.x.ai, github.com"
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs disabled:opacity-50"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tool.enable_image_understanding}
                    onChange={(e) =>
                      updateTool<WebSearchToolConfig>(tool.id, { enable_image_understanding: e.target.checked })
                    }
                    className="rounded accent-emerald-500"
                  />
                  <span className="text-xs text-zinc-700 dark:text-zinc-300">enable_image_understanding</span>
                </div>
                <div className="sm:col-span-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(['country', 'city', 'region', 'timezone'] as const).map((field) => (
                    <input
                      key={field}
                      type="text"
                      value={tool.location[field]}
                      placeholder={field}
                      onChange={(e) =>
                        updateTool<WebSearchToolConfig>(tool.id, {
                          location: { ...tool.location, [field]: e.target.value },
                        })
                      }
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 text-xs"
                    />
                  ))}
                </div>
              </div>
            </div>
          );
        }

        if (tool.type === 'x_search') {
          return (
            <div
              key={tool.id}
              className={`rounded-xl border p-4 ${
                tool.enabled
                  ? 'border-sky-500/35 bg-white dark:bg-zinc-900/70'
                  : 'border-zinc-200 dark:border-zinc-800 opacity-65'
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tool.enabled}
                    onChange={(e) => updateTool<XSearchToolConfig>(tool.id, { enabled: e.target.checked })}
                    className="rounded accent-sky-500"
                  />
                  <Twitter className="h-4 w-4 text-sky-500" />
                  <span className="font-mono text-xs font-semibold">x_search</span>
                  <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-700 dark:text-sky-300">
                    $5/1k posts + $10/1k profiles
                  </span>
                </div>
                <button type="button" onClick={() => removeTool(tool.id)} className="text-zinc-400 hover:text-rose-500">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Handle Filter Mode (mutually exclusive)</label>
                  <select
                    value={tool.handle_mode}
                    onChange={(e) =>
                      updateTool<XSearchToolConfig>(tool.id, {
                        handle_mode: e.target.value as XSearchToolConfig['handle_mode'],
                      })
                    }
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="none">All X handles</option>
                    <option value="allowed">allowed_x_handles (max 20)</option>
                    <option value="excluded">excluded_x_handles (max 20)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Handles (no @, comma-separated)</label>
                  <input
                    type="text"
                    disabled={tool.handle_mode === 'none'}
                    value={tool.handles.join(', ')}
                    onChange={(e) => updateTool<XSearchToolConfig>(tool.id, { handles: parseCsv(e.target.value) })}
                    placeholder="xai, grok, SpaceX"
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">from_date (YYYY-MM-DD)</label>
                  <input
                    type="text"
                    value={tool.from_date}
                    onChange={(e) => updateTool<XSearchToolConfig>(tool.id, { from_date: e.target.value })}
                    placeholder="2026-01-01"
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">to_date (YYYY-MM-DD)</label>
                  <input
                    type="text"
                    value={tool.to_date}
                    onChange={(e) => updateTool<XSearchToolConfig>(tool.id, { to_date: e.target.value })}
                    placeholder="2026-12-31"
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          );
        }

        if (tool.type === 'file_search') {
          return (
            <div
              key={tool.id}
              className={`rounded-xl border p-4 ${
                tool.enabled
                  ? 'border-amber-500/35 bg-white dark:bg-zinc-900/70'
                  : 'border-zinc-200 dark:border-zinc-800 opacity-65'
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tool.enabled}
                    onChange={(e) => updateTool<FileSearchToolConfig>(tool.id, { enabled: e.target.checked })}
                    className="rounded accent-amber-500"
                  />
                  <Database className="h-4 w-4 text-amber-500" />
                  <span className="font-mono text-xs font-semibold">file_search (Collections)</span>
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                    $2.50 / 1k calls
                  </span>
                </div>
                <button type="button" onClick={() => removeTool(tool.id)} className="text-zinc-400 hover:text-rose-500">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">vector_store_ids (comma-separated)</label>
                  <input
                    type="text"
                    value={tool.vector_store_ids.join(', ')}
                    onChange={(e) =>
                      updateTool<FileSearchToolConfig>(tool.id, { vector_store_ids: parseCsv(e.target.value) })
                    }
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">max_num_results</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={tool.max_num_results}
                    onChange={(e) =>
                      updateTool<FileSearchToolConfig>(tool.id, { max_num_results: Number(e.target.value) || 5 })
                    }
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          );
        }

        // Custom Function Tool
        let jsonError: string | null = null;
        try {
          const parsed = JSON.parse(tool.parametersJson);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            jsonError = 'Root JSON Schema must be an object.';
          }
        } catch (err) {
          jsonError = (err as Error).message;
        }

        return (
          <div
            key={tool.id}
            className={`rounded-xl border p-4 ${
              tool.enabled
                ? 'border-violet-500/35 bg-white dark:bg-zinc-900/70'
                : 'border-zinc-200 dark:border-zinc-800 opacity-65'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={tool.enabled}
                  onChange={(e) => updateTool<FunctionToolConfig>(tool.id, { enabled: e.target.checked })}
                  className="rounded accent-violet-500"
                />
                <Code2 className="h-4 w-4 text-violet-500" />
                <span className="font-mono text-xs font-semibold">function:{tool.name || 'unnamed'}</span>
              </div>
              <button type="button" onClick={() => removeTool(tool.id)} className="text-zinc-400 hover:text-rose-500">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">name</label>
                <input
                  type="text"
                  value={tool.name}
                  onChange={(e) => updateTool<FunctionToolConfig>(tool.id, { name: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">description</label>
                <input
                  type="text"
                  value={tool.description}
                  onChange={(e) => updateTool<FunctionToolConfig>(tool.id, { description: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>parameters (JSON Schema)</span>
                  {jsonError ? (
                    <span className="inline-flex items-center gap-1 text-rose-500">
                      <AlertCircle className="h-3 w-3" />
                      {jsonError}
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400">Valid JSON Schema</span>
                  )}
                </label>
                <textarea
                  rows={6}
                  value={tool.parametersJson}
                  onChange={(e) => updateTool<FunctionToolConfig>(tool.id, { parametersJson: e.target.value })}
                  className={`w-full rounded-lg border bg-zinc-50 dark:bg-zinc-950 p-2.5 font-mono text-xs ${
                    jsonError
                      ? 'border-rose-500/60'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                />
              </div>
            </div>

            <div className="mt-2.5 rounded-lg border border-violet-500/25 bg-violet-500/5 p-2 text-[11px] text-zinc-600 dark:text-zinc-300">
              <strong>Parallel Tool-Call & Audio-Overlap Prevention:</strong> When Grok emits multiple{' '}
              <code className="font-mono">response.function_call_arguments.done</code> events, send all{' '}
              <code className="font-mono">function_call_output</code> items first, wait for active audio playback to drain, then emit a{' '}
              <strong>single</strong> <code className="font-mono">response.create</code>.
            </div>
          </div>
        );
      })}
    </div>
  );
}
