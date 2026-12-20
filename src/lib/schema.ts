import type { StudioConfig, StudioToolConfig } from '../types/grok';
import { sanitizeConfigForExport } from './sanitize';

export function getActiveVoice(config: StudioConfig): string {
  return (config.useCustomVoice ? config.customVoiceId.trim() : config.voice.trim()) || 'eve';
}

export function getRealtimeWsUrl(config: StudioConfig, conversationId?: string): string {
  const base = `wss://${config.apiHost}/v1/realtime`;
  const params = new URLSearchParams();
  params.set('model', config.model);
  if (conversationId && conversationId.trim()) {
    params.set('conversation_id', conversationId.trim());
  }
  return `${base}?${params.toString()}`;
}

export function getRestEndpoint(config: StudioConfig, path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `https://${config.apiHost}${normalizedPath}`;
}

function buildAudioFormat(codec: string, rate: number, ptimeMs?: number, isOutput?: boolean): Record<string, unknown> {
  const format: Record<string, unknown> = { type: codec };
  if (codec === 'audio/pcm') {
    format.rate = rate;
  } else if (codec === 'audio/opus' && isOutput && ptimeMs) {
    format.ptime_ms = ptimeMs;
  }
  return format;
}

function serializeTool(tool: StudioToolConfig): Record<string, unknown> | null {
  if (!tool.enabled) return null;

  if (tool.type === 'mcp') {
    const payload: Record<string, unknown> = {
      type: 'mcp',
      server_url: tool.server_url.trim(),
      server_label: tool.server_label.trim(),
    };
    if (tool.server_description.trim()) {
      payload.server_description = tool.server_description.trim();
    }
    const allowed = tool.allowed_tools.map((t) => t.trim()).filter(Boolean);
    if (allowed.length > 0) {
      payload.allowed_tools = allowed;
    }
    if (tool.authorization.trim()) {
      payload.authorization = tool.authorization.trim();
    }
    const headersEntries = tool.headers
      .map((h) => [h.key.trim(), h.value.trim()] as const)
      .filter(([k, v]) => k.length > 0 && v.length > 0);
    if (headersEntries.length > 0) {
      payload.headers = Object.fromEntries(headersEntries);
    }
    return payload;
  }

  if (tool.type === 'web_search') {
    const payload: Record<string, unknown> = { type: 'web_search' };
    const domains = tool.domains.map((d) => d.trim()).filter(Boolean);
    if (tool.domain_mode === 'allowed' && domains.length > 0) {
      payload.allowed_domains = domains;
    } else if (tool.domain_mode === 'excluded' && domains.length > 0) {
      payload.excluded_domains = domains;
    }
    if (tool.enable_image_understanding) {
      payload.enable_image_understanding = true;
    }
    const loc: Record<string, string> = {};
    if (tool.location.country.trim()) loc.country = tool.location.country.trim();
    if (tool.location.city.trim()) loc.city = tool.location.city.trim();
    if (tool.location.region.trim()) loc.region = tool.location.region.trim();
    if (tool.location.timezone.trim()) loc.timezone = tool.location.timezone.trim();
    if (Object.keys(loc).length > 0) {
      payload.location = loc;
    }
    return payload;
  }

  if (tool.type === 'x_search') {
    const payload: Record<string, unknown> = { type: 'x_search' };
    const handles = tool.handles.map((h) => h.trim()).filter(Boolean);
    if (tool.handle_mode === 'allowed' && handles.length > 0) {
      payload.allowed_x_handles = handles;
    } else if (tool.handle_mode === 'excluded' && handles.length > 0) {
      payload.excluded_x_handles = handles;
    }
    if (tool.from_date.trim()) payload.from_date = tool.from_date.trim();
    if (tool.to_date.trim()) payload.to_date = tool.to_date.trim();
    return payload;
  }

  if (tool.type === 'file_search') {
    const payload: Record<string, unknown> = {
      type: 'file_search',
      vector_store_ids: tool.vector_store_ids.map((id) => id.trim()).filter(Boolean),
    };
    if (Number.isFinite(tool.max_num_results) && tool.max_num_results > 0) {
      payload.max_num_results = Math.floor(tool.max_num_results);
    }
    return payload;
  }

  if (tool.type === 'function') {
    let parameters: unknown = { type: 'object', properties: {} };
    try {
      parameters = JSON.parse(tool.parametersJson);
    } catch {
      parameters = { type: 'object', properties: {}, _invalidJson: true };
    }
    return {
      type: 'function',
      name: tool.name.trim(),
      description: tool.description.trim(),
      parameters,
    };
  }

  return null;
}

