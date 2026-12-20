import { describe, expect, it } from 'vitest';
import { STUDIO_PRESETS, getDefaultConfig } from '../data/presets';
import { parseImportedConfig } from './importConfig';
import { validateConfig } from './validator';
import { generateInitialTrace } from './simulator';
import { buildAllExports } from './exporters';

describe('parseImportedConfig', () => {
  it('parses all full built-in preset configs with zero warnings', () => {
    for (const preset of STUDIO_PRESETS) {
      const result = parseImportedConfig(JSON.stringify(preset.config));
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      expect(result.warnings).toEqual([]);
      expect(result.config).toEqual(preset.config);
    }
  });

  it('merges safe defaults for partial configs missing nested fields', () => {
    const defaults = getDefaultConfig();
    const partial = {
      model: 'grok-voice-3.0',
      voice: 'ara',
      audio: {
        input: {
          codec: 'audio/opus',
          rate: 24000,
          // transcription intentionally omitted
        },
        // output intentionally omitted
      },
      // turnDetection, resumption, replace, restTts, forceMessage, responseOverride omitted
      tools: [
        {
          type: 'mcp',
          server_url: 'https://mcp.example.com/mcp',
          server_label: 'example_mcp',
        },
        {
          type: 'web_search',
          domain_mode: 'allowed',
          domains: ['x.ai'],
        },
        {
          type: 'x_search',
        },
        {
          type: 'file_search',
        },
        {
          type: 'function',
          name: 'lookup_order',
        },
      ],
    };

    const result = parseImportedConfig(JSON.stringify(partial));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.config.model).toBe('grok-voice-3.0');
    expect(result.config.voice).toBe('ara');
    expect(result.config.audio.input.codec).toBe('audio/opus');
    expect(result.config.audio.input.transcription).toEqual(defaults.audio.input.transcription);
    expect(result.config.audio.output).toEqual(defaults.audio.output);
    expect(result.config.turnDetection).toEqual(defaults.turnDetection);
    expect(result.config.resumption).toEqual(defaults.resumption);
    expect(result.config.replace).toEqual(defaults.replace);
    expect(result.config.restTts).toEqual(defaults.restTts);
    expect(result.config.forceMessage).toEqual(defaults.forceMessage);
    expect(result.config.responseOverride).toEqual(defaults.responseOverride);

    expect(result.config.tools).toHaveLength(5);
    expect(result.config.tools[0]).toMatchObject({
      type: 'mcp',
      enabled: true,
      server_url: 'https://mcp.example.com/mcp',
      server_label: 'example_mcp',
      headers: [],
      allowed_tools: [],
      authorization: '',
    });
    expect(result.config.tools[1]).toMatchObject({
      type: 'web_search',
      domain_mode: 'allowed',
      domains: ['x.ai'],
      location: { country: '', city: '', region: '', timezone: '' },
    });
    expect(result.config.tools[4]).toMatchObject({
      type: 'function',
      name: 'lookup_order',
      parametersJson: '{"type":"object","properties":{}}',
    });

    // Ensure downstream studio pipelines handle the merged config without throwing
    expect(() => validateConfig(result.config)).not.toThrow();
    expect(() => generateInitialTrace(result.config)).not.toThrow();
    expect(() => buildAllExports(result.config, true)).not.toThrow();
  });

  it('preserves explicit null for turnDetection.idle_timeout_ms', () => {
    const partial = {
      model: 'grok-voice-latest',
      turnDetection: {
        mode: 'server_vad',
        idle_timeout_ms: null,
      },
    };
    const result = parseImportedConfig(JSON.stringify(partial));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.turnDetection.idle_timeout_ms).toBeNull();
  });

  it('rejects malformed JSON syntax', () => {
    const result = parseImportedConfig('{ not valid json');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('parse JSON');
  });

  it('rejects non-object root values and empty/unrecognized JSON objects', () => {
    for (const raw of ['null', '[]', '"hello"', '42', 'true']) {
      const result = parseImportedConfig(raw);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.error).toContain('JSON object');
    }

    const emptyResult = parseImportedConfig('{}');
    expect(emptyResult.ok).toBe(false);
    if (!emptyResult.ok) {
      expect(emptyResult.error).toContain('recognized StudioConfig');
    }

    const unrelatedResult = parseImportedConfig(JSON.stringify({ name: 'some-package', version: '1.0.0' }));
    expect(unrelatedResult.ok).toBe(false);
  });

  it('rejects invalid field types and explicit nulls on non-nullable fields', () => {
    const badCases: Array<{ payload: Record<string, unknown>; expectedFragment: string }> = [
      { payload: { model: 'gpt-4o-realtime' }, expectedFragment: 'model' },
      { payload: { model: 123 }, expectedFragment: 'model' },
      { payload: { model: 'grok-voice-latest', apiHost: 'evil.example.com' }, expectedFragment: 'apiHost' },
      { payload: { model: 'grok-voice-latest', audio: null }, expectedFragment: 'audio' },
      { payload: { model: 'grok-voice-latest', audio: { input: null } }, expectedFragment: 'audio.input' },
      {
        payload: { model: 'grok-voice-latest', audio: { input: { transcription: 'yes' } } },
        expectedFragment: 'audio.input.transcription',
      },
      {
        payload: { model: 'grok-voice-latest', audio: { input: { rate: 12345 } } },
        expectedFragment: 'audio.input.rate',
      },
      {
        payload: { model: 'grok-voice-latest', audio: { output: { ptime_ms: 15 } } },
        expectedFragment: 'audio.output.ptime_ms',
      },
      {
        payload: { model: 'grok-voice-latest', turnDetection: { idle_timeout_ms: '5000' } },
        expectedFragment: 'turnDetection.idle_timeout_ms',
      },
      {
        payload: { model: 'grok-voice-latest', resumption: { enabled: 'true' } },
        expectedFragment: 'resumption.enabled',
      },
      {
        payload: { model: 'grok-voice-latest', tools: 'not-an-array' },
        expectedFragment: 'tools',
      },
      {
        payload: { model: 'grok-voice-latest', tools: [{ type: 'unknown_tool' }] },
        expectedFragment: 'tools[0].type',
      },
      {
        payload: { model: 'grok-voice-latest', tools: [{ type: 'mcp', allowed_tools: [123] }] },
        expectedFragment: 'tools[0].allowed_tools[0]',
      },
      {
        payload: { model: 'grok-voice-latest', replace: 'not-an-array' },
        expectedFragment: 'replace',
      },
      {
        payload: { model: 'grok-voice-latest', restTts: { codec: 'flac' } },
        expectedFragment: 'restTts.codec',
      },
    ];

    for (const { payload, expectedFragment } of badCases) {
      const result = parseImportedConfig(JSON.stringify(payload));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain(expectedFragment);
      }
    }
  });

  it('ignores __proto__ and unknown extra keys without polluting output', () => {
    const raw = '{"model":"grok-voice-latest","__proto__":{"polluted":true},"extraField":123}';
    const result = parseImportedConfig(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect('extraField' in result.config).toBe(false);
  });
});
