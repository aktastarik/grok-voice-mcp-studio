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

const PORT = Number(process.env.PORT ?? 8787);
const API_HOST = process.env.GROK_API_HOST ?? 'api.grok.com';
const XAI_API_KEY = process.env.XAI_API_KEY;
const DEFAULT_TTL = Math.min(3600, Math.max(10, Number(process.env.TOKEN_TTL_SECONDS ?? 600)));

if (!XAI_API_KEY) {
  console.error('[token-server] ERROR: Set XAI_API_KEY in your environment before starting.');
  console.error('Example: XAI_API_KEY=xai-your-key node examples/token-server.mjs');
  process.exit(1);
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 256_000) {
        reject(new Error('Request body too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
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

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, apiHost: API_HOST, defaultTtlSeconds: DEFAULT_TTL }));
    return;
  }

  if (req.method === 'POST' && req.url === '/session') {
    try {
      const clientBody = await readJsonBody(req);
      const ttl = Number(clientBody?.expires_after?.seconds ?? DEFAULT_TTL);
      const clampedTtl = Number.isFinite(ttl) ? Math.min(3600, Math.max(10, Math.floor(ttl))) : DEFAULT_TTL;
      const targetHost = clientBody?.apiHost === 'api.x.ai' ? 'api.x.ai' : API_HOST;

      const upstreamPayload = {
        expires_after: { seconds: clampedTtl },
      };
      if (clientBody?.session && typeof clientBody.session === 'object') {
        upstreamPayload.session = clientBody.session;
      }

      const upstreamRes = await fetch(`https://${targetHost}/v1/realtime/client_secrets`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${XAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(upstreamPayload),
      });

      const text = await upstreamRes.text();
      res.writeHead(upstreamRes.status, { 'Content-Type': 'application/json' });
      res.end(text);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to mint ephemeral client secret', detail: String(err) }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found. Use POST /session or GET /health.' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[token-server] Listening on http://127.0.0.1:${PORT}/session`);
  console.log(`[token-server] Upstream: https://${API_HOST}/v1/realtime/client_secrets (localhost CORS only)`);
});
