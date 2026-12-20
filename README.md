<p align="center">
  <img src="docs/banner.svg" alt="Grok Voice MCP Studio Banner" width="100%" />
</p>

<p align="center">
  <a href="https://aktastarik.github.io/grok-voice-mcp-studio/"><img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0ea5e9?style=for-the-badge&logo=githubpages&logoColor=white" alt="Live Demo" /></a>
  <a href="https://github.com/aktastarik/grok-voice-mcp-studio/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/aktastarik/grok-voice-mcp-studio/ci.yml?style=for-the-badge&label=CI" alt="CI Status" /></a>
  <img src="https://img.shields.io/badge/Grok%20Voice-3.0%20Realtime-818cf8?style=for-the-badge" alt="Grok Voice 3.0" />
  <img src="https://img.shields.io/badge/Remote%20MCP-Native-10b981?style=for-the-badge" alt="Remote MCP Native" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge" alt="MIT License" /></a>
</p>

**Grok Voice MCP Studio** is a zero-login, static developer studio for designing, validating, simulating, estimating, and exporting production **Grok Voice 3.0 (`grok-voice-latest`) Realtime Speech-to-Speech API + Remote MCP** sessions.

Open the **[Live Studio Demo](https://aktastarik.github.io/grok-voice-mcp-studio/)** in your browser — no account, backend, or API key is required to design sessions, step through realistic protocol traces, validate spec rules, or export ready-to-run TypeScript, Python, Node.js, and cURL code. When you are ready to talk to Grok live, connect your own short-lived ephemeral token in the optional **BYOK Live Console**.

---

## Screenshots

<table>
  <tr>
    <td width="50%">
      <strong>Interactive Studio &amp; Protocol Simulator</strong><br />
      <img src="docs/screenshot-studio.png" alt="Grok Voice MCP Studio Protocol Simulator" />
    </td>
    <td width="50%">
      <strong>6-Tab Code Exporter &amp; REST TTS Speech Tags</strong><br />
      <img src="docs/screenshot-exporter.png" alt="Grok Voice MCP Studio Code Exporter" />
    </td>
  </tr>
</table>

---

## Why Grok Voice MCP Studio?

Building low-latency Realtime Speech-to-Speech agents with server-side Remote MCP tools has subtle wire-level rules: ephemeral browser subprotocols (`xai-client-secret.<token>`), Opus `ptime_ms` framing, `grok-transcribe` BCP-47 region constraints (`es-MX`/`es-ES` and `pt-BR`/`pt-PT`), SpaceXSI `force_message` turn semantics (no trailing `response.create`), and playback-safe parallel function call batching.

Grok Voice MCP Studio gives builders a single workbench to:

- **Configure & Validate Live:** Catch protocol mistakes before opening a socket (bare `es`/`pt` hints, >5 `web_search` domains, `@` prefixes in `x_search`, duplicate MCP `server_label`, invalid JSON Schemas, deprecated `grok-voice-2.0`, TTL > 3600s, speed outside `0.7–1.5`).
- **Simulate Full Realtime Traces:** Step through `ws.connect`, `session.update`, `mcp_list_tools.*`, live `grok-transcribe` partial captions, `response.mcp_call.*`, binary Opus/PCM frames, `force_message`, `idle_timeout_ms`, `?conversation_id=` resumption, and parallel client function calls.
- **Export Production Code (6 Tabs):** Copy or download wire-ready `session.update` JSON, TypeScript Browser Client, Python Async `websockets` Client, Zero-Dependency Node.js 22 Token Server, OpenAI Realtime → Grok Voice 3.0 Migration Diff, and REST TTS (`@grok/sdk` + `curl`) with interactive speech tag chips.
- **Share Safely via URL Hash:** One-click `#config=...` share links automatically strip MCP authorization tokens and sensitive headers.

---

## Grok Voice 3.0 Spec Coverage Matrix

| Area | Supported Capabilities |
| --- | --- |
| **Endpoints & Models** | `api.grok.com` (default) & `api.x.ai` (legacy fallback); `grok-voice-latest`, `grok-voice-3.0`, `grok-voice-2.0` (with deprecation warning) |
| **Voices** | All 28 built-in lowercase voices (`eve`, `ara`, `leo`, `rex`, `sal`, …) plus Custom Voice IDs (`GET /v1/custom-voices`) |
| **Audio & Transport** | Input/Output `audio/pcm` (`8000`–`48000` Hz), `audio/pcmu` / `audio/pcma` (`8000` Hz), `audio/opus` (`24000` Hz, output `ptime_ms` `10` or `20`), `json` & `binary` transport, `output.speed` (`0.7`–`1.5`) |
| **Transcription (`grok-transcribe`)** | All 20 official BCP-47 `language_hint` codes (rejecting bare `es`/`pt`) and up to 100 `keyterms` (<= 50 chars each) |
| **Pronunciation (`replace`)** | Up to 200 spoken-only pronunciation overrides (key <= 100 chars, respelling or `/IPA/` value <= 128 chars) |
| **Turn Detection & Resumption** | `server_vad` (+ optional `idle_timeout_ms`) or manual (`null`), `reasoning.effort` (`high` / `none`), `resumption.enabled` (30m server cache via `?conversation_id=<id>`) |
| **SpaceXSI Extensions** | `force_message` (`conversation.item.create` without `response.create`) and per-response `response.create` `instructions` override |
| **Tools & Remote MCP** | Multiple Remote MCP servers (`type: "mcp"`, server-side execution without OpenAI `require_approval`/`connector_id`), `web_search` (<= 5 bare domains, image understanding, location), `x_search` (<= 20 handles without `@`, date range), `file_search`, and custom client `function` tools |
| **Pricing Estimator** | Realtime S2S (`$0.08/min`), text input (`$0.004/call`), streaming STT (`$0.20/hr`), REST STT (`$0.10/hr`), REST TTS (`$15.00/1M chars`, 60k chunking), `web_search` (`$5/1k`), `x_search` (`$5/1k` posts, `$10/1k` profiles), `file_search` (`$2.50/1k`), Remote MCP (token-based) |

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (Static SPA — GitHub Pages)"]
    UI["Studio Builder<br/>Session • Audio • Remote MCP"]
    Val["Spec Validator<br/>& Cost Estimator"]
    Sim["Protocol Simulator<br/>Timeline & Live Captions"]
    Exp["6-Tab Code Exporter<br/>(Secrets Sanitized)"]
    Live["Optional BYOK<br/>Live WebSocket Console"]
    UI --> Val
    UI --> Sim
    UI --> Exp
    UI --> Live
  end

  subgraph Local["Local Token Minter (examples/token-server.mjs)"]
    Minter["POST /session<br/>127.0.0.1:8787"]
  end

  subgraph Grok["Grok Voice 3.0 Cloud (api.grok.com)"]
    Secrets["POST /v1/realtime/client_secrets"]
    RT["WSS /v1/realtime<br/>subprotocol: xai-client-secret.*"]
    MCP["Remote MCP Servers<br/>(DeepWiki, GitHub Ops, CRM)"]
  end

  Live -- "1. Mint ephemeral token" --> Minter
  Minter -- "XAI_API_KEY (server-side)" --> Secrets
  Secrets -- "Short-lived client_secret" --> Live
  Live <-- "2. Realtime Audio + Events" --> RT
  RT <-- "3. Server-side MCP calls" --> MCP
```

---

## Quick Start

### 1. Run the Studio Locally

```bash
git clone https://github.com/aktastarik/grok-voice-mcp-studio.git
cd grok-voice-mcp-studio
npm ci
npm run dev
```

Open `http://localhost:5173` in your browser.

### 2. Optional: Test Live Voice with Ephemeral Tokens (BYOK)

Never paste your permanent `XAI_API_KEY` into a browser. Start the included zero-dependency Node.js 22 helper to mint short-lived tokens on `127.0.0.1:8787`:

```bash
XAI_API_KEY=xai-your-key-here node examples/token-server.mjs
```

Then open the **BYOK Live Console** tab in the studio, click **Mint Token**, and click **Connect WebSocket**.

### 3. Run Tests & Production Build

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

---

## Built-In Presets

1. **Remote MCP Dev Copilot** — DeepWiki + GitHub Ops Remote MCP, `grok-voice-latest`, `eve`, `reasoning.effort: high`, 30m session resumption, and a local IDE function tool.
2. **Live X + Web Research Briefing** — Real-time voice analyst (`leo`) combining `x_search` (allowed handles + date range) and `web_search` (allowed bare domains, image understanding, location).
3. **Enterprise Telephony & Compliance Agent** — G.711 μ-law 8kHz SIP audio (`ara`), non-interruptible `force_message` disclosure, `idle_timeout_ms`, `/IPA/` pronunciation `replace` map, `file_search`, and caller verification.
4. **Low-Latency Multilingual TR/EN Binary Opus** — Binary `audio/opus` (`24kHz`, `20ms ptime_ms`, `sal`) with `grok-transcribe` Turkish `language_hint: "tr"`, domain keyterms, and Remote CRM MCP.

---

## Security

- **Sanitize Secrets ON by default:** All exported payloads and code snippets redact MCP `authorization` tokens and sensitive custom headers unless you explicitly turn sanitization off.
- **Share links strip secrets automatically:** `#config=...` URL hashes never include MCP tokens or sensitive header values.
- **In-memory BYOK tokens only:** Ephemeral tokens in the Live Console are never persisted to `localStorage` or `sessionStorage`.

See [SECURITY.md](SECURITY.md) for our full security model and disclosure policy.

---

## Star History

<a href="https://www.star-history.com/#aktastarik/grok-voice-mcp-studio&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=aktastarik/grok-voice-mcp-studio&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=aktastarik/grok-voice-mcp-studio&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=aktastarik/grok-voice-mcp-studio&type=Date" />
  </picture>
</a>

---

## License

Released under the [MIT License](LICENSE) — Copyright © 2026 TARIK AKTAŞ.
