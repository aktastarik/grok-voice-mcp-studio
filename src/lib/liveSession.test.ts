import { describe, expect, it, vi } from 'vitest';
import { getDefaultConfig } from '../data/presets';
import {
  buildTokenMintRequest,
  clampEphemeralTokenTtl,
  classifyInvalidTokenResponse,
  classifyRealtimeServerError,
  classifyTokenMintHttpError,
  classifyTokenMintNetworkError,
  classifyWebSocketClose,
  maskSensitiveText,
  mintEphemeralToken,
  redactSensitivePayload,
  shouldAutoRetryLiveError,
} from './liveSession';

describe('liveSession token mint request & error classification', () => {
  it('builds POST /session JSON payload with apiHost and clamped expires_after.seconds', () => {
    const config = getDefaultConfig();
    config.apiHost = 'api.x.ai';
    config.ephemeralTokenTtlSeconds = 900;

    const req = buildTokenMintRequest(config);
    expect(req.headers['Content-Type']).toBe('application/json');
    expect(req.body).toEqual({
      apiHost: 'api.x.ai',
      expires_after: { seconds: 900 },
    });
    expect(JSON.parse(req.bodyJson)).toEqual(req.body);

    expect(clampEphemeralTokenTtl(2)).toBe(10);
    expect(clampEphemeralTokenTtl(9999)).toBe(3600);
    expect(clampEphemeralTokenTtl(Number.NaN)).toBe(600);
  });

  it('masks API keys, ephemeral tokens, bearer headers, JWTs, and team UUIDs without hiding error causes', () => {
    const teamUuid = '123e4567-e89b-12d3-a456-426614174000';
    const rawKey = 'xai-SecretKeyValue9876543210';
    const subproto = 'xai-client-secret.eph_tok_super_secret_value_123';
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.signaturepart123';

    const rawText = [
      `Your newly created team ${teamUuid} doesn't have any credits or licenses yet.`,
      `Key: ${rawKey}`,
      `Authorization: Bearer super_secret_bearer_token`,
      `Subprotocol: ${subproto}`,
      `JWT: ${jwt}`,
    ].join(' ');

    const masked = maskSensitiveText(rawText);
    expect(masked).not.toContain(teamUuid);
    expect(masked).not.toContain(rawKey);
    expect(masked).not.toContain('super_secret_bearer_token');
    expect(masked).not.toContain('eph_tok_super_secret_value_123');
    expect(masked).not.toContain(jwt);
    expect(masked).toContain('<REDACTED_UUID>');
    expect(masked).toContain('xai-<REDACTED>');
    expect(masked).toContain('xai-client-secret.<REDACTED>');
    expect(masked).toContain("doesn't have any credits or licenses yet");
  });

  it('recursively redacts sensitive fields and embedded tokens in payloads', () => {
    const payload = {
      type: 'session.update',
      client_secret: { value: 'eph_live_secret_xyz' },
      session: {
        tools: [
          {
            type: 'mcp',
            server_label: 'crm',
            authorization: 'ghp_live_token_123456789',
            headers: {
              'X-API-Key': 'xai-LiveKey1234567890',
              'X-Workspace': 'prod',
            },
          },
        ],
      },
      note: 'Team 550e8400-e29b-41d4-a716-446655440000 unauthorized',
    };

    const redacted = redactSensitivePayload(payload) as Record<string, unknown>;
    const serialized = JSON.stringify(redacted);
    expect(serialized).not.toContain('eph_live_secret_xyz');
    expect(serialized).not.toContain('ghp_live_token_123456789');
    expect(serialized).not.toContain('xai-LiveKey1234567890');
    expect(serialized).not.toContain('550e8400-e29b-41d4-a716-446655440000');
    expect(serialized).toContain('prod');
  });

  it('classifies HTTP 403 missing credits/licenses as permanent non-retryable and masks team UUID', () => {
    const body = JSON.stringify({
      code: 'Some permissions are missing',
      error:
        "Your newly created team 9f8c7b6a-1111-4222-8333-1234567890ab doesn't have any credits or licenses yet. Visit console.x.ai to purchase credits.",
    });

    const err = classifyTokenMintHttpError(403, body, 'api.grok.com');
    expect(err.category).toBe('forbidden_billing');
    expect(err.httpStatus).toBe(403);
    expect(err.retryable).toBe(false);
    expect(err.autoRetryAllowed).toBe(false);
    expect(shouldAutoRetryLiveError(err)).toBe(false);
    expect(err.message.toLowerCase()).not.toContain('could not reach local token server');
    expect(err.detail).toContain('<REDACTED_UUID>');
    expect(err.detail).not.toContain('9f8c7b6a-1111-4222-8333-1234567890ab');
  });

  it('classifies HTTP 403 generic permission denial, 401, 429, 502, 500, and 400 accurately', () => {
    const err403Generic = classifyTokenMintHttpError(403, '{"error":"Forbidden endpoint"}', 'api.grok.com');
    expect(err403Generic.category).toBe('forbidden');
    expect(err403Generic.retryable).toBe(false);
    expect(shouldAutoRetryLiveError(err403Generic)).toBe(false);

    const err401 = classifyTokenMintHttpError(401, '{"error":"Invalid API key xai-BadKey123456789"}', 'api.grok.com');
    expect(err401.category).toBe('unauthorized');
    expect(err401.retryable).toBe(false);
    expect(shouldAutoRetryLiveError(err401)).toBe(false);
    expect(err401.detail).not.toContain('xai-BadKey123456789');

    const err429 = classifyTokenMintHttpError(429, '{"error":"Rate limit exceeded"}', 'api.grok.com');
    expect(err429.category).toBe('rate_limited');
    expect(err429.retryable).toBe(true);
    expect(err429.autoRetryAllowed).toBe(false);

    const err502 = classifyTokenMintHttpError(502, '{"error":"Upstream fetch failed"}', 'api.grok.com');
    expect(err502.category).toBe('upstream_error');
    expect(err502.httpStatus).toBe(502);
    expect(err502.retryable).toBe(true);

    const err503 = classifyTokenMintHttpError(503, 'Service Unavailable', 'api.x.ai');
    expect(err503.category).toBe('upstream_error');
    expect(err503.httpStatus).toBe(503);

    const err400 = classifyTokenMintHttpError(400, '{"error":"Invalid expires_after"}', 'api.grok.com');
    expect(err400.category).toBe('bad_request');
    expect(err400.retryable).toBe(false);
  });

  it('classifies network failures and missing/invalid token responses', () => {
    const netErr = classifyTokenMintNetworkError(new TypeError('Failed to fetch'), 'http://localhost:8787/session');
    expect(netErr.category).toBe('token_server_unreachable');
    expect(netErr.guidance).toContain('examples/token-server.mjs');

    const invErr = classifyInvalidTokenResponse('missing client_secret.value');
    expect(invErr.category).toBe('invalid_token_response');
    expect(invErr.retryable).toBe(false);
  });

  it('mintEphemeralToken sends JSON body with apiHost & expires_after and never auto-retries on 403', async () => {
    const config = getDefaultConfig();
    config.apiHost = 'api.x.ai';
    config.ephemeralTokenTtlSeconds = 1200;

    const fetch403 = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error:
            "Your team aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee doesn't have any credits or licenses yet.",
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result403 = await mintEphemeralToken({
      tokenServerUrl: 'http://localhost:8787/session',
      config,
      fetchImpl: fetch403,
    });

    expect(fetch403).toHaveBeenCalledTimes(1);
    const [url, init] = fetch403.mock.calls[0];
    expect(url).toBe('http://localhost:8787/session');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(init?.body))).toEqual({
      apiHost: 'api.x.ai',
      expires_after: { seconds: 1200 },
    });

    expect(result403.ok).toBe(false);
    if (!result403.ok) {
      expect(result403.error.category).toBe('forbidden_billing');
      expect(result403.error.retryable).toBe(false);
      expect(result403.error.detail).not.toContain('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
    }
  });

  it('mintEphemeralToken handles success, missing token, invalid JSON, and network failure', async () => {
    const config = getDefaultConfig();

    const fetchOk = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ client_secret: { value: 'eph_secret_token_ok' } }), { status: 200 })
    );
    const okRes = await mintEphemeralToken({
      tokenServerUrl: 'http://localhost:8787/session',
      config,
      fetchImpl: fetchOk,
    });
    expect(okRes).toEqual({ ok: true, token: 'eph_secret_token_ok' });

    const fetchMissing = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }));
    const missingRes = await mintEphemeralToken({
      tokenServerUrl: 'http://localhost:8787/session',
      config,
      fetchImpl: fetchMissing,
    });
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) {
      expect(missingRes.error.category).toBe('invalid_token_response');
    }

    const fetchInvalidJson = vi.fn<typeof fetch>().mockResolvedValue(new Response('not-json', { status: 200 }));
    const invalidJsonRes = await mintEphemeralToken({
      tokenServerUrl: 'http://localhost:8787/session',
      config,
      fetchImpl: fetchInvalidJson,
    });
    expect(invalidJsonRes.ok).toBe(false);
    if (!invalidJsonRes.ok) {
      expect(invalidJsonRes.error.category).toBe('invalid_token_response');
    }

    const fetchNetFail = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    const netFailRes = await mintEphemeralToken({
      tokenServerUrl: 'http://localhost:8787/session',
      config,
      fetchImpl: fetchNetFail,
    });
    expect(netFailRes.ok).toBe(false);
    if (!netFailRes.ok) {
      expect(netFailRes.error.category).toBe('token_server_unreachable');
    }
  });

  it('classifies WebSocket close codes and realtime server error frames with redaction', () => {
    expect(classifyWebSocketClose(1000, '', false)).toBeNull();

    const authClose = classifyWebSocketClose(
      1008,
      'Invalid xai-client-secret.secret123456 for team 123e4567-e89b-12d3-a456-426614174000',
      true
    );
    expect(authClose?.category).toBe('ws_auth_or_policy');
    expect(authClose?.retryable).toBe(false);
    expect(authClose?.detail).not.toContain('secret123456');
    expect(authClose?.detail).not.toContain('123e4567-e89b-12d3-a456-426614174000');

    const abnormalClose = classifyWebSocketClose(1006, '', true);
    expect(abnormalClose?.category).toBe('ws_network_or_close');
    expect(abnormalClose?.wsCloseCode).toBe(1006);

    const serverClose = classifyWebSocketClose(1011, 'Internal server error', false);
    expect(serverClose?.category).toBe('ws_server_error');

    const serverErr = classifyRealtimeServerError({
      type: 'error',
      error: {
        code: 'insufficient_credits',
        message: 'Team 123e4567-e89b-12d3-a456-426614174000 has no credits remaining',
      },
    });
    expect(serverErr.category).toBe('forbidden_billing');
    expect(serverErr.retryable).toBe(false);
    expect(serverErr.detail).not.toContain('123e4567-e89b-12d3-a456-426614174000');
  });
});
