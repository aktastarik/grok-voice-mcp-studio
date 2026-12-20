import { BUILTIN_VOICE_IDS, PCM_SAMPLE_RATES, SUPPORTED_LANGUAGE_HINT_CODES } from '../data/catalog';
import type { StudioConfig, ValidationIssue } from '../types/grok';
import { getActiveVoice } from './schema';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FN_NAME_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const BARE_DOMAIN_RE = /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export function validateConfig(config: StudioConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  let seq = 0;
  const push = (
    severity: ValidationIssue['severity'],
    section: ValidationIssue['section'],
    field: string,
    message: string,
    suggestion: string
  ) => {
    issues.push({ id: `val-${++seq}`, severity, section, field, message, suggestion });
  };

  // Model & Endpoint
  if (config.model === 'grok-voice-2.0') {
    push(
      'warning',
      'session',
      'model',
      'grok-voice-2.0 is deprecated and lacks newer Grok Voice 3.0 capabilities.',
      'Switch to grok-voice-latest (recommended) or grok-voice-3.0.'
    );
  }
  if (config.apiHost === 'api.x.ai') {
    push(
      'info',
      'session',
      'apiHost',
      'Using legacy fallback host api.x.ai instead of primary api.grok.com.',
      'Prefer api.grok.com for Grok Voice 3.0 unless pinned to legacy firewall rules.'
    );
  }

  // Voice
  const voice = getActiveVoice(config);
  if (config.useCustomVoice) {
    if (!config.customVoiceId.trim()) {
      push(
        'error',
        'session',
        'voice',
        'Custom Voice mode is enabled, but Custom Voice ID is empty.',
        'Enter a voice ID returned by GET /v1/custom-voices or switch back to a built-in voice.'
      );
    }
  } else if (!BUILTIN_VOICE_IDS.has(voice.toLowerCase())) {
    push(
      'error',
      'session',
      'voice',
      `Voice "${voice}" is not one of the 28 built-in Grok Voice 3.0 IDs.`,
      'Select a built-in voice (e.g., eve, ara, leo) or enable Custom Voice ID mode.'
    );
  }

  // Instructions
  if (!config.instructions.trim()) {
    push(
      'warning',
      'session',
      'instructions',
      'System instructions are empty.',
      'Provide a system prompt defining persona, spoken style, and tool rules.'
    );
  }

  // Turn detection
  if (config.turnDetection.mode === 'server_vad' && config.turnDetection.idle_timeout_ms !== null) {
    if (config.turnDetection.idle_timeout_ms < 1000) {
      push(
        'warning',
        'session',
        'turn_detection.idle_timeout_ms',
        `idle_timeout_ms (${config.turnDetection.idle_timeout_ms}ms) is very short and may interrupt pauses.`,
        'Use 5000–15000 ms for natural conversational silence handling.'
      );
    }
  }

  // Ephemeral TTL
  if (config.ephemeralTokenTtlSeconds < 10 || config.ephemeralTokenTtlSeconds > 3600) {
    push(
      'error',
      'session',
      'expires_after.seconds',
      `Ephemeral token TTL (${config.ephemeralTokenTtlSeconds}s) must be between 10 and 3600 seconds.`,
      'Set expires_after.seconds to 600 (default) or at most 3600.'
    );
  }

  // Audio Input
  if (config.audio.input.codec === 'audio/pcm' && !PCM_SAMPLE_RATES.includes(config.audio.input.rate)) {
    push(
      'error',
      'audio',
      'audio.input.format.rate',
      `Unsupported PCM input sample rate: ${config.audio.input.rate} Hz.`,
      `Use one of: ${PCM_SAMPLE_RATES.join(', ')} Hz.`
    );
  }

  // Audio Output
  if (config.audio.output.codec === 'audio/pcm' && !PCM_SAMPLE_RATES.includes(config.audio.output.rate)) {
    push(
      'error',
      'audio',
      'audio.output.format.rate',
      `Unsupported PCM output sample rate: ${config.audio.output.rate} Hz.`,
      `Use one of: ${PCM_SAMPLE_RATES.join(', ')} Hz.`
    );
  }
  if (config.audio.output.codec === 'audio/opus' && config.audio.output.ptime_ms !== 10 && config.audio.output.ptime_ms !== 20) {
    push(
      'error',
      'audio',
      'audio.output.format.ptime_ms',
      'Opus output ptime_ms must be 10 or 20 ms.',
      'Select 10 ms (default, lower latency) or 20 ms (lower packet overhead).'
    );
  }
  if (config.audio.output.speed < 0.7 || config.audio.output.speed > 1.5) {
    push(
      'error',
      'audio',
      'audio.output.speed',
      `Output speech speed (${config.audio.output.speed}x) is outside the valid range [0.7, 1.5].`,
      'Set audio.output.speed between 0.7 and 1.5 (default 1.0).'
    );
  }
  if (config.audio.output.transport === 'binary' && config.audio.output.codec !== 'audio/opus') {
    push(
      'info',
      'audio',
      'audio.output.transport',
      'Binary output transport sends raw audio WebSocket binary frames strictly matching the configured codec.',
      'Remember mid-session transport changes apply at the next response boundary.'
    );
  }

  // grok-transcribe
  if (config.audio.input.transcription.enabled) {
    const hint = config.audio.input.transcription.language_hint.trim();
    if (hint && !SUPPORTED_LANGUAGE_HINT_CODES.has(hint)) {
      const extraNote =
        hint === 'es'
          ? 'Bare "es" is not accepted — use "es-MX" or "es-ES".'
          : hint === 'pt'
            ? 'Bare "pt" is not accepted — use "pt-BR" or "pt-PT".'
            : `"${hint}" is not in the 20 supported grok-transcribe BCP-47 language_hint codes.`;
      push(
        'error',
        'audio',
        'audio.input.transcription.language_hint',
        extraNote,
        'Choose one of the 20 official BCP-47 codes (e.g., en, tr, es-MX, es-ES, pt-BR, pt-PT) or leave empty for auto-detect.'
      );
    }
    const keyterms = config.audio.input.transcription.keyterms.map((k) => k.trim()).filter(Boolean);
    if (keyterms.length > 100) {
      push(
        'error',
        'audio',
        'audio.input.transcription.keyterms',
        `Too many keyterms (${keyterms.length}). Maximum is 100.`,
        'Trim the keyterms list to 100 domain-critical phrases or fewer.'
      );
    }
    keyterms.forEach((term, idx) => {
      if (term.length > 50) {
        push(
          'error',
          'audio',
          `audio.input.transcription.keyterms[${idx}]`,
          `Keyterm "${term.slice(0, 24)}..." is ${term.length} chars (max 50).`,
          'Shorten each keyterm to 50 characters or fewer.'
        );
      }
    });
  }

  // Replace pronunciation map
  const activeReplace = config.replace.filter((r) => r.key.trim() || r.value.trim());
  if (activeReplace.length > 200) {
    push(
      'error',
      'audio',
      'replace',
      `Pronunciation replace map has ${activeReplace.length} entries (max 200).`,
      'Keep at most 200 substitution entries.'
    );
  }
  const seenReplaceKeys = new Set<string>();
  activeReplace.forEach((entry) => {
    const k = entry.key.trim();
    const v = entry.value.trim();
    if (!k || !v) {
      push(
        'warning',
        'audio',
        'replace',
        'Incomplete pronunciation replace entry (missing source term or spoken replacement).',
        'Fill both term and replacement (respelling or /IPA/), or remove the row.'
      );
      return;
    }
    if (k.length > 100) {
      push(
        'error',
        'audio',
        `replace["${k.slice(0, 20)}..."]`,
        `Replace key exceeds 100 characters (${k.length}).`,
        'Shorten the term key to <= 100 characters.'
      );
    }
    if (v.length > 128) {
      push(
        'error',
        'audio',
        `replace["${k}"]`,
        `Replace value for "${k}" exceeds 128 characters (${v.length}).`,
        'Shorten the respelling or /IPA/ value to <= 128 characters.'
      );
    }
    if (seenReplaceKeys.has(k)) {
      push(
        'warning',
        'audio',
        `replace["${k}"]`,
        `Duplicate pronunciation replace key "${k}".`,
        'Remove duplicate keys; only the final entry is serialized in JSON.'
      );
    }
    seenReplaceKeys.add(k);
  });

  // Tools validation
  const enabledTools = config.tools.filter((t) => t.enabled);
  const mcpLabels = new Set<string>();
  const fnNames = new Set<string>();

  enabledTools.forEach((tool) => {
    if (tool.type === 'mcp') {
      const url = tool.server_url.trim();
      const label = tool.server_label.trim();
      if (!url) {
        push('error', 'tools', `mcp(${label || 'unnamed'}).server_url`, 'Remote MCP server_url is required.', 'Provide an HTTPS Streaming HTTP or SSE MCP endpoint URL.');
      } else if (!/^https?:\/\//i.test(url)) {
        push('error', 'tools', `mcp(${label || 'unnamed'}).server_url`, `Invalid MCP server_url "${url}".`, 'Use a full https:// URL (e.g., https://mcp.deepwiki.com/mcp).');
      } else if (url.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(url)) {
        push('warning', 'tools', `mcp(${label || 'unnamed'}).server_url`, 'MCP server_url uses plain HTTP on a non-localhost host.', 'Use HTTPS in production because Grok executes Remote MCP calls server-side.');
      }

      if (!label) {
        push('error', 'tools', 'mcp.server_label', 'Remote MCP server_label is required.', 'Set a concise unique identifier like "deepwiki" or "crm_orders".');
      } else if (mcpLabels.has(label)) {
        push('error', 'tools', `mcp(${label}).server_label`, `Duplicate MCP server_label "${label}".`, 'Give each Remote MCP server a distinct server_label.');
      } else {
        mcpLabels.add(label);
      }

      if (tool.authorization.trim()) {
        push(
          'warning',
          'tools',
          `mcp(${label || 'unnamed'}).authorization`,
          'MCP authorization token is populated in workspace state.',
          'Keep "Sanitize secrets" enabled when exporting or sharing. Share links strip tokens automatically.'
        );
      }
    }

    if (tool.type === 'web_search') {
      const domains = tool.domains.map((d) => d.trim()).filter(Boolean);
      if (tool.domain_mode !== 'none') {
        if (domains.length > 5) {
          push(
            'error',
            'tools',
            `web_search.${tool.domain_mode}_domains`,
            `web_search supports at most 5 domains (currently ${domains.length}).`,
            'Reduce the domain filter list to 5 bare domains.'
          );
        }
        domains.forEach((d) => {
          if (/^https?:\/\//i.test(d) || d.includes('/') || !BARE_DOMAIN_RE.test(d)) {
            push(
              'error',
              'tools',
              `web_search.${tool.domain_mode}_domains`,
              `Invalid domain "${d}": must be a bare domain with no protocol or path.`,
              'Use bare domains like "docs.x.ai" or "github.com".'
            );
          }
        });
      }
    }

    if (tool.type === 'x_search') {
      const handles = tool.handles.map((h) => h.trim()).filter(Boolean);
      if (tool.handle_mode !== 'none') {
        if (handles.length > 20) {
          push(
            'error',
            'tools',
            `x_search.${tool.handle_mode}_x_handles`,
            `x_search supports at most 20 X handles (currently ${handles.length}).`,
            'Reduce the handle list to 20 entries or fewer.'
          );
        }
        handles.forEach((h) => {
          if (h.startsWith('@') || /\s/.test(h)) {
            push(
              'error',
              'tools',
              `x_search.${tool.handle_mode}_x_handles`,
              `Invalid X handle "${h}": omit leading "@" and spaces.`,
              `Change "${h}" to "${h.replace(/^@+/, '').trim()}".`
            );
          }
        });
      }
      if (tool.from_date && !DATE_RE.test(tool.from_date)) {
        push('error', 'tools', 'x_search.from_date', `from_date "${tool.from_date}" must use YYYY-MM-DD.`, 'Format date as YYYY-MM-DD (e.g., 2026-01-01).');
      }
      if (tool.to_date && !DATE_RE.test(tool.to_date)) {
        push('error', 'tools', 'x_search.to_date', `to_date "${tool.to_date}" must use YYYY-MM-DD.`, 'Format date as YYYY-MM-DD (e.g., 2026-12-31).');
      }
      if (tool.from_date && tool.to_date && DATE_RE.test(tool.from_date) && DATE_RE.test(tool.to_date) && tool.from_date > tool.to_date) {
        push('error', 'tools', 'x_search.date_range', 'x_search from_date is after to_date.', 'Ensure from_date is earlier than or equal to to_date.');
      }
    }

    if (tool.type === 'file_search') {
      const ids = tool.vector_store_ids.map((i) => i.trim()).filter(Boolean);
      if (ids.length === 0) {
        push('error', 'tools', 'file_search.vector_store_ids', 'file_search requires at least one vector_store_id.', 'Add a Collection / Vector Store ID (e.g., vs_compliance_handbook_2026).');
      }
      if (!Number.isFinite(tool.max_num_results) || tool.max_num_results < 1) {
        push('error', 'tools', 'file_search.max_num_results', 'max_num_results must be a positive integer.', 'Set max_num_results to a value like 5 or 10.');
      }
    }

    if (tool.type === 'function') {
      const name = tool.name.trim();
      if (!name || !FN_NAME_RE.test(name)) {
        push(
          'error',
          'tools',
          `function(${name || 'unnamed'}).name`,
          `Invalid function name "${name}".`,
          'Use 1–64 characters matching [a-zA-Z0-9_-].'
        );
      } else if (fnNames.has(name)) {
        push('error', 'tools', `function(${name}).name`, `Duplicate function name "${name}".`, 'Rename one of the custom functions so every name is unique.');
      } else {
        fnNames.add(name);
      }
      try {
        const parsed = JSON.parse(tool.parametersJson);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          push('error', 'tools', `function(${name || 'unnamed'}).parameters`, 'Function parameters must be a JSON Schema object.', 'Provide an object schema with "type": "object" and "properties".');
        }
      } catch (err) {
        push(
          'error',
          'tools',
          `function(${name || 'unnamed'}).parameters`,
          `Invalid JSON in parameters schema: ${(err as Error).message}`,
          'Fix the JSON syntax in the custom function parameters editor.'
        );
      }
    }
  });

  // SpaceXSI extensions
  if (!config.forceMessage.text.trim()) {
    push(
      'info',
      'extensions',
      'force_message.text',
      'force_message text is empty.',
      'Add text if you intend to dispatch a deterministic assistant utterance (remember: never follow with response.create).'
    );
  }

  return issues;
}
