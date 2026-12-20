import { describe, expect, it } from 'vitest';
import { getDefaultConfig } from '../data/presets';
import { buildAllExports } from './exporters';

describe('code exporters', () => {
  it('builds all 6 export tabs with sanitized secrets by default', () => {
    const config = getDefaultConfig();
    const artifacts = buildAllExports(config, true);
    expect(artifacts).toHaveLength(6);

    const byId = Object.fromEntries(artifacts.map((a) => [a.id, a]));
    expect(byId['session-json'].code).toContain('<REDACTED_MCP_TOKEN>');
    expect(byId['session-json'].code).not.toContain('ghp_example_replace_with_token');
    expect(byId['ts-browser'].code).toContain('xai-client-secret.');
    expect(byId['ts-browser'].code).toContain('waitForPlaybackDrain');
    expect(byId['python-async'].code).toContain('wss://api.grok.com/v1/realtime?model=grok-voice-latest');
    expect(byId['node-token-server'].code).toContain('/v1/realtime/client_secrets');
    expect(byId['openai-migration'].code).toContain('require_approval');
    expect(byId['openai-migration'].code).toContain('es-MX');
    expect(byId['rest-tts'].code).toContain('@grok/sdk');
  });

  it('preserves raw secrets when sanitize=false and escapes single quotes in curl', () => {
    const config = getDefaultConfig();
    config.restTts.text = "Let's test Grok's voice!";
    const artifacts = buildAllExports(config, false);
    const byId = Object.fromEntries(artifacts.map((a) => [a.id, a]));

    expect(byId['session-json'].code).toContain('ghp_example_replace_with_token');
    expect(byId['rest-tts'].code).toContain("'\\''");
  });
});
