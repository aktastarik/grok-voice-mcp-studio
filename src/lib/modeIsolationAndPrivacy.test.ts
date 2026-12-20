import { describe, expect, it } from 'vitest';
import appSrc from '../App.tsx?raw';
import liveConsoleSrc from '../components/ByokLiveConsolePanel.tsx?raw';
import simulatorPanelSrc from '../components/ProtocolSimulatorPanel.tsx?raw';
import { getDefaultConfig } from '../data/presets';
import { buildAllExports } from './exporters';
import { redactSensitivePayload } from './liveSession';
import { sanitizeConfigForExport, stripSecretsForShare } from './sanitize';
import { buildSessionUpdateEvent } from './schema';
import { appendSimulatorAction, generateInitialTrace } from './simulator';
import { decodeConfigFromHash, encodeConfigToHash } from './urlState';

describe('simulation vs live mode separation & zero secret leakage', () => {
  it('uses unmistakably simulated conversation and session IDs in protocol simulator traces', () => {
    const config = getDefaultConfig();
    const initial = generateInitialTrace(config);

    expect(initial.conversationId).toMatch(/^conv_sim_/);
    const created = initial.events.find((e) => e.type === 'session.created');
    const createdSession = created?.payload.session as Record<string, unknown>;
    expect(String(createdSession.id)).toMatch(/^sess_sim_/);

    config.resumption.enabled = false;
    const reconnect = appendSimulatorAction(config, initial.events, initial.conversationId, 'resumption_reconnect');
    const resumedCreated = reconnect.find((e) => e.type === 'session.created');
    const resumedSession = resumedCreated?.payload.session as Record<string, unknown>;
    expect(String(resumedSession.conversation_id)).toMatch(/^conv_sim_/);
  });

  it('never leaks MCP tokens or raw xAI secrets into simulated traces, exported JSON, or share URLs', () => {
    const config = getDefaultConfig();
    const fakeApiKey = 'xai-RawSecretApiKey1234567890';
    const fakeEphemeral = 'xai-client-secret.eph_live_secret_token_987654';
    config.instructions = `Use key ${fakeApiKey} and subprotocol ${fakeEphemeral} carefully.`;
    config.forceMessage.text = `Welcome ${fakeApiKey}`;
    config.responseOverride.instructions = `Check ${fakeEphemeral}`;
    config.restTts.text = `Speak ${fakeApiKey}`;

    const mcp = config.tools.find((t) => t.type === 'mcp');
    if (!mcp || mcp.type !== 'mcp') throw new Error('Expected MCP tool in default config');
    mcp.authorization = 'ghp_live_secret_mcp_token_999';
    mcp.headers.push({ id: 'h-xai', key: 'X-Custom-Note', value: fakeApiKey });

    // 1. Simulated trace must never include raw secrets
    const trace = generateInitialTrace(config);
    const traceJson = JSON.stringify(trace.events);
    expect(traceJson).not.toContain(fakeApiKey);
    expect(traceJson).not.toContain('eph_live_secret_token_987654');
    expect(traceJson).not.toContain('ghp_live_secret_mcp_token_999');

    // 2. Sanitized JSON export must redact all raw xAI secrets and MCP credentials
    const exportedJson = JSON.stringify(sanitizeConfigForExport(config));
    expect(exportedJson).not.toContain(fakeApiKey);
    expect(exportedJson).not.toContain('eph_live_secret_token_987654');
    expect(exportedJson).not.toContain('ghp_live_secret_mcp_token_999');

    // 3. URL share hash must strip all raw xAI secrets and MCP credentials
    const { sanitized, strippedCount } = stripSecretsForShare(config);
    expect(strippedCount).toBeGreaterThanOrEqual(6);
    expect(JSON.stringify(sanitized)).not.toContain(fakeApiKey);
    expect(JSON.stringify(sanitized)).not.toContain('eph_live_secret_token_987654');
    expect(JSON.stringify(sanitized)).not.toContain('ghp_live_secret_mcp_token_999');

    const encoded = encodeConfigToHash(config);
    expect(encoded.hash).not.toContain(fakeApiKey);
    const decoded = decodeConfigFromHash(encoded.hash);
    expect(decoded).not.toBeNull();
    expect(JSON.stringify(decoded)).not.toContain(fakeApiKey);
    expect(JSON.stringify(decoded)).not.toContain('eph_live_secret_token_987654');
    expect(JSON.stringify(decoded)).not.toContain('ghp_live_secret_mcp_token_999');

    // 4. Default sanitized code exports and redacted live session logs must not leak raw secrets
    const artifacts = buildAllExports(config, true);
    for (const art of artifacts) {
      expect(art.code).not.toContain(fakeApiKey);
      expect(art.code).not.toContain('eph_live_secret_token_987654');
      expect(art.code).not.toContain('ghp_live_secret_mcp_token_999');
    }

    const liveLogPayload = redactSensitivePayload(buildSessionUpdateEvent(config, { sanitize: true }));
    const liveLogJson = JSON.stringify(liveLogPayload);
    expect(liveLogJson).not.toContain(fakeApiKey);
    expect(liveLogJson).not.toContain('eph_live_secret_token_987654');
    expect(liveLogJson).not.toContain('ghp_live_secret_mcp_token_999');
  });

  it('keeps ByokLiveConsolePanel and ProtocolSimulatorPanel strictly isolated with zero secret persistence', () => {
    // Live console must never import simulator state or persist secrets to browser storage / URL
    expect(liveConsoleSrc).not.toMatch(/from\s+['"]\.\.\/lib\/simulator['"]/);
    expect(liveConsoleSrc).not.toMatch(/window\.localStorage|localStorage\s*\./);
    expect(liveConsoleSrc).not.toMatch(/window\.sessionStorage|sessionStorage\s*\./);
    expect(liveConsoleSrc).not.toMatch(/window\.history|location\.hash/);
    expect(liveConsoleSrc).toContain('BYOK Live Mode');
    expect(liveConsoleSrc).toContain('buildSessionUpdateEvent(configRef.current, { sanitize: true })');

    // Protocol simulator panel must stay strictly offline (no WebSocket, no fetch, no liveSession import)
    expect(simulatorPanelSrc).not.toMatch(/from\s+['"]\.\.\/lib\/liveSession['"]/);
    expect(simulatorPanelSrc).not.toMatch(/\bnew\s+WebSocket\b|\bfetch\s*\(/);
    expect(simulatorPanelSrc).toContain('Simulation Mode');
    expect(simulatorPanelSrc).toContain('Simulated Conversation');

    // App.tsx only persists theme in localStorage (never tokens or keys) and keeps simConversationId out of ByokLiveConsolePanel
    const storageLines = appSrc.split('\n').filter((line) => /localStorage|sessionStorage/.test(line));
    expect(storageLines.length).toBeGreaterThan(0);
    for (const line of storageLines) {
      expect(line).toContain('gvms-theme');
    }
    expect(appSrc).toContain('<ByokLiveConsolePanel config={config} onNotify={notify} />');
    expect(appSrc).not.toMatch(/<ByokLiveConsolePanel[^>]*simConversationId/);
    expect(appSrc).not.toMatch(/<ByokLiveConsolePanel[^>]*simEvents/);
  });
});
