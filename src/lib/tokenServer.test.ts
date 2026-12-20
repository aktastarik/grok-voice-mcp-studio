import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clampTtlSeconds,
  createTokenServer,
  isAllowedOrigin,
  resolveTargetHost,
  type TokenServerInstance,
} from '../../examples/token-server.mjs';

const activeServers: TokenServerInstance[] = [];

async function startTestServer(options: Parameters<typeof createTokenServer>[0]): Promise<{ baseUrl: string }> {
  const server = createTokenServer(options);
  activeServers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Expected TCP address info from test server');
  }
  return { baseUrl: `http://127.0.0.1:${addr.port}` };
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const srv = activeServers.pop();
    if (!srv) continue;
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
});

describe('examples/token-server.mjs (local mocked upstream, zero live xAI calls)', () => {
  it('validates localhost CORS origins, host allowlist, and TTL clamping', () => {
    expect(isAllowedOrigin('http://localhost:5173')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:4173')).toBe(true);
    expect(isAllowedOrigin('https://localhost')).toBe(true);
    expect(isAllowedOrigin('https://evil.example')).toBe(false);
    expect(isAllowedOrigin('http://localhost.evil.example')).toBe(false);
    expect(isAllowedOrigin('')).toBe(false);

    expect(resolveTargetHost('api.x.ai', 'api.grok.com')).toBe('api.x.ai');
    expect(resolveTargetHost('api.grok.com', 'api.x.ai')).toBe('api.grok.com');
    expect(resolveTargetHost('evil.example', 'api.grok.com')).toBe('api.grok.com');

    expect(clampTtlSeconds(5, 600)).toBe(10);
    expect(clampTtlSeconds(9000, 600)).toBe(3600);
    expect(clampTtlSeconds(undefined, 600)).toBe(600);
  });

  it('enforces localhost-only CORS headers on OPTIONS preflight and GET /health without leaking apiKey', async () => {
    const fakeKey = 'xai-UnitTestSecretKey123456789';
    const { baseUrl } = await startTestServer({
      apiKey: fakeKey,
      apiHost: 'api.grok.com',
      defaultTtlSeconds: 600,
      fetchImpl: vi.fn(),
    });

    const allowedPreflight = await fetch(`${baseUrl}/session`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:5173' },
    });
    expect(allowedPreflight.status).toBe(204);
    expect(allowedPreflight.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(allowedPreflight.headers.get('vary')).toBe('Origin');

    const deniedPreflight = await fetch(`${baseUrl}/session`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://untrusted.example' },
    });
    expect(deniedPreflight.status).toBe(204);
    expect(deniedPreflight.headers.get('access-control-allow-origin')).toBeNull();

    const health = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://127.0.0.1:5173' },
    });
    expect(health.status).toBe(200);
    expect(health.headers.get('access-control-allow-origin')).toBe('http://127.0.0.1:5173');
    const healthText = await health.text();
    expect(healthText).not.toContain(fakeKey);
    expect(JSON.parse(healthText)).toEqual({
      ok: true,
      apiHost: 'api.grok.com',
      defaultTtlSeconds: 600,
    });
  });

  it('forwards POST /session apiHost and expires_after to mocked upstream and returns client_secret', async () => {
    const fakeKey = 'xai-UnitTestSecretKey123456789';
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ client_secret: { value: 'eph_mock_value_abc', expires_at: 1799999999 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const { baseUrl } = await startTestServer({
      apiKey: fakeKey,
      apiHost: 'api.grok.com',
      defaultTtlSeconds: 600,
      fetchImpl: mockFetch,
    });

    const resp = await fetch(`${baseUrl}/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        apiHost: 'api.x.ai',
        expires_after: { seconds: 1800 },
      }),
    });

    expect(resp.status).toBe(200);
    expect(resp.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(await resp.json()).toEqual({
      client_secret: { value: 'eph_mock_value_abc', expires_at: 1799999999 },
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [upstreamUrl, upstreamInit] = mockFetch.mock.calls[0];
    expect(upstreamUrl).toBe('https://api.x.ai/v1/realtime/client_secrets');
    expect(upstreamInit?.method).toBe('POST');
    expect((upstreamInit?.headers as Record<string, string>).Authorization).toBe(`Bearer ${fakeKey}`);
    expect(JSON.parse(String(upstreamInit?.body))).toEqual({
      expires_after: { seconds: 1800 },
    });
  });

  it('falls back to allowlisted default host if client passes a disallowed apiHost', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ client_secret: { value: 'eph_ok' } }), { status: 200 })
    );

    const { baseUrl } = await startTestServer({
      apiKey: 'xai-UnitTestKey00000000',
      apiHost: 'api.grok.com',
      fetchImpl: mockFetch,
    });

    const resp = await fetch(`${baseUrl}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiHost: 'attacker.example', expires_after: { seconds: 99999 } }),
    });

    expect(resp.status).toBe(200);
    expect(mockFetch.mock.calls[0][0]).toBe('https://api.grok.com/v1/realtime/client_secrets');
    expect(JSON.parse(String(mockFetch.mock.calls[0][1]?.body))).toEqual({
      expires_after: { seconds: 3600 },
    });
  });

  it('preserves upstream HTTP 403 / 401 / 429 status codes, rejects malformed JSON with 400, and masks secrets on 502', async () => {
    const fakeKey = 'xai-TopSecretKeyMustNotLeak999';
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: "Your newly created team 123e4567-e89b-12d3-a456-426614174000 doesn't have any credits or licenses yet.",
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Invalid API key' }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Too many requests' }), { status: 429 }))
      .mockRejectedValueOnce(new Error(`connect ETIMEDOUT with Authorization: Bearer ${fakeKey}`));

    const { baseUrl } = await startTestServer({
      apiKey: fakeKey,
      apiHost: 'api.grok.com',
      fetchImpl: mockFetch,
    });

    // Upstream 403
    const res403 = await fetch(`${baseUrl}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiHost: 'api.grok.com', expires_after: { seconds: 600 } }),
    });
    expect(res403.status).toBe(403);
    expect(await res403.text()).toContain('credits or licenses');

    // Upstream 401
    const res401 = await fetch(`${baseUrl}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res401.status).toBe(401);

    // Upstream 429
    const res429 = await fetch(`${baseUrl}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res429.status).toBe(429);

    // Malformed JSON -> 400 (does not even invoke upstream fetch)
    const res400 = await fetch(`${baseUrl}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    expect(res400.status).toBe(400);

    // Upstream network failure -> 502 with masked secret
    const res502 = await fetch(`${baseUrl}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res502.status).toBe(502);
    const body502 = await res502.text();
    expect(body502).not.toContain(fakeKey);
    expect(body502).toContain('<REDACTED>');

    // Unknown route -> 404
    const res404 = await fetch(`${baseUrl}/unknown`);
    expect(res404.status).toBe(404);
  });
});
