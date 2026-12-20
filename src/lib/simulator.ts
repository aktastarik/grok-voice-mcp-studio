import type { FunctionToolConfig, McpToolConfig, SimulatedEvent, StudioConfig } from '../types/grok';
import {
  buildForceMessageEvent,
  buildResponseOverrideEvent,
  buildSessionUpdateEvent,
  getActiveVoice,
  getRealtimeWsUrl,
} from './schema';

export type SimulatorAction =
  | 'user_turn'
  | 'mcp_call'
  | 'force_message'
  | 'idle_timeout'
  | 'resumption_reconnect'
  | 'parallel_functions';

interface TraceCursor {
  index: number;
  timeMs: number;
  turnSeq: number;
  conversationId: string;
}

function makeId(prefix: string, seq: number): string {
  return `${prefix}_${String(seq).padStart(4, '0')}`;
}

function nextEvent(
  cursor: TraceCursor,
  deltaMs: number,
  ev: Omit<SimulatedEvent, 'id' | 'index' | 'timestampMs' | 'latencyMs'>
): SimulatedEvent {
  cursor.index += 1;
  cursor.timeMs += deltaMs;
  return {
    id: makeId('evt', cursor.index),
    index: cursor.index,
    timestampMs: cursor.timeMs,
    latencyMs: deltaMs,
    ...ev,
  };
}

export function generateInitialTrace(config: StudioConfig): { events: SimulatedEvent[]; conversationId: string } {
  const conversationId = 'conv_sim_grok3_9a4f2c1e';
  const cursor: TraceCursor = { index: 0, timeMs: 0, turnSeq: 0, conversationId };
  const events: SimulatedEvent[] = [];
  const voice = getActiveVoice(config);
  const wsUrl = getRealtimeWsUrl(config);
  const enabledMcps = config.tools.filter((t): t is McpToolConfig => t.enabled && t.type === 'mcp');

  // 1. Handshake & session.created
  events.push(
    nextEvent(cursor, 0, {
      direction: 'client',
      type: 'ws.connect',
      category: 'session',
      summary: `Connect ${wsUrl} with subprotocol xai-client-secret.<token>`,
      payload: {
        url: wsUrl,
        subprotocols: ['xai-client-secret.<EPHEMERAL_TOKEN>'],
        auth_flow: 'POST /v1/realtime/client_secrets',
      },
    })
  );

  events.push(
    nextEvent(cursor, 68, {
      direction: 'server',
      type: 'session.created',
      category: 'session',
      summary: `Session created (${config.model}, conversation ${conversationId})`,
      payload: {
        type: 'session.created',
        event_id: 'evt_srv_001',
        session: {
          id: 'sess_sim_grok_01j9x7m2',
          conversation_id: conversationId,
          model: config.model,
          voice: 'eve',
        },
      },
    })
  );

  // 2. session.update -> session.updated
  const sessionUpdate = buildSessionUpdateEvent(config, { sanitize: true });
  events.push(
    nextEvent(cursor, 14, {
      direction: 'client',
      type: 'session.update',
      category: 'session',
      summary: `Configure voice=${voice}, input=${config.audio.input.codec}/${config.audio.input.transport}, tools=${config.tools.filter((t) => t.enabled).length}`,
      payload: sessionUpdate,
    })
  );

  events.push(
    nextEvent(cursor, 54, {
      direction: 'server',
      type: 'session.updated',
      category: 'session',
      summary: `Session active (${voice}, reasoning=${config.reasoningEffort}, resumption=${config.resumption.enabled ? 'on' : 'off'})`,
      payload: {
        type: 'session.updated',
        event_id: 'evt_srv_002',
        session: sessionUpdate.session,
      },
    })
  );

  // 3. Server-side Remote MCP tool discovery (mcp_list_tools)
  enabledMcps.forEach((mcp, idx) => {
    const toolsList =
      mcp.allowed_tools.length > 0
        ? mcp.allowed_tools
        : ['search_records', 'get_context', 'execute_query'];
    events.push(
      nextEvent(cursor, 95 + idx * 35, {
        direction: 'server',
        type: 'mcp_list_tools.in_progress',
        category: 'mcp',
        summary: `Server discovering tools from Remote MCP "${mcp.server_label}"`,
        payload: {
          type: 'mcp_list_tools.in_progress',
          item_id: `mcpl_${idx + 1}`,
          server_label: mcp.server_label,
          server_url: mcp.server_url,
        },
        mcpBadge: {
          serverLabel: mcp.server_label,
          toolName: 'list_tools',
          status: 'listing',
        },
      })
    );
    events.push(
      nextEvent(cursor, 145, {
        direction: 'server',
        type: 'mcp_list_tools.completed',
        category: 'mcp',
        summary: `Discovered ${toolsList.length} tool(s) from "${mcp.server_label}": ${toolsList.join(', ')}`,
        payload: {
          type: 'mcp_list_tools.completed',
          item_id: `mcpl_${idx + 1}`,
          server_label: mcp.server_label,
          tools: toolsList.map((name) => ({ name, description: `Remote MCP tool ${name} on ${mcp.server_label}` })),
        },
        mcpBadge: {
          serverLabel: mcp.server_label,
          toolName: `${toolsList.length} tools ready`,
          status: 'completed',
        },
      })
    );
  });

  // 4. Initial realistic user turn (with MCP or search if enabled)
  const initialTurn = buildActionEvents(config, 'user_turn', cursor);
  events.push(...initialTurn);

  return { events, conversationId };
}

