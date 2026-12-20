import type { ApiHost, StudioConfig } from '../types/grok';

export type LiveConnectionStatus = 'disconnected' | 'minting' | 'connecting' | 'connected' | 'error';

export type LiveErrorCategory =
  | 'token_server_unreachable'
  | 'unauthorized'
  | 'forbidden_billing'
  | 'forbidden'
  | 'rate_limited'
  | 'upstream_error'
  | 'bad_request'
  | 'invalid_token_response'
  | 'ws_auth_or_policy'
  | 'ws_network_or_close'
  | 'ws_server_error'
  | 'unknown';

export interface LiveSessionError {
  category: LiveErrorCategory;
  httpStatus?: number;
  wsCloseCode?: number;
  title: string;
  message: string;
  guidance: string;
  detail?: string;
  retryable: boolean;
  autoRetryAllowed: boolean;
}

export interface TokenMintRequestPayload {
  apiHost: ApiHost;
  expires_after: {
    seconds: number;
  };
}

export interface TokenMintRequest {
  headers: Record<string, string>;
  body: TokenMintRequestPayload;
  bodyJson: string;
}

export type MintEphemeralTokenResult =
  | { ok: true; token: string }
  | { ok: false; error: LiveSessionError };

const SENSITIVE_FIELD_KEY_RE =
  /(^|[_-])(auth|authorization|token|secret|api[_-]?key|password|cookie|bearer|client[_-]?secret|xai[_-]?api[_-]?key)($|[_-])/i;

const BILLING_OR_LICENSE_RE =
  /(credit|credits|license|licenses|billing|quota|payment|balance|subscription|insufficient|purchase)/i;

const WS_AUTH_REASON_RE = /(auth|token|secret|unauthor|forbid|expired|401|403|permission|credit|license)/i;

export function clampEphemeralTokenTtl(seconds: number): number {
  if (!Number.isFinite(seconds)) return 600;
  return Math.min(3600, Math.max(10, Math.floor(seconds)));
}

export function buildTokenMintRequest(
  config: Pick<StudioConfig, 'apiHost' | 'ephemeralTokenTtlSeconds'>
): TokenMintRequest {
  const body: TokenMintRequestPayload = {
    apiHost: config.apiHost,
    expires_after: {
      seconds: clampEphemeralTokenTtl(config.ephemeralTokenTtlSeconds),
    },
  };
  return {
    headers: {
      'Content-Type': 'application/json',
    },
    body,
    bodyJson: JSON.stringify(body),
  };
}

/**
 * Masks sensitive credentials and identifiers (API keys, bearer/ephemeral tokens,
 * JWTs, and team/account UUIDs) before logging or displaying error details in the UI.
 */
export function maskSensitiveText(input: string): string {
  if (!input) return input;
  return input
    // Ephemeral WebSocket subprotocol token
    .replace(/xai-client-secret\.[A-Za-z0-9._~+/=-]+/gi, 'xai-client-secret.<REDACTED>')
    // Bearer authorization headers
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{6,}/gi, '$1<REDACTED>')
    // JWTs (header.payload.signature)
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*\b/g, '<REDACTED_TOKEN>')
    // Raw xAI / OpenAI / GitHub / Stripe-like secret prefixes (preserve xai-client-secret.<REDACTED>)
    .replace(/\bxai-(?!client-secret\b)[A-Za-z0-9_-]{8,}\b/g, 'xai-<REDACTED>')
    .replace(/\b(?:sk(?:_live|_test)?-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9_-]{8,})\b/g, '<REDACTED_TOKEN>')
    // Inline key=value or "key":"value" secret patterns
    .replace(
      /("?(?:api[_-]?key|xai[_-]?api[_-]?key|client_secret|authorization|access_token|ephemeral_token|token|secret|password)"?\s*[:=]\s*"?)([^"\s,&}]+)/gi,
      (match, prefix: string, val: string) => {
        if (val.startsWith('<REDACTED') || val === '{' || val === '[') return match;
        return `${prefix}<REDACTED>`;
      }
    )
    // Standard RFC-4122 UUIDs (e.g. xAI team UUIDs in 403 billing messages)
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<REDACTED_UUID>');
}

