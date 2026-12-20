# Contributing to Grok Voice MCP Studio

Thank you for helping improve **Grok Voice MCP Studio**! Contributions that keep our Grok Voice 3.0 Realtime API schema, Remote MCP tooling, protocol simulator, and code exporters accurate and ergonomic are warmly welcomed.

## Development Setup

1. Fork and clone the repository.
2. Install dependencies with Node.js 22+:
   ```bash
   npm ci
   ```
3. Start the local dev server:
   ```bash
   npm run dev
   ```

## Verification Checklist

Before opening a pull request, ensure all checks pass locally:

```bash
npm run typecheck
npm test
npm run build
node --check examples/token-server.mjs
```

## Coding Guidelines

- Keep TypeScript strictly typed (`strict: true`, no unused locals/parameters).
- Put pure Grok Voice 3.0 serialization, validation, pricing, simulation, and export logic in `src/lib/` with corresponding Vitest unit tests (`*.test.ts`).
- Never commit live API keys, MCP bearer tokens, or private endpoints. Ensure export sanitization and URL hash secret stripping cover any new credential fields.
- Keep all UI copy, comments, docs, and commit messages in clear English.

## Reporting Spec Drift

If xAI ships new Grok Voice voices, `grok-transcribe` BCP-47 language hints, audio codecs, or Remote MCP options, please open an issue or PR referencing the updated API documentation.