export function buildSessionPayload(config: StudioConfig, options?: { sanitize?: boolean }): Record<string, unknown> {
  const effective = options?.sanitize ? sanitizeConfigForExport(config) : config;
  const voice = getActiveVoice(effective);

  const inputAudio: Record<string, unknown> = {
    format: buildAudioFormat(effective.audio.input.codec, effective.audio.input.rate, undefined, false),
    transport: effective.audio.input.transport,
  };

  if (effective.audio.input.transcription.enabled) {
    const transcription: Record<string, unknown> = {
      model: 'grok-transcribe',
    };
    if (effective.audio.input.transcription.language_hint.trim()) {
      transcription.language_hint = effective.audio.input.transcription.language_hint.trim();
    }
    const keyterms = effective.audio.input.transcription.keyterms.map((k) => k.trim()).filter(Boolean);
    if (keyterms.length > 0) {
      transcription.keyterms = keyterms;
    }
    inputAudio.transcription = transcription;
  }

  const outputAudio: Record<string, unknown> = {
    format: buildAudioFormat(
      effective.audio.output.codec,
      effective.audio.output.rate,
      effective.audio.output.ptime_ms,
      true
    ),
    transport: effective.audio.output.transport,
  };

  if (effective.audio.output.speed !== 1.0) {
    outputAudio.speed = Number(effective.audio.output.speed.toFixed(2));
  }

  const session: Record<string, unknown> = {
    voice,
    instructions: effective.instructions,
    reasoning: {
      effort: effective.reasoningEffort,
    },
    turn_detection:
      effective.turnDetection.mode === 'manual'
        ? null
        : {
            type: 'server_vad',
            ...(effective.turnDetection.idle_timeout_ms !== null
              ? { idle_timeout_ms: effective.turnDetection.idle_timeout_ms }
              : {}),
          },
    audio: {
      input: inputAudio,
      output: outputAudio,
    },
  };

  if (effective.resumption.enabled) {
    session.resumption = { enabled: true };
  }

  const replaceEntries = effective.replace
    .map((r) => [r.key.trim(), r.value.trim()] as const)
    .filter(([k, v]) => k.length > 0 && v.length > 0);
  if (replaceEntries.length > 0) {
    session.replace = Object.fromEntries(replaceEntries);
  }

  const tools = effective.tools.map(serializeTool).filter((t): t is Record<string, unknown> => t !== null);
  if (tools.length > 0) {
    session.tools = tools;
  }

  return session;
}

export function buildSessionUpdateEvent(config: StudioConfig, options?: { sanitize?: boolean }): Record<string, unknown> {
  return {
    type: 'session.update',
    session: buildSessionPayload(config, options),
  };
}

export function buildForceMessageEvent(config: StudioConfig): Record<string, unknown> {
  return {
    type: 'conversation.item.create',
    item: {
      type: 'force_message',
      role: 'assistant',
      interruptible: config.forceMessage.interruptible,
      content: [
        {
          type: 'output_text',
          text: config.forceMessage.text,
        },
      ],
    },
  };
}

export function buildResponseOverrideEvent(config: StudioConfig): Record<string, unknown> {
  return {
    type: 'response.create',
    response: {
      instructions: config.responseOverride.instructions,
    },
  };
}

export function buildClientSecretPayload(config: StudioConfig, options?: { sanitize?: boolean }): Record<string, unknown> {
  return {
    expires_after: {
      seconds: config.ephemeralTokenTtlSeconds,
    },
    session: buildSessionPayload(config, options),
  };
}
