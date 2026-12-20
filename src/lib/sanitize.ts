import type { StudioConfig } from '../types/grok';

const SENSITIVE_HEADER_PATTERN = /(auth|token|secret|key|cookie|bearer|password)/i;

export function isSensitiveHeaderKey(key: string): boolean {
  return SENSITIVE_HEADER_PATTERN.test(key.trim());
}

export function sanitizeConfigForExport(config: StudioConfig): StudioConfig {
  const cloned: StudioConfig = JSON.parse(JSON.stringify(config));
  cloned.tools = cloned.tools.map((tool) => {
    if (tool.type !== 'mcp') return tool;
    return {
      ...tool,
      authorization: tool.authorization.trim() ? '<REDACTED_MCP_TOKEN>' : '',
      headers: tool.headers.map((h) => ({
        ...h,
        value: isSensitiveHeaderKey(h.key) && h.value.trim() ? '<REDACTED_HEADER_VALUE>' : h.value,
      })),
    };
  });
  return cloned;
}

export function stripSecretsForShare(config: StudioConfig): { sanitized: StudioConfig; strippedCount: number } {
  const cloned: StudioConfig = JSON.parse(JSON.stringify(config));
  let strippedCount = 0;
  cloned.tools = cloned.tools.map((tool) => {
    if (tool.type !== 'mcp') return tool;
    const hadAuth = tool.authorization.trim().length > 0;
    if (hadAuth) strippedCount += 1;
    const headers = tool.headers.map((h) => {
      if (isSensitiveHeaderKey(h.key) && h.value.trim().length > 0) {
        strippedCount += 1;
        return { ...h, value: '' };
      }
      return h;
    });
    return {
      ...tool,
      authorization: '',
      headers,
    };
  });
  return { sanitized: cloned, strippedCount };
}