export function redactSensitivePayload(value: unknown, depth = 0): unknown {
  if (depth > 12) return '[Truncated]';
  if (typeof value === 'string') {
    return maskSensitiveText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitivePayload(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'client_secret' && val && typeof val === 'object' && !Array.isArray(val)) {
        const inner = { ...(val as Record<string, unknown>) };
        if (typeof inner.value === 'string' && inner.value.length > 0) {
          inner.value = '<REDACTED>';
        }
        out[key] = redactSensitivePayload(inner, depth + 1);
      } else if (SENSITIVE_FIELD_KEY_RE.test(key) && typeof val === 'string' && val.trim().length > 0) {
        out[key] = val.startsWith('<REDACTED') ? val : '<REDACTED>';
      } else {
        out[key] = redactSensitivePayload(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function extractUpstreamErrorMessage(rawBody: string): string {
  const trimmed = rawBody.trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const candidates: unknown[] = [];
    if (typeof parsed.error === 'string') {
      candidates.push(parsed.error);
    } else if (parsed.error && typeof parsed.error === 'object') {
      const errObj = parsed.error as Record<string, unknown>;
      candidates.push(errObj.message, errObj.detail, errObj.code);
    }
    candidates.push(parsed.message, parsed.detail);

    for (const c of candidates) {
      if (typeof c === 'string' && c.trim()) {
        return maskSensitiveText(c.trim()).slice(0, 240);
      }
    }
  } catch {
    // Plain text or non-JSON upstream error body
  }
  return maskSensitiveText(trimmed.replace(/\s+/g, ' ')).slice(0, 240);
}

export function classifyTokenMintHttpError(
  status: number,
  rawBody: string,
  apiHost?: ApiHost | string
): LiveSessionError {
  const detail = extractUpstreamErrorMessage(rawBody) || undefined;
  const hostLabel = apiHost ? ` (${maskSensitiveText(apiHost)})` : '';

  if (status === 401) {
    return {
      category: 'unauthorized',
      httpStatus: status,
      title: 'Invalid API Key (HTTP 401)',
      message: `Upstream xAI${hostLabel} rejected the API key used by the token server.`,
      guidance: 'Check XAI_API_KEY in your local token server environment and restart examples/token-server.mjs.',
      detail,
      retryable: false,
      autoRetryAllowed: false,
    };
  }

  if (status === 403) {
    const isBillingOrLicense = BILLING_OR_LICENSE_RE.test(rawBody);
    if (isBillingOrLicense) {
      return {
        category: 'forbidden_billing',
        httpStatus: status,
        title: 'Account Credits or License Required (HTTP 403)',
        message: `Upstream xAI${hostLabel} denied token minting because the team lacks credits or an active license.`,
        guidance: 'Add credits or activate a Realtime Voice license in the xAI Console before connecting again.',
        detail,
        retryable: false,
        autoRetryAllowed: false,
      };
    }
    return {
      category: 'forbidden',
      httpStatus: status,
      title: 'Access Denied by Upstream API (HTTP 403)',
      message: `Upstream xAI${hostLabel} refused ephemeral token minting for this account or endpoint.`,
      guidance: 'Verify API key scopes, team permissions, and selected API host. Automatic retry is disabled.',
      detail,
      retryable: false,
      autoRetryAllowed: false,
    };
  }

  if (status === 429) {
    return {
      category: 'rate_limited',
      httpStatus: status,
      title: 'Rate Limit Exceeded (HTTP 429)',
      message: `Upstream xAI${hostLabel} rate-limited ephemeral token creation.`,
      guidance: 'Wait briefly for quota/rate limits to reset, then click Connect Live Session to retry manually.',
      detail,
      retryable: true,
      autoRetryAllowed: false,
    };
  }

  if (status >= 500 && status <= 599) {
    return {
      category: 'upstream_error',
      httpStatus: status,
      title: status === 502 ? 'Token Server Upstream Failure (HTTP 502)' : `Upstream Server Error (HTTP ${status})`,
      message:
        status === 502
          ? `The local token server could not reach upstream xAI${hostLabel} or received an invalid gateway response.`
          : `Upstream xAI${hostLabel} returned a temporary server error (HTTP ${status}).`,
      guidance: 'Check outbound network connectivity and selected API host, then retry manually.',
      detail,
      retryable: true,
      autoRetryAllowed: false,
    };
  }

  if (status >= 400 && status < 500) {
    return {
      category: 'bad_request',
      httpStatus: status,
      title: `Token Mint Request Rejected (HTTP ${status})`,
      message: `The token endpoint rejected the session mint request (HTTP ${status}).`,
      guidance: 'Verify the token server URL (/session), API host, and TTL (10–3600s).',
      detail,
      retryable: false,
      autoRetryAllowed: false,
    };
  }

  return {
    category: 'unknown',
    httpStatus: status,
    title: `Unexpected Token Mint Error (HTTP ${status})`,
    message: `Token minting failed with unexpected status HTTP ${status}.`,
    guidance: 'Inspect the masked live wire log for details.',
    detail,
    retryable: false,
    autoRetryAllowed: false,
  };
}

export function classifyTokenMintNetworkError(err: unknown, tokenServerUrl: string): LiveSessionError {
  const rawDetail = err instanceof Error ? err.message : String(err);
  const maskedUrl = maskSensitiveText(tokenServerUrl);
  return {
    category: 'token_server_unreachable',
    title: 'Token Server Unreachable',
    message: `Could not reach local token server at ${maskedUrl}.`,
    guidance: 'Start it with: XAI_API_KEY=... node examples/token-server.mjs (localhost CORS only).',
    detail: maskSensitiveText(rawDetail) || undefined,
    retryable: true,
    autoRetryAllowed: false,
  };
}

export function classifyInvalidTokenResponse(reason?: string): LiveSessionError {
  return {
    category: 'invalid_token_response',
    title: 'Invalid Token Server Response',
    message: 'Token server returned HTTP 200 without a usable client_secret.value token.',
    guidance: 'Ensure POST /session returns the JSON body from POST /v1/realtime/client_secrets.',
    detail: reason ? maskSensitiveText(reason) : undefined,
    retryable: false,
    autoRetryAllowed: false,
  };
}

export function classifyWebSocketClose(
  code: number,
  reason: string,
  hadError: boolean
): LiveSessionError | null {
  if (code === 1000 && !hadError) {
    return null;
  }

  const maskedReason = maskSensitiveText(reason.trim());

  if (code === 1008 || (maskedReason && WS_AUTH_REASON_RE.test(maskedReason))) {
    return {
      category: 'ws_auth_or_policy',
      wsCloseCode: code,
      title: `Realtime Authentication / Policy Closed (WS ${code})`,
      message: 'The Realtime WebSocket rejected the ephemeral token or closed due to policy/permissions.',
      guidance: 'Mint a fresh ephemeral token (within TTL) and verify account permissions before reconnecting.',
      detail: maskedReason || undefined,
      retryable: false,
      autoRetryAllowed: false,
    };
  }

  if (code === 1011) {
    return {
      category: 'ws_server_error',
      wsCloseCode: code,
      title: 'Realtime Server Error (WS 1011)',
      message: 'Grok Realtime closed the socket due to an unexpected server-side condition.',
      guidance: 'Retry manually or resume with the active live conversation ID if resumption is enabled.',
      detail: maskedReason || undefined,
      retryable: true,
      autoRetryAllowed: false,
    };
  }

  return {
    category: 'ws_network_or_close',
    wsCloseCode: code,
    title: `Realtime WebSocket Disconnected (WS ${code})`,
    message:
      code === 1006
        ? 'The Realtime WebSocket closed abnormally before completing the session.'
        : `The Realtime WebSocket closed unexpectedly (code ${code}).`,
    guidance: 'Check ephemeral token TTL, selected API host, and browser network/proxy rules before reconnecting.',
    detail: maskedReason || undefined,
    retryable: true,
    autoRetryAllowed: false,
  };
}

export function classifyRealtimeServerError(payload: Record<string, unknown>): LiveSessionError {
  const rawError = payload.error;
  let messageText = '';
  let codeText = '';

  if (typeof rawError === 'string') {
    messageText = rawError;
  } else if (rawError && typeof rawError === 'object') {
    const errObj = rawError as Record<string, unknown>;
    if (typeof errObj.message === 'string') messageText = errObj.message;
    if (typeof errObj.code === 'string') codeText = errObj.code;
  }

  const combined = `${codeText} ${messageText}`.trim();
  const maskedDetail = maskSensitiveText(messageText || codeText || 'Realtime server returned an error event.');

  if (BILLING_OR_LICENSE_RE.test(combined)) {
    return {
      category: 'forbidden_billing',
      title: 'Realtime Account / Billing Error',
      message: 'Grok Realtime rejected the operation due to account credits or license limits.',
      guidance: 'Resolve billing or license eligibility in the xAI Console. Automatic retry is disabled.',
      detail: maskedDetail,
      retryable: false,
      autoRetryAllowed: false,
    };
  }

  if (WS_AUTH_REASON_RE.test(combined)) {
    return {
      category: 'ws_auth_or_policy',
      title: 'Realtime Authorization Error',
      message: 'Grok Realtime rejected the session credentials or permissions.',
      guidance: 'Mint a new ephemeral token and verify API key permissions.',
      detail: maskedDetail,
      retryable: false,
      autoRetryAllowed: false,
    };
  }

  if (/rate.?limit|429|too many/i.test(combined)) {
    return {
      category: 'rate_limited',
      title: 'Realtime Rate Limit Error',
      message: 'Grok Realtime throttled requests for this session.',
      guidance: 'Pause briefly and send turns at a lower rate.',
      detail: maskedDetail,
      retryable: true,
      autoRetryAllowed: false,
    };
  }

  return {
    category: 'ws_server_error',
    title: 'Realtime Protocol Error',
    message: 'Grok Realtime returned a server error event.',
    guidance: 'Inspect the masked event payload in the Live Wire Event Log.',
    detail: maskedDetail,
    retryable: false,
    autoRetryAllowed: false,
  };
}

export function shouldAutoRetryLiveError(error: LiveSessionError | null): boolean {
  if (!error) return false;
  // Permanent account/billing/auth/bad-request errors must never auto-retry.
  if (
    error.category === 'forbidden_billing' ||
    error.category === 'forbidden' ||
    error.category === 'unauthorized' ||
    error.category === 'bad_request' ||
    error.category === 'invalid_token_response' ||
    error.category === 'ws_auth_or_policy'
  ) {
    return false;
  }
  return Boolean(error.retryable && error.autoRetryAllowed);
}

/**
 * Mints a single short-lived ephemeral token via the configured token server.
 * Never auto-retries failed responses (especially permanent 403/401 errors).
 */
export async function mintEphemeralToken(options: {
  tokenServerUrl: string;
  config: Pick<StudioConfig, 'apiHost' | 'ephemeralTokenTtlSeconds'>;
  fetchImpl?: typeof fetch;
}): Promise<MintEphemeralTokenResult> {
  const { tokenServerUrl, config, fetchImpl = fetch } = options;
  const req = buildTokenMintRequest(config);

  let resp: Response;
  try {
    resp = await fetchImpl(tokenServerUrl, {
      method: 'POST',
      headers: req.headers,
      body: req.bodyJson,
    });
  } catch (err) {
    return {
      ok: false,
      error: classifyTokenMintNetworkError(err, tokenServerUrl),
    };
  }

  const rawText = await resp.text().catch(() => '');
  if (!resp.ok) {
    return {
      ok: false,
      error: classifyTokenMintHttpError(resp.status, rawText, config.apiHost),
    };
  }

  let parsed: { client_secret?: { value?: unknown }; value?: unknown };
  try {
    parsed = JSON.parse(rawText) as { client_secret?: { value?: unknown }; value?: unknown };
  } catch {
    return {
      ok: false,
      error: classifyInvalidTokenResponse('Response body was not valid JSON.'),
    };
  }

  const candidate =
    typeof parsed?.client_secret?.value === 'string'
      ? parsed.client_secret.value
      : typeof parsed?.value === 'string'
        ? parsed.value
        : '';
  const token = candidate.trim();

  if (!token) {
    return {
      ok: false,
      error: classifyInvalidTokenResponse('Token server response did not contain client_secret.value.'),
    };
  }

  return { ok: true, token };
}
