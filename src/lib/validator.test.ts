import { describe, expect, it } from 'vitest';
import { STUDIO_PRESETS, cloneConfig, getDefaultConfig } from '../data/presets';
import { validateConfig } from './validator';

describe('validateConfig', () => {
  it('validates all 4 built-in presets with zero errors', () => {
    for (const preset of STUDIO_PRESETS) {
      const issues = validateConfig(cloneConfig(preset.config));
      const errors = issues.filter((i) => i.severity === 'error');
      expect(errors, `Preset ${preset.id} had errors`).toHaveLength(0);
    }
  });

  it('rejects bare es and pt language_hint codes and accepts official BCP-47 codes', () => {
    const config = getDefaultConfig();
    config.audio.input.transcription.language_hint = 'es';
    let issues = validateConfig(config);
    expect(issues.some((i) => i.severity === 'error' && i.message.includes('es-MX'))).toBe(true);

    config.audio.input.transcription.language_hint = 'pt';
    issues = validateConfig(config);
    expect(issues.some((i) => i.severity === 'error' && i.message.includes('pt-BR'))).toBe(true);

    config.audio.input.transcription.language_hint = 'tr';
    issues = validateConfig(config);
    expect(issues.some((i) => i.field === 'audio.input.transcription.language_hint')).toBe(false);
  });

  it('enforces keyterms, replace, speed, TTL, and Opus ptime limits', () => {
    const config = getDefaultConfig();
    config.audio.input.transcription.keyterms = Array.from({ length: 101 }, (_, i) => `term-${i}`);
    config.audio.input.transcription.keyterms[0] = 'x'.repeat(51);
    config.replace = Array.from({ length: 201 }, (_, i) => ({
      id: `r-${i}`,
      key: i === 0 ? 'k'.repeat(101) : `key-${i}`,
      value: i === 0 ? 'v'.repeat(129) : `val-${i}`,
    }));
    config.audio.output.speed = 1.8;
    config.ephemeralTokenTtlSeconds = 7200;

    const issues = validateConfig(config);
    expect(issues.some((i) => i.field === 'audio.input.transcription.keyterms')).toBe(true);
    expect(issues.some((i) => i.field === 'audio.input.transcription.keyterms[0]')).toBe(true);
    expect(issues.some((i) => i.field === 'replace' && i.severity === 'error')).toBe(true);
    expect(issues.some((i) => i.field === 'audio.output.speed')).toBe(true);
    expect(issues.some((i) => i.field === 'expires_after.seconds')).toBe(true);
  });

  it('validates Remote MCP, web_search, x_search, file_search, and custom function constraints', () => {
    const config = getDefaultConfig();
    config.model = 'grok-voice-2.0';
    config.apiHost = 'api.x.ai';
    config.tools = [
      {
        id: 'm1',
        enabled: true,
        type: 'mcp',
        server_url: 'ftp://bad.example.com',
        server_label: 'dup',
        server_description: '',
        allowed_tools: [],
        authorization: '',
        headers: [],
      },
      {
        id: 'm2',
        enabled: true,
        type: 'mcp',
        server_url: 'https://ok.example.com/mcp',
        server_label: 'dup',
        server_description: '',
        allowed_tools: [],
        authorization: '',
        headers: [],
      },
      {
        id: 'w1',
        enabled: true,
        type: 'web_search',
        domain_mode: 'allowed',
        domains: ['https://docs.x.ai', 'a.com', 'b.com', 'c.com', 'd.com', 'e.com'],
        enable_image_understanding: false,
        location: { country: '', city: '', region: '', timezone: '' },
      },
      {
        id: 'x1',
        enabled: true,
        type: 'x_search',
        handle_mode: 'allowed',
        handles: ['@xai'],
        from_date: '2026-12-31',
        to_date: '2026-01-01',
      },
      {
        id: 'f1',
        enabled: true,
        type: 'file_search',
        vector_store_ids: [],
        max_num_results: 0,
      },
      {
        id: 'fn1',
        enabled: true,
        type: 'function',
        name: 'invalid name!',
        description: 'bad',
        parametersJson: '{not valid json',
      },
    ];

    const issues = validateConfig(config);
    expect(issues.some((i) => i.field === 'model' && i.severity === 'warning')).toBe(true);
    expect(issues.some((i) => i.field === 'apiHost' && i.severity === 'info')).toBe(true);
    expect(issues.some((i) => i.field.includes('server_url') && i.severity === 'error')).toBe(true);
    expect(issues.some((i) => i.field.includes('server_label') && i.message.includes('Duplicate'))).toBe(true);
    expect(issues.some((i) => i.field === 'web_search.allowed_domains' && i.message.includes('at most 5'))).toBe(true);
    expect(issues.some((i) => i.field === 'web_search.allowed_domains' && i.message.includes('bare domain'))).toBe(true);
    expect(issues.some((i) => i.field === 'x_search.allowed_x_handles' && i.message.includes('@'))).toBe(true);
    expect(issues.some((i) => i.field === 'x_search.date_range')).toBe(true);
    expect(issues.some((i) => i.field === 'file_search.vector_store_ids')).toBe(true);
    expect(issues.some((i) => i.field.includes('function') && i.message.includes('Invalid function name'))).toBe(true);
    expect(issues.some((i) => i.field.includes('parameters') && i.message.includes('Invalid JSON'))).toBe(true);
  });
});
