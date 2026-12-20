#!/usr/bin/env node
/**
 * Zero-dependency Node.js 22 Ephemeral Token Server for Grok Voice MCP Studio
 *
 * Mints short-lived browser client secrets from:
 *   POST https://api.grok.com/v1/realtime/client_secrets
 *
 * Usage:
 *   XAI_API_KEY=xai-... node examples/token-server.mjs
 *
 * Optional environment variables:
 *   PORT=8787
 *   GROK_API_HOST=api.grok.com
 *   TOKEN_TTL_SECONDS=600
 */

import http from 'node:http';
import { pathToFileURL } from 'node:url';

export const ALLOWED_API_HOSTS = new Set(['api.grok.com', 'api.x.ai']);
const MAX_BODY_BYTES = 256_000;

export function isAllowedOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

export function resolveTargetHost(requestedHost, defaultHost = 'api.grok.com') {
  if (typeof requestedHost === 'string' && ALLOWED_API_HOSTS.has(requestedHost)) {
    return requestedHost;
  }
  if (typeof defaultHost === 'string' && ALLOWED_API_HOSTS.has(defaultHost)) {
    return defaultHost;
  }
  return 'api.grok.com';
}

export function clampTtlSeconds(rawTtl, defaultTtl = 600) {
  const fallback = Number.isFinite(Number(defaultTtl))
    ? Math.min(3600, Math.max(10, Math.floor(Number(defaultTtl))))
    : 600;
  if (rawTtl === undefined || rawTtl === null || rawTtl === '') {
    return fallback;
  }
  const numeric = Number(rawTtl);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  return Math.min(3600, Math.max(10, Math.floor(numeric)));
}

export function maskSecretInError(text, apiKey = '') {
  let out = String(text ?? '');
  if (apiKey) {
    out = out.split(apiKey).join('<REDACTED>');
  }
  return out
    .replace(/xai-client-secret\.[A-Za-z0-9._~+/=-]+/gi, 'xai-client-secret.<REDACTED>')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{6,}/gi, '$1<REDACTED>')
    .replace(/\bxai-(?!client-secret\b)[A-Za-z0-9_-]{8,}\b/g, 'xai-<REDACTED>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<REDACTED_UUID>');
}

class RequestBodyError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let rejected = false;
    req.on('data', (chunk) => {
      if (rejected) return;
      raw += chunk;
      if (raw.length > MAX_BODY_BYTES) {
        rejected = true;
        reject(new RequestBodyError('Request body too large', 413));
      }
    });
    req.on('end', () => {
      if (rejected) return;
      if (!raw.trim()) return resolve({});
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new RequestBodyError('Request body must be a JSON object', 400));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new RequestBodyError('Invalid JSON request body', 400));
      }
    });
    req.on('error', reject);
  });
}

export function createTokenServer({
  apiKey,
  apiHost = 'api.grok.com',
  defaultTtlSeconds = 600,
  fetchImpl = fetch,
}) {
  if (!apiKey || typeof apiKey !== 'string') {
    throw new Error('apiKey is required to create the token server');
  }

  const normalizedDefaultHost = resolveTargetHost(apiHost, 'api.grok.com');
  const normalizedDefaultTtl = clampTtlSeconds(defaultTtlSeconds, 600);

  return http.createServer(async (req, res) => {
    const origin = req.headers.origin ?? '';
    if (isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;

    if (req.method === 'GET' && pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          apiHost: normalizedDefaultHost,
          defaultTtlSeconds: normalizedDefaultTtl,
        })
      );
      return;
    }

    if (req.method === 'POST' && pathname === '/session') {
      let clientBody;
      try {
        clientBody = await readJsonBody(req);
      } catch (err) {
        const statusCode = err instanceof RequestBodyError ? err.statusCode : 400;
        res.writeHead(statusCode, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Invalid request body' }));
        return;
      }

      try {
        const clampedTtl = clampTtlSeconds(clientBody?.expires_after?.seconds, normalizedDefaultTtl);
        const targetHost = resolveTargetHost(clientBody?.apiHost, normalizedDefaultHost);

        const upstreamPayload = {
          expires_after: { seconds: clampedTtl },
        };
        if (clientBody?.session && typeof clientBody.session === 'object' && !Array.isArray(clientBody.session)) {
          upstreamPayload.session = clientBody.session;
        }

        const upstreamRes = await fetchImpl(`https://${targetHost}/v1/realtime/client_secrets`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(upstreamPayload),
        });

        const text = await upstreamRes.text();
        res.writeHead(upstreamRes.status, { 'Content-Type': 'application/json' });
        res.end(text);
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'Failed to mint ephemeral client secret',
            detail: maskSecretInError(err instanceof Error ? err.message : String(err), apiKey),
          })
        );
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found. Use POST /session or GET /health.' }));
  });
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(process.argv[1]).href;
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  const PORT = Number(process.env.PORT ?? 8787);
  const API_HOST = resolveTargetHost(process.env.GROK_API_HOST, 'api.grok.com');
  const XAI_API_KEY = process.env.XAI_API_KEY;
  const DEFAULT_TTL = clampTtlSeconds(process.env.TOKEN_TTL_SECONDS, 600);

  if (!XAI_API_KEY) {
    console.error('[token-server] ERROR: Set XAI_API_KEY in your environment before starting.');
    console.error('Example: XAI_API_KEY=xai-your-key node examples/token-server.mjs');
    process.exit(1);
  }

  const server = createTokenServer({
    apiKey: XAI_API_KEY,
    apiHost: API_HOST,
    defaultTtlSeconds: DEFAULT_TTL,
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`[token-server] Listening on http://127.0.0.1:${PORT}/session`);
    console.log(`[token-server] Upstream: https://${API_HOST}/v1/realtime/client_secrets (localhost CORS only)`);
  });
}
