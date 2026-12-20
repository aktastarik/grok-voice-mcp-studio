import { describe, expect, it } from 'vitest';
import { STUDIO_PRESETS, cloneConfig, getDefaultConfig } from '../data/presets';
import {
  buildClientSecretPayload,
  buildForceMessageEvent,
  buildResponseOverrideEvent,
  buildSessionUpdateEvent,
  getActiveVoice,
  getRealtimeWsUrl,
  getRestEndpoint,
} from './schema';

describe('schema builders', () => {
  it('builds realtime WS URLs with model and optional conversation_id', () => {
    const config = getDefaultConfig();
    expect(getRealtimeWsUrl(config)).toBe('wss://api.grok.com/v1/realtime?model=grok-voice-latest');
    expect(getRealtimeWsUrl(config, 'conv_abc123')).toBe(
      'wss://api.grok.com/v1/realtime?model=grok-voice-latest&conversation_id=conv_abc123'
    );

    config.apiHost = 'api.x.ai';
    expect(getRestEndpoint(config, '/v1/realtime/client_secrets')).toBe(
      'https://api.x.ai/v1/realtime/client_secrets'
    );
  });

  it('resolves built-in and custom voice IDs', () => {
    const config = getDefaultConfig();
    expect(getActiveVoice(config)).toBe('eve');
    config.useCustomVoice = true;
    config.customVoiceId = 'cv_brand_host_01';
    expect(getActiveVoice(config)).toBe('cv_brand_host_01');
  });

  it('serializes Opus output ptime_ms, binary transport, manual turn_detection, and omits PCM rate for non-PCM', () => {
    const opusPreset = cloneConfig(STUDIO_PRESETS[3].config);
    opusPreset.turnDetection.mode = 'manual';
    opusPreset.audio.output.speed = 1.25;

    const event = buildSessionUpdateEvent(opusPreset, { sanitize: true });
    const session = event.session as Record<string, unknown>;
    const audio = session.audio as { input: Record<string, unknown>; output: Record<string, unknown> };

    expect(event.type).toBe('session.update');
    expect(session.turn_detection).toBeNull();
    expect(audio.input.format).toEqual({ type: 'audio/opus' });
    expect(audio.input.transport).toBe('binary');
    expect(audio.output.format).toEqual({ type: 'audio/opus', ptime_ms: 20 });
    expect(audio.output.transport).toBe('binary');
    expect(audio.output.speed).toBe(1.25);
  });

  it('sanitizes MCP authorization when sanitize=true and preserves when sanitize=false', () => {
    const config = getDefaultConfig();
    const sanitized = buildSessionUpdateEvent(config, { sanitize: true });
    const raw = buildSessionUpdateEvent(config, { sanitize: false });

    const sanitizedTools = (sanitized.session as { tools: Array<Record<string, unknown>> }).tools;
    const rawTools = (raw.session as { tools: Array<Record<string, unknown>> }).tools;

    const sanitizedGithub = sanitizedTools.find((t) => t.server_label === 'github_ops');
    const rawGithub = rawTools.find((t) => t.server_label === 'github_ops');

    expect(sanitizedGithub?.authorization).toBe('<REDACTED_MCP_TOKEN>');
    expect(rawGithub?.authorization).toBe('ghp_example_replace_with_token');
    expect(sanitizedGithub).not.toHaveProperty('require_approval');
    expect(sanitizedGithub).not.toHaveProperty('connector_id');
  });

  it('serializes SpaceXSI force_message, per-response override, and client_secrets payload', () => {
    const config = getDefaultConfig();
    const forceMsg = buildForceMessageEvent(config);
    expect(forceMsg).toEqual({
      type: 'conversation.item.create',
      item: {
        type: 'force_message',
        role: 'assistant',
        interruptible: true,
        content: [{ type: 'output_text', text: config.forceMessage.text }],
      },
    });

    const overrideEv = buildResponseOverrideEvent(config);
    expect(overrideEv).toEqual({
      type: 'response.create',
      response: { instructions: config.responseOverride.instructions },
    });

    const secretPayload = buildClientSecretPayload(config, { sanitize: true });
    expect(secretPayload.expires_after).toEqual({ seconds: 600 });
    expect(secretPayload.session).toBeTruthy();
  });
});
