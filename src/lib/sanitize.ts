import type { StudioConfig } from '../types/grok';

const SENSITIVE_HEADER_PATTERN = /(auth|token|secret|key|cookie|bearer|password)/i;
const RAW_XAI_SECRET_PATTERN = /(?:xai-client-secret\.[A-Za-z0-9._~+/=-]+|\bxai-(?!client-secret\b)[A-Za-z0-9_-]{8,}\b)/gi;

export function isSensitiveHeaderKey(key: string): boolean {
  return SENSITIVE_HEADER_PATTERN.test(key.trim());
}

export function containsRawXaiSecret(value: string): boolean {
  RAW_XAI_SECRET_PATTERN.lastIndex = 0;
  return RAW_XAI_SECRET_PATTERN.test(value);
}

export function redactRawXaiSecrets(value: string): string {
  return value
    .replace(/xai-client-secret\.[A-Za-z0-9._~+/=-]+/gi, 'xai-client-secret.<REDACTED>')
    .replace(/\bxai-(?!client-secret\b)[A-Za-z0-9_-]{8,}\b/gi, '<REDACTED_XAI_KEY>');
}

function scrubTextFieldForShare(value: string, onStripped: () => void): string {
  if (!containsRawXaiSecret(value)) return value;
  onStripped();
  return redactRawXaiSecrets(value);
}

export function sanitizeConfigForExport(config: StudioConfig): StudioConfig {
  const cloned: StudioConfig = JSON.parse(JSON.stringify(config));
  cloned.instructions = redactRawXaiSecrets(cloned.instructions);
  cloned.forceMessage.text = redactRawXaiSecrets(cloned.forceMessage.text);
  cloned.responseOverride.instructions = redactRawXaiSecrets(cloned.responseOverride.instructions);
  cloned.restTts.text = redactRawXaiSecrets(cloned.restTts.text);
  cloned.replace = cloned.replace.map((entry) => ({
    ...entry,
    key: redactRawXaiSecrets(entry.key),
    value: redactRawXaiSecrets(entry.value),
  }));
  cloned.tools = cloned.tools.map((tool) => {
    if (tool.type !== 'mcp') return tool;
    return {
      ...tool,
      authorization: tool.authorization.trim() ? '<REDACTED_MCP_TOKEN>' : '',
      headers: tool.headers.map((h) => ({
        ...h,
        value:
          isSensitiveHeaderKey(h.key) && h.value.trim()
            ? '<REDACTED_HEADER_VALUE>'
            : redactRawXaiSecrets(h.value),
      })),
    };
  });
  return cloned;
}

export function stripSecretsForShare(config: StudioConfig): { sanitized: StudioConfig; strippedCount: number } {
  const cloned: StudioConfig = JSON.parse(JSON.stringify(config));
  let strippedCount = 0;
  const markStripped = () => {
    strippedCount += 1;
  };

  cloned.instructions = scrubTextFieldForShare(cloned.instructions, markStripped);
  cloned.forceMessage.text = scrubTextFieldForShare(cloned.forceMessage.text, markStripped);
  cloned.responseOverride.instructions = scrubTextFieldForShare(cloned.responseOverride.instructions, markStripped);
  cloned.restTts.text = scrubTextFieldForShare(cloned.restTts.text, markStripped);
  cloned.replace = cloned.replace.map((entry) => ({
    ...entry,
    key: scrubTextFieldForShare(entry.key, markStripped),
    value: scrubTextFieldForShare(entry.value, markStripped),
  }));

  cloned.tools = cloned.tools.map((tool) => {
    if (tool.type !== 'mcp') return tool;
    const hadAuth = tool.authorization.trim().length > 0;
    if (hadAuth) strippedCount += 1;
    const headers = tool.headers.map((h) => {
      if (isSensitiveHeaderKey(h.key) && h.value.trim().length > 0) {
        strippedCount += 1;
        return { ...h, value: '' };
      }
      if (containsRawXaiSecret(h.value)) {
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