export function appendSimulatorAction(
  config: StudioConfig,
  existingEvents: SimulatedEvent[],
  conversationId: string,
  action: SimulatorAction
): SimulatedEvent[] {
  const last = existingEvents[existingEvents.length - 1];
  const cursor: TraceCursor = {
    index: last ? last.index : 0,
    timeMs: last ? last.timestampMs : 0,
    turnSeq: existingEvents.filter((e) => e.type === 'response.done').length + 1,
    conversationId,
  };
  return buildActionEvents(config, action, cursor);
}

function buildActionEvents(
  config: StudioConfig,
  action: SimulatorAction,
  cursor: TraceCursor
): SimulatedEvent[] {
  const events: SimulatedEvent[] = [];
  const isInputBinary = config.audio.input.transport === 'binary';
  const isOutputBinary = config.audio.output.transport === 'binary';
  const isManualVad = config.turnDetection.mode === 'manual';
  const hasTranscription = config.audio.input.transcription.enabled;
  const enabledMcps = config.tools.filter((t): t is McpToolConfig => t.enabled && t.type === 'mcp');
  const hasWebSearch = config.tools.some((t) => t.enabled && t.type === 'web_search');
  const hasXSearch = config.tools.some((t) => t.enabled && t.type === 'x_search');
  const voice = getActiveVoice(config);
  const turnItemId = `item_u_${cursor.index + 1}`;
  const respId = `resp_${cursor.index + 1}`;

  if (action === 'force_message') {
    const fmPayload = buildForceMessageEvent(config);
    events.push(
      nextEvent(cursor, 24, {
        direction: 'client',
        type: 'conversation.item.create',
        category: 'control',
        summary: `Dispatch force_message (interruptible=${config.forceMessage.interruptible}) — NO response.create needed`,
        payload: {
          ...fmPayload,
          _protocol_note: 'SpaceXSI extension: force_message IS the turn. Do NOT send response.create.',
        },
      })
    );
    events.push(
      nextEvent(cursor, 62, {
        direction: 'server',
        type: 'response.created',
        category: 'control',
        summary: 'Server initiates deterministic force_message synthesis directly',
        payload: {
          type: 'response.created',
          response: { id: respId, status: 'in_progress', modal: 'force_message', interruptible: config.forceMessage.interruptible },
        },
      })
    );
    events.push(
      nextEvent(cursor, 95, {
        direction: 'server',
        type: isOutputBinary ? 'ws.binary_frame (audio)' : 'response.output_audio.delta',
        category: 'audio',
        isBinary: isOutputBinary,
        binaryBytes: isOutputBinary ? 1920 : undefined,
        summary: isOutputBinary
          ? `Binary ${config.audio.output.codec} frame (${config.audio.output.codec === 'audio/opus' ? `${config.audio.output.ptime_ms}ms ptime` : `${config.audio.output.rate}Hz`})`
          : `Synthesizing force_message audio chunk (${config.audio.output.codec}, ${config.audio.output.speed}x)`,
        payload: isOutputBinary
          ? { binary_frame: true, codec: config.audio.output.codec, bytes: 1920, speed: config.audio.output.speed }
          : { type: 'response.output_audio.delta', response_id: respId, delta: '<base64_audio_chunk_1920B>' },
      })
    );
    events.push(
      nextEvent(cursor, 180, {
        direction: 'server',
        type: 'response.output_audio_transcript.done',
        category: 'transcript',
        summary: `Assistant spoke force_message (${voice})`,
        payload: {
          type: 'response.output_audio_transcript.done',
          response_id: respId,
          transcript: config.forceMessage.text,
        },
        captionUpdate: {
          role: 'assistant',
          text: config.forceMessage.text,
          final: true,
          itemId: respId,
        },
      })
    );
    events.push(
      nextEvent(cursor, 28, {
        direction: 'server',
        type: 'response.done',
        category: 'control',
        summary: 'force_message turn completed',
        payload: { type: 'response.done', response: { id: respId, status: 'completed' } },
      })
    );
    return events;
  }

  if (action === 'idle_timeout') {
    const timeoutMs = config.turnDetection.idle_timeout_ms ?? 8000;
    events.push(
      nextEvent(cursor, timeoutMs, {
        direction: 'server',
        type: 'input_audio_buffer.timeout_triggered',
        category: 'control',
        summary: `Server VAD idle timeout triggered after ${timeoutMs}ms of caller silence`,
        payload: {
          type: 'input_audio_buffer.timeout_triggered',
          audio_start_ms: cursor.timeMs - timeoutMs,
          audio_end_ms: cursor.timeMs,
          idle_timeout_ms: timeoutMs,
        },
      })
    );
    const overrideEv = buildResponseOverrideEvent(config);
    events.push(
      nextEvent(cursor, 30, {
        direction: 'client',
        type: 'response.create',
        category: 'control',
        summary: 'Send per-response instructions override to gently re-engage caller',
        payload: overrideEv,
      })
    );
    events.push(
      nextEvent(cursor, 165, {
        direction: 'server',
        type: 'response.output_audio_transcript.done',
        category: 'transcript',
        summary: 'Assistant delivered idle check-in using per-response instructions',
        payload: {
          type: 'response.output_audio_transcript.done',
          response_id: respId,
          transcript: 'Still there? Take your time — let me know whenever you are ready to continue.',
        },
        captionUpdate: {
          role: 'assistant',
          text: 'Still there? Take your time — let me know whenever you are ready to continue.',
          final: true,
          itemId: respId,
        },
      })
    );
    events.push(
      nextEvent(cursor, 25, {
        direction: 'server',
        type: 'response.done',
        category: 'control',
        summary: 'Idle recovery turn finished',
        payload: { type: 'response.done', response: { id: respId, status: 'completed' } },
      })
    );
    return events;
  }

  if (action === 'resumption_reconnect') {
    const resumedUrl = getRealtimeWsUrl(config, cursor.conversationId);
    events.push(
      nextEvent(cursor, 120, {
        direction: 'server',
        type: 'ws.close',
        category: 'session',
        summary: 'Simulated transient mobile network drop (code 1006)',
        payload: { code: 1006, reason: 'network_switch_lte_to_wifi', cached_window_minutes: 30 },
      })
    );
    events.push(
      nextEvent(cursor, 340, {
        direction: 'client',
        type: 'ws.connect',
        category: 'session',
        summary: config.resumption.enabled
          ? `Reconnect with ?conversation_id=${cursor.conversationId} (30m server cache)`
          : 'Reconnect requested, but resumption.enabled is false — fresh session started!',
        payload: {
          url: resumedUrl,
          subprotocols: ['xai-client-secret.<EPHEMERAL_TOKEN>'],
          resumption_enabled: config.resumption.enabled,
        },
        captionUpdate: {
          role: 'system',
          text: config.resumption.enabled
            ? `Resumed conversation ${cursor.conversationId} seamlessly (prior turns preserved).`
            : 'resumption.enabled is false: server started a blank conversation.',
          final: true,
        },
      })
    );
    events.push(
      nextEvent(cursor, 72, {
        direction: 'server',
        type: 'session.created',
        category: 'session',
        summary: config.resumption.enabled
          ? `Resumed conversation ${cursor.conversationId} (history restored)`
          : 'Created fresh session (no prior context restored)',
        payload: {
          type: 'session.created',
          resumed: config.resumption.enabled,
          session: {
            id: 'sess_sim_grok_resumed_02',
            conversation_id: config.resumption.enabled ? cursor.conversationId : 'conv_sim_grok3_fresh_new',
            resumption: { enabled: config.resumption.enabled },
          },
        },
      })
    );
    return events;
  }

  if (action === 'parallel_functions') {
    const customFns = config.tools.filter((t): t is FunctionToolConfig => t.enabled && t.type === 'function');
    const fn1 = customFns[0]?.name || 'verify_caller_identity';
    const fn2 = customFns[1]?.name || 'open_file_in_ide';
    const callId1 = `call_${cursor.index + 1}_a`;
    const callId2 = `call_${cursor.index + 1}_b`;

    events.push(
      nextEvent(cursor, 64, {
        direction: 'server',
        type: 'response.function_call_arguments.done',
        category: 'tools',
        summary: `Parallel tool call #1: ${fn1}`,
        payload: {
          type: 'response.function_call_arguments.done',
          call_id: callId1,
          name: fn1,
          arguments: JSON.stringify({ path: 'src/realtime/client.ts', line: 42 }),
        },
      })
    );
    events.push(
      nextEvent(cursor, 18, {
        direction: 'server',
        type: 'response.function_call_arguments.done',
        category: 'tools',
        summary: `Parallel tool call #2: ${fn2}`,
        payload: {
          type: 'response.function_call_arguments.done',
          call_id: callId2,
          name: fn2,
          arguments: JSON.stringify({ account_last4: '4242', postal_code: '94107' }),
        },
      })
    );
    events.push(
      nextEvent(cursor, 110, {
        direction: 'client',
        type: 'conversation.item.create',
        category: 'tools',
        summary: `Submit function_call_output #1 (${callId1}) — batching before response.create`,
        payload: {
          type: 'conversation.item.create',
          item: {
            type: 'function_call_output',
            call_id: callId1,
            output: JSON.stringify({ ok: true, focused: 'src/realtime/client.ts:42' }),
          },
        },
      })
    );
    events.push(
      nextEvent(cursor, 24, {
        direction: 'client',
        type: 'conversation.item.create',
        category: 'tools',
        summary: `Submit function_call_output #2 (${callId2}) — awaiting playback drain`,
        payload: {
          type: 'conversation.item.create',
          item: {
            type: 'function_call_output',
            call_id: callId2,
            output: JSON.stringify({ ok: true, verified: true }),
          },
        },
      })
    );
    events.push(
      nextEvent(cursor, 42, {
        direction: 'client',
        type: 'response.create',
        category: 'control',
        summary: 'Emit SINGLE response.create after all parallel outputs & audio playback drain (prevents overlap)',
        payload: {
          type: 'response.create',
          _best_practice: 'Resolve all function_call_output items and wait for active playback queue to drain before sending one response.create.',
        },
      })
    );
    events.push(
      nextEvent(cursor, 185, {
        direction: 'server',
        type: 'response.output_audio_transcript.done',
        category: 'transcript',
        summary: 'Assistant synthesized unified answer from both parallel tool results',
        payload: {
          type: 'response.output_audio_transcript.done',
          response_id: respId,
          transcript: `Both ${fn1} and ${fn2} succeeded cleanly. I have focused the file and verified the record without audio overlap.`,
        },
        captionUpdate: {
          role: 'assistant',
          text: `Both ${fn1} and ${fn2} succeeded cleanly. I have focused the file and verified the record without audio overlap.`,
          final: true,
          itemId: respId,
        },
      })
    );
    events.push(
      nextEvent(cursor, 22, {
        direction: 'server',
        type: 'response.done',
        category: 'control',
        summary: 'Parallel function turn completed',
        payload: { type: 'response.done', response: { id: respId, status: 'completed' } },
      })
    );
    return events;
  }

  if (action === 'mcp_call') {
    const targetMcp = enabledMcps[0];
    const serverLabel = targetMcp?.server_label || 'deepwiki';
    const toolName = targetMcp?.allowed_tools[0] || 'ask_question';
    const mcpItemId = `mcp_call_${cursor.index + 1}`;

    events.push(
      nextEvent(cursor, 45, {
        direction: 'server',
        type: 'response.mcp_call.in_progress',
        category: 'mcp',
        summary: `Grok invoking Remote MCP ${serverLabel}.${toolName}() server-side`,
        payload: {
          type: 'response.mcp_call.in_progress',
          item_id: mcpItemId,
          server_label: serverLabel,
          name: toolName,
          arguments: JSON.stringify({ repoName: 'xai-org/grok-voice-examples', question: 'How does binary Opus transport work?' }),
        },
        mcpBadge: {
          serverLabel,
          toolName,
          status: 'calling',
        },
      })
    );
    events.push(
      nextEvent(cursor, 310, {
        direction: 'server',
        type: 'response.mcp_call.completed',
        category: 'mcp',
        summary: `Remote MCP ${serverLabel}.${toolName}() returned structured context in 310ms`,
        payload: {
          type: 'response.mcp_call.completed',
          item_id: mcpItemId,
          server_label: serverLabel,
          name: toolName,
          output: JSON.stringify({
            summary: 'Binary Opus runs at fixed 24kHz with configurable 10ms or 20ms output ptime_ms.',
            source: targetMcp?.server_url || 'https://mcp.deepwiki.com/mcp',
          }),
        },
        mcpBadge: {
          serverLabel,
          toolName,
          status: 'completed',
        },
      })
    );
    events.push(
      nextEvent(cursor, 140, {
        direction: 'server',
        type: 'response.output_audio_transcript.done',
        category: 'transcript',
        summary: `Assistant spoke grounded Remote MCP answer (${voice})`,
        payload: {
          type: 'response.output_audio_transcript.done',
          response_id: respId,
          transcript: `According to ${serverLabel}, binary Opus uses a fixed 24 kilohertz sample rate with either 10 or 20 millisecond output framing.`,
        },
        captionUpdate: {
          role: 'assistant',
          text: `According to ${serverLabel}, binary Opus uses a fixed 24 kilohertz sample rate with either 10 or 20 millisecond output framing.`,
          final: true,
          itemId: respId,
        },
      })
    );
    events.push(
      nextEvent(cursor, 24, {
        direction: 'server',
        type: 'response.done',
        category: 'control',
        summary: 'Remote MCP turn completed',
        payload: { type: 'response.done', response: { id: respId, status: 'completed' } },
      })
    );
    return events;
  }

  // Default: user_turn
  const isTurkish = config.audio.input.transcription.language_hint === 'tr';
  const userPromptPartial = isTurkish
    ? 'Sipariş numaramın güncel durumunu kontrol edebilir...'
    : enabledMcps.length > 0
      ? 'Can you check the latest architecture docs via...'
      : hasXSearch || hasWebSearch
        ? 'Give me a quick briefing on the latest Grok Voice...'
        : 'Can you verify my account and summarize the compliance...';

  const userPromptFinal = isTurkish
    ? 'Sipariş numaramın güncel durumunu kontrol edebilir misiniz?'
    : enabledMcps.length > 0
      ? `Can you check the latest architecture docs via ${enabledMcps[0].server_label}?`
      : hasXSearch || hasWebSearch
        ? 'Give me a quick briefing on the latest Grok Voice 3.0 release.'
        : 'Can you verify my account and summarize the compliance policy?';

  events.push(
    nextEvent(cursor, 80, {
      direction: 'client',
      type: isInputBinary ? 'ws.binary_frame (input_audio)' : 'input_audio_buffer.append',
      category: 'audio',
      isBinary: isInputBinary,
      binaryBytes: isInputBinary ? 1280 : undefined,
      summary: isInputBinary
        ? `Stream raw ${config.audio.input.codec} binary audio frame (1280 B)`
        : `Append base64 ${config.audio.input.codec} chunk (${config.audio.input.codec === 'audio/pcm' ? `${config.audio.input.rate}Hz` : config.audio.input.codec === 'audio/opus' ? '24000Hz' : '8000Hz'})`,
      payload: isInputBinary
        ? { binary_frame: true, codec: config.audio.input.codec, bytes: 1280, note: 'Input dual-accepts binary or JSON frames' }
        : { type: 'input_audio_buffer.append', audio: '<base64_encoded_audio_chunk>' },
    })
  );

  if (!isManualVad) {
    events.push(
      nextEvent(cursor, 42, {
        direction: 'server',
        type: 'input_audio_buffer.speech_started',
        category: 'audio',
        summary: 'Server VAD detected caller speech start',
        payload: { type: 'input_audio_buffer.speech_started', item_id: turnItemId, audio_start_ms: cursor.timeMs },
      })
    );
  }

  if (hasTranscription) {
    events.push(
      nextEvent(cursor, 190, {
        direction: 'server',
        type: 'conversation.item.input_audio_transcription.updated',
        category: 'transcript',
        summary: `Live caption (grok-transcribe${config.audio.input.transcription.language_hint ? `, ${config.audio.input.transcription.language_hint}` : ''}): "${userPromptPartial}"`,
        payload: {
          type: 'conversation.item.input_audio_transcription.updated',
          item_id: turnItemId,
          model: 'grok-transcribe',
          transcript: userPromptPartial,
        },
        captionUpdate: {
          role: 'user',
          text: userPromptPartial,
          final: false,
          itemId: turnItemId,
        },
      })
    );
  }

  if (isManualVad) {
    events.push(
      nextEvent(cursor, 210, {
        direction: 'client',
        type: 'input_audio_buffer.commit',
        category: 'control',
        summary: 'Manual turn mode (turn_detection: null) — commit audio buffer',
        payload: { type: 'input_audio_buffer.commit' },
      })
    );
    events.push(
      nextEvent(cursor, 12, {
        direction: 'client',
        type: 'response.create',
        category: 'control',
        summary: 'Trigger assistant response manually',
        payload: { type: 'response.create' },
      })
    );
  } else {
    events.push(
      nextEvent(cursor, 220, {
        direction: 'server',
        type: 'input_audio_buffer.speech_stopped',
        category: 'audio',
        summary: 'Server VAD detected end of caller speech',
        payload: { type: 'input_audio_buffer.speech_stopped', item_id: turnItemId, audio_end_ms: cursor.timeMs },
      })
    );
  }

  if (hasTranscription) {
    events.push(
      nextEvent(cursor, 58, {
        direction: 'server',
        type: 'conversation.item.input_audio_transcription.completed',
        category: 'transcript',
        summary: `Final user transcript: "${userPromptFinal}"`,
        payload: {
          type: 'conversation.item.input_audio_transcription.completed',
          item_id: turnItemId,
          model: 'grok-transcribe',
          transcript: userPromptFinal,
        },
        captionUpdate: {
          role: 'user',
          text: userPromptFinal,
          final: true,
          itemId: turnItemId,
        },
      })
    );
  }

  // Server-side tool invocation matching active config
  if (enabledMcps.length > 0) {
    const mcp = enabledMcps[0];
    const toolName = mcp.allowed_tools[0] || 'ask_question';
    events.push(
      nextEvent(cursor, 70, {
        direction: 'server',
        type: 'response.mcp_call.in_progress',
        category: 'mcp',
        summary: `Executing Remote MCP ${mcp.server_label}.${toolName}()`,
        payload: {
          type: 'response.mcp_call.in_progress',
          server_label: mcp.server_label,
          name: toolName,
          arguments: JSON.stringify({ query: userPromptFinal }),
        },
        mcpBadge: {
          serverLabel: mcp.server_label,
          toolName,
          status: 'calling',
        },
      })
    );
    events.push(
      nextEvent(cursor, 260, {
        direction: 'server',
        type: 'response.mcp_call.completed',
        category: 'mcp',
        summary: `Remote MCP ${mcp.server_label}.${toolName}() completed`,
        payload: {
          type: 'response.mcp_call.completed',
          server_label: mcp.server_label,
          name: toolName,
          output: JSON.stringify({ status: 'ok', result: 'Simulated state from Remote MCP server.' }),
        },
        mcpBadge: {
          serverLabel: mcp.server_label,
          toolName,
          status: 'completed',
        },
      })
    );
  } else if (hasXSearch || hasWebSearch) {
    const searchType = hasXSearch ? 'x_search' : 'web_search';
    events.push(
      nextEvent(cursor, 195, {
        direction: 'server',
        type: `response.${searchType}_call.completed`,
        category: 'tools',
        summary: `Server executed ${searchType} with configured filters`,
        payload: {
          type: `response.${searchType}_call.completed`,
          tool: searchType,
          matches: 4,
        },
      })
    );
  }

  // Assistant audio + transcript
  const assistantReply = isTurkish
    ? 'Siparişiniz kargoya verildi ve yarın İstanbul dağıtım merkezine ulaşacak. Başka bir konuda yardımcı olabilir miyim?'
    : enabledMcps.length > 0
      ? `I checked ${enabledMcps[0].server_label} directly. The realtime pipeline uses ephemeral browser subprotocols and server-side MCP execution with zero client hop.`
      : hasXSearch || hasWebSearch
        ? 'Grok Voice 3.0 brings twenty-eight built-in voices, binary Opus framing, live grok-transcribe captions, and native Remote MCP support.'
        : 'Your compliance policy requires last-four verification before account changes. Go ahead with your last four digits whenever you are ready.';

  events.push(
    nextEvent(cursor, 115, {
      direction: 'server',
      type: isOutputBinary ? 'ws.binary_frame (output_audio)' : 'response.output_audio.delta',
      category: 'audio',
      isBinary: isOutputBinary,
      binaryBytes: isOutputBinary ? 2400 : undefined,
      summary: isOutputBinary
        ? `Stream binary ${config.audio.output.codec} frame (${config.audio.output.codec === 'audio/opus' ? `${config.audio.output.ptime_ms}ms ptime` : `${config.audio.output.rate}Hz`}, ${config.audio.output.speed}x)`
        : `Stream base64 ${config.audio.output.codec} output delta (${config.audio.output.speed}x speed)`,
      payload: isOutputBinary
        ? { binary_frame: true, codec: config.audio.output.codec, bytes: 2400, speed: config.audio.output.speed }
        : { type: 'response.output_audio.delta', response_id: respId, delta: '<base64_output_audio_delta>' },
    })
  );

  events.push(
    nextEvent(cursor, 165, {
      direction: 'server',
      type: 'response.output_audio_transcript.done',
      category: 'transcript',
      summary: `Assistant (${voice}): "${assistantReply.slice(0, 74)}${assistantReply.length > 74 ? '...' : ''}"`,
      payload: {
        type: 'response.output_audio_transcript.done',
        response_id: respId,
        voice,
        transcript: assistantReply,
      },
      captionUpdate: {
        role: 'assistant',
        text: assistantReply,
        final: true,
        itemId: respId,
      },
    })
  );

  events.push(
    nextEvent(cursor, 24, {
      direction: 'server',
      type: 'response.done',
      category: 'control',
      summary: 'Turn completed cleanly',
      payload: {
        type: 'response.done',
        response: {
          id: respId,
          status: 'completed',
          usage: { audio_input_seconds: 3.2, audio_output_seconds: 5.4 },
        },
      },
    })
  );

  return events;
}
