import type { StudioConfig } from '../types/grok';
import { stripSecretsForShare } from './sanitize';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeConfigToHash(config: StudioConfig): { hash: string; strippedCount: number } {
  const { sanitized, strippedCount } = stripSecretsForShare(config);
  const json = JSON.stringify(sanitized);
  return {
    hash: `#config=${toBase64Url(json)}`,
    strippedCount,
  };
}

export function decodeConfigFromHash(hash: string): StudioConfig | null {
  const match = hash.match(/config=([A-Za-z0-9_-]+)/);
  if (!match) return null;
  try {
    const raw = fromBase64Url(match[1]);
    const parsed = JSON.parse(raw) as Partial<StudioConfig>;
    if (!parsed || typeof parsed !== 'object' || !parsed.model || !parsed.audio || !Array.isArray(parsed.tools)) {
      return null;
    }
    return parsed as StudioConfig;
  } catch {
    return null;
  }
}
