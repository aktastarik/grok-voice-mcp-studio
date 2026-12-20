# Security Policy

## Architecture & Secret Handling

**Grok Voice MCP Studio** is a 100% static, login-free single-page application.

- **No backend persistence:** Your session configurations stay in browser memory unless you explicitly copy a share link or export a JSON file.
- **Automatic secret redaction on export:** The Code Exporter enables **Sanitize secrets** by default, replacing Remote MCP `authorization` tokens and sensitive custom headers (`Authorization`, `X-API-Key`, `*token*`, `*secret*`, `*cookie*`, `*password*`) with redaction placeholders.
- **Automatic secret stripping on share links:** Generating a `#config=...` URL hash automatically strips MCP authorization tokens and sensitive headers so secrets never leak into URLs or browser history.
- **Safe BYOK Live Console:** Browser WebSocket connections authenticate exclusively with short-lived ephemeral client secrets (`POST /v1/realtime/client_secrets`, subprotocol `xai-client-secret.<token>`). Never place a permanent `XAI_API_KEY` in client-side code. Ephemeral tokens entered in the Live Console are kept in React memory only and are never written to `localStorage`, `sessionStorage`, or URL hashes.
- **Local token server helper:** `examples/token-server.mjs` binds strictly to `127.0.0.1` and restricts CORS to localhost origins by default.

## Reporting a Vulnerability

If you discover a security vulnerability (such as secret leakage in exports/URL hashes, XSS in rendered JSON/transcripts, or unsafe token handling), please report it privately via GitHub Security Advisories on [`aktastarik/grok-voice-mcp-studio`](https://github.com/aktastarik/grok-voice-mcp-studio/security/advisories) rather than opening a public issue.

We aim to acknowledge reports within 48 hours and coordinate a timely fix.
