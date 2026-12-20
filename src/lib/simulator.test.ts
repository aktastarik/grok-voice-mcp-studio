import { describe, expect, it } from 'vitest';
import { STUDIO_PRESETS, cloneConfig, getDefaultConfig } from '../data/presets';
import { appendSimulatorAction, generateInitialTrace } from './simulator';

describe('protocol simulator', () => {
  it('generates initial handshake, MCP discovery, and first user turn', () => {
    const config = getDefaultConfig();
    const { events, conversationId } = generateInitialTrace(config);

    expect(conversationId).toMatch(/^conv_/);
    expect(events[0].type).toBe('ws.connect');
    expect(events.some((e) => e.type === 'session.update')).toBe(true);
    expect(events.some((e) => e.type === 'mcp_list_tools.completed')).toBe(true);
    expect(events.some((e) => e.type === 'conversation.item.input_audio_transcription.updated')).toBe(true);
    expect(events.some((e) => e.type === 'response.mcp_call.completed')).toBe(true);
    expect(events[events.length - 1].type).toBe('response.done');
  });

  it('simulates force_message without emitting response.create', () => {
    const config = getDefaultConfig();
    const initial = generateInitialTrace(config);
    const added = appendSimulatorAction(config, initial.events, initial.conversationId, 'force_message');

    expect(added[0].type).toBe('conversation.item.create');
    expect(added.some((e) => e.type === 'response.create')).toBe(false);
    expect(added.some((e) => e.type === 'response.output_audio_transcript.done')).toBe(true);
  });

  it('simulates parallel function calls with batched outputs before a single response.create', () => {
    const config = getDefaultConfig();
    const initial = generateInitialTrace(config);
    const added = appendSimulatorAction(config, initial.events, initial.conversationId, 'parallel_functions');

    const outputEvents = added.filter((e) => e.type === 'conversation.item.create');
    const responseCreateEvents = added.filter((e) => e.type === 'response.create');
    expect(outputEvents).toHaveLength(2);
    expect(responseCreateEvents).toHaveLength(1);
    expect(added.indexOf(responseCreateEvents[0])).toBeGreaterThan(added.indexOf(outputEvents[1]));
  });

  it('reflects resumption.enabled and binary Opus framing in traces', () => {
    const opusConfig = cloneConfig(STUDIO_PRESETS[3].config);
    const initial = generateInitialTrace(opusConfig);
    expect(initial.events.some((e) => e.isBinary)).toBe(true);

    const resumed = appendSimulatorAction(opusConfig, initial.events, initial.conversationId, 'resumption_reconnect');
    expect(resumed.some((e) => e.summary.includes('conversation_id='))).toBe(true);

    opusConfig.resumption.enabled = false;
    const unresumed = appendSimulatorAction(opusConfig, initial.events, initial.conversationId, 'resumption_reconnect');
    expect(unresumed.some((e) => e.summary.includes('resumption.enabled is false'))).toBe(true);
  });
});
