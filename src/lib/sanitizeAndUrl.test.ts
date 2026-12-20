import { describe, expect, it } from 'vitest';
import { STUDIO_PRESETS, cloneConfig, getDefaultConfig } from '../data/presets';
import { isSensitiveHeaderKey, sanitizeConfigForExport, stripSecretsForShare } from './sanitize';
import { decodeConfigFromHash, encodeConfigToHash } from './urlState';

describe('sanitize and URL hash state', () => {
  it('detects sensitive header names and leaves benign headers intact', () => {
    expect(isSensitiveHeaderKey('X-API-Key')).toBe(true);
    expect(isSensitiveHeaderKey('Authorization')).toBe(true);
    expect(isSensitiveHeaderKey('X-Session-Token')).toBe(true);
    expect(isSensitiveHeaderKey('Accept-Language')).toBe(false);
    expect(isSensitiveHeaderKey('X-Workspace-Env')).toBe(false);
  });

  it('redacts MCP auth and sensitive headers without mutating original config', () => {
    const config = getDefaultConfig();
    const mcp = config.tools.find((t) => t.type === 'mcp' && t.server_label === 'github_ops');
    if (!mcp || mcp.type !== 'mcp') throw new Error('Expected github_ops MCP tool');
    mcp.headers.push({ id: 'h-secret', key: 'X-Api-Key', value: 'sk_live_secret_123' });

    const sanitized = sanitizeConfigForExport(config);
    const sanitizedMcp = sanitized.tools.find((t) => t.type === 'mcp' && t.server_label === 'github_ops');
    if (!sanitizedMcp || sanitizedMcp.type !== 'mcp') throw new Error('Expected sanitized MCP tool');

    expect(sanitizedMcp.authorization).toBe('<REDACTED_MCP_TOKEN>');
    expect(sanitizedMcp.headers.find((h) => h.key === 'X-Api-Key')?.value).toBe('<REDACTED_HEADER_VALUE>');
    expect(sanitizedMcp.headers.find((h) => h.key === 'X-Workspace-Env')?.value).toBe('production');
    expect(mcp.authorization).toBe('ghp_example_replace_with_token');
  });

  it('strips secrets and round-trips Unicode configs through URL hash', () => {
    const turkishPreset = cloneConfig(STUDIO_PRESETS[3].config);
    const { strippedCount } = stripSecretsForShare(turkishPreset);
    expect(strippedCount).toBe(1);

    const encoded = encodeConfigToHash(turkishPreset);
    expect(encoded.hash.startsWith('#config=')).toBe(true);
    expect(encoded.strippedCount).toBe(1);

    const decoded = decodeConfigFromHash(encoded.hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.forceMessage.text).toContain('hoş geldiniz');
    const decodedMcp = decoded?.tools.find((t) => t.type === 'mcp');
    expect(decodedMcp && decodedMcp.type === 'mcp' ? decodedMcp.authorization : null).toBe('');
  });

  it('returns null for missing or malformed hashes', () => {
    expect(decodeConfigFromHash('')).toBeNull();
    expect(decodeConfigFromHash('#config=!!!invalid_base64!!!')).toBeNull();
  });
});
