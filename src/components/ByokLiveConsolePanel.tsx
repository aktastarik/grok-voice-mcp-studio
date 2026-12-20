import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Mic,
  MicOff,
  Plug,
  PlugZap,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import type { StudioConfig } from '../types/grok';
import {
  buildForceMessageEvent,
  buildResponseOverrideEvent,
  buildSessionUpdateEvent,
  getRealtimeWsUrl,
} from '../lib/schema';
import {
  clampEphemeralTokenTtl,
  classifyRealtimeServerError,
  classifyWebSocketClose,
  maskSensitiveText,
  mintEphemeralToken,
  redactSensitivePayload,
  shouldAutoRetryLiveError,
  type LiveConnectionStatus,
  type LiveSessionError,
} from '../lib/liveSession';
import { JsonViewer } from './JsonViewer';

interface ByokLiveConsolePanelProps {
  config: StudioConfig;
  onNotify: (message: string) => void;
}

interface LiveLogEntry {
  id: string;
  time: string;
  direction: 'client' | 'server' | 'system';
  type: string;
  summary: string;
  payload?: unknown;
}

function nowClock(): string {
  return new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function float32ToPcm16(input: Float32Array): Int16Array {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[i]));
    output[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return output;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function ByokLiveConsolePanel({ config, onNotify }: ByokLiveConsolePanelProps) {
  const [authMode, setAuthMode] = useState<'token_server' | 'direct_token'>('token_server');
  const [tokenServerUrl, setTokenServerUrl] = useState('http://localhost:8787/session');
  const [ephemeralToken, setEphemeralToken] = useState('');
  const [status, setStatus] = useState<LiveConnectionStatus>('disconnected');
  const [lastError, setLastError] = useState<LiveSessionError | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState('Hello Grok! Give me a two-sentence summary of your active tools.');
  const [micActive, setMicActive] = useState(false);
  const [audioPlaybackEnabled, setAudioPlaybackEnabled] = useState(true);
  const [logs, setLogs] = useState<LiveLogEntry[]>([]);
  const [expandedLogIds, setExpandedLogIds] = useState<Set<string>>(() => new Set());

  const wsRef = useRef<WebSocket | null>(null);
  const wsHadErrorRef = useRef(false);
  const manualCloseRef = useRef(false);
  const seqRef = useRef(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef(0);
  const configRef = useRef(config);
  configRef.current = config;

  const appendLog = (direction: LiveLogEntry['direction'], type: string, summary: string, payload?: unknown) => {
    seqRef.current += 1;
    const entry: LiveLogEntry = {
      id: `live_${seqRef.current}`,
      time: nowClock(),
      direction,
      type,
      summary: maskSensitiveText(summary),
      payload: payload !== undefined ? redactSensitivePayload(payload) : undefined,
    };
    setLogs((prev) => [...prev.slice(-149), entry]);
  };

  const stopMic = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    setMicActive(false);
  };

  const closeActiveSocket = (reason: string) => {
    const active = wsRef.current;
    wsRef.current = null;
    if (active) {
      manualCloseRef.current = true;
      active.onopen = null;
      active.onmessage = null;
      active.onerror = null;
      active.onclose = null;
      active.close(1000, reason);
    }
  };

  const disconnect = () => {
    stopMic();
    closeActiveSocket('User disconnected');
    if (playCtxRef.current) {
      playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
      nextPlayTimeRef.current = 0;
    }
    setLastError(null);
    setStatus('disconnected');
  };

  // Clear stale live conversation_id if user switches target host or model while disconnected
  useEffect(() => {
    if (status !== 'connected' && status !== 'connecting') {
      setConversationId(null);
    }
  }, [config.apiHost, config.model, status]);

  useEffect(() => {
    return () => {
      stopMic();
      closeActiveSocket('Component unmount');
      playCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const playPcm16Bytes = (rawBytes: Uint8Array) => {
    if (!audioPlaybackEnabled || configRef.current.audio.output.codec !== 'audio/pcm') return;
    if (rawBytes.byteLength < 2) return;
    try {
      const rate = configRef.current.audio.output.rate;
      if (!playCtxRef.current) {
        playCtxRef.current = new AudioContext({ sampleRate: rate });
        nextPlayTimeRef.current = playCtxRef.current.currentTime;
      }
      const ctx = playCtxRef.current;
      const int16 = new Int16Array(rawBytes.buffer, rawBytes.byteOffset, Math.floor(rawBytes.byteLength / 2));
      const audioBuf = ctx.createBuffer(1, int16.length, rate);
      const channel = audioBuf.getChannelData(0);
      for (let i = 0; i < int16.length; i += 1) {
        channel[i] = int16[i] / 0x8000;
      }
      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(ctx.destination);
      const startAt = Math.max(ctx.currentTime, nextPlayTimeRef.current);
      src.start(startAt);
      nextPlayTimeRef.current = startAt + audioBuf.duration;
    } catch {
      // Ignore Web Audio autoplay restrictions until user gesture
    }
  };

  const sendJson = (
    payload: Record<string, unknown>,
    summary: string,
    logPayload: Record<string, unknown> = payload
  ) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      onNotify('Connect to Grok Realtime WebSocket first.');
      return;
    }
    wsRef.current.send(JSON.stringify(payload));
    appendLog('client', String(payload.type ?? 'json'), summary, logPayload);
  };

  const connect = async (resumePrevious = false) => {
    disconnect();
    setLastError(null);
    let token = ephemeralToken.trim();

    if (authMode === 'token_server') {
      const ttlSeconds = clampEphemeralTokenTtl(config.ephemeralTokenTtlSeconds);
      setStatus('minting');
      appendLog(
        'system',
        'token.mint',
        `Requesting ephemeral token via POST ${tokenServerUrl} (apiHost=${config.apiHost}, ttl=${ttlSeconds}s)`,
        {
          endpoint: tokenServerUrl,
          body: {
            apiHost: config.apiHost,
            expires_after: { seconds: ttlSeconds },
          },
        }
      );

      // Single attempt only — never auto-retry permanent HTTP 403/401 or billing failures.
      const mintResult = await mintEphemeralToken({
        tokenServerUrl,
        config,
      });

      if (!mintResult.ok) {
        const mintError = mintResult.error;
        setStatus('error');
        setLastError(mintError);
        appendLog(
          'system',
          'token.error',
          `${mintError.title}: ${mintError.message}${mintError.detail ? ` (${mintError.detail})` : ''}`,
          {
            category: mintError.category,
            httpStatus: mintError.httpStatus,
            retryable: mintError.retryable,
            autoRetryAllowed: shouldAutoRetryLiveError(mintError),
            detail: mintError.detail,
          }
        );
        onNotify(`${mintError.title}: ${mintError.message}`);
        return;
      }

      token = mintResult.token;
      appendLog('system', 'token.ready', 'Ephemeral client secret minted (kept in memory only)');
    } else if (!token) {
      onNotify('Paste an ephemeral client secret token first (from POST /v1/realtime/client_secrets).');
      return;
    }

    const resumeId = resumePrevious && config.resumption.enabled && conversationId ? conversationId : undefined;
    const wsUrl = getRealtimeWsUrl(config, resumeId);
    setStatus('connecting');
    wsHadErrorRef.current = false;
    manualCloseRef.current = false;
    appendLog('client', 'ws.connect', `Opening ${wsUrl} with subprotocol xai-client-secret.<REDACTED>`);

    try {
      const ws = new WebSocket(wsUrl, [`xai-client-secret.${token}`]);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        setStatus('connected');
        setLastError(null);
        appendLog('system', 'ws.open', 'WebSocket connected — awaiting session.created');
      };

      ws.onmessage = (event) => {
        if (wsRef.current !== ws) return;
        if (event.data instanceof ArrayBuffer) {
          const bytes = new Uint8Array(event.data);
          playPcm16Bytes(bytes);
          appendLog('server', 'ws.binary_frame', `Received binary audio frame (${bytes.byteLength} bytes)`);
          return;
        }
        try {
          const parsed = JSON.parse(String(event.data)) as Record<string, unknown>;
          const evType = String(parsed.type ?? 'unknown');

          if (evType === 'session.created') {
            const sessionObj = parsed.session as Record<string, unknown> | undefined;
            const cid = typeof sessionObj?.conversation_id === 'string' ? sessionObj.conversation_id : null;
            if (cid) setConversationId(cid);
            appendLog('server', evType, `Session created${cid ? ` (live conversation_id=${cid})` : ''}`, parsed);
            const wireUpdatePayload = buildSessionUpdateEvent(configRef.current, { sanitize: false });
            const logUpdatePayload = buildSessionUpdateEvent(configRef.current, { sanitize: true });
            ws.send(JSON.stringify(wireUpdatePayload));
            appendLog(
              'client',
              'session.update',
              'Auto-sent current Studio session.update payload (secrets redacted in log)',
              logUpdatePayload
            );
            return;
          }

          if (evType === 'error') {
            const serverErr = classifyRealtimeServerError(parsed);
            setLastError(serverErr);
            appendLog('server', evType, `${serverErr.title}: ${serverErr.detail ?? serverErr.message}`, parsed);
            onNotify(`${serverErr.title}: ${serverErr.message}`);
            return;
          }

          if (evType === 'response.output_audio.delta' && typeof parsed.delta === 'string') {
            const raw = base64ToBytes(parsed.delta);
            playPcm16Bytes(raw);
            appendLog('server', evType, `Audio delta (${raw.byteLength} bytes decoded)`);
            return;
          }

          const transcript = typeof parsed.transcript === 'string' ? parsed.transcript : null;
          const summary = transcript ? `Transcript: "${transcript}"` : `Received ${evType}`;
          appendLog('server', evType, summary, parsed);
        } catch {
          appendLog('server', 'ws.text', String(event.data).slice(0, 200));
        }
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        wsHadErrorRef.current = true;
        setStatus('error');
        const wsErr = classifyWebSocketClose(1006, 'WebSocket transport or handshake error', true);
        if (wsErr) setLastError(wsErr);
        appendLog('system', 'ws.error', 'WebSocket error — check ephemeral token TTL, API host, or network policy.');
      };

      ws.onclose = (closeEv) => {
        if (wsRef.current !== ws) return;
        wsRef.current = null;
        stopMic();

        if (manualCloseRef.current) {
          manualCloseRef.current = false;
          setStatus('disconnected');
          setLastError(null);
          appendLog('system', 'ws.close', `Socket closed cleanly (code ${closeEv.code})`);
          return;
        }

        const closeError = classifyWebSocketClose(closeEv.code, closeEv.reason ?? '', wsHadErrorRef.current);
        wsHadErrorRef.current = false;

        if (closeError) {
          setStatus('error');
          setLastError(closeError);
          appendLog(
            'system',
            'ws.close',
            `Socket closed with error (code ${closeEv.code}${closeError.detail ? `: ${closeError.detail}` : ''})`,
            {
              category: closeError.category,
              wsCloseCode: closeEv.code,
              retryable: closeError.retryable,
              autoRetryAllowed: shouldAutoRetryLiveError(closeError),
              detail: closeError.detail,
            }
          );
          onNotify(`${closeError.title}: ${closeError.message}`);
        } else {
          setStatus('disconnected');
          setLastError(null);
          appendLog('system', 'ws.close', `Socket closed (code ${closeEv.code})`);
        }
      };
    } catch (err) {
      const initErr: LiveSessionError = {
        category: 'ws_network_or_close',
        title: 'WebSocket Initialization Failed',
        message: 'Could not open the Realtime WebSocket connection.',
        guidance: 'Verify the API host URL and ephemeral token format.',
        detail: maskSensitiveText(err instanceof Error ? err.message : String(err)),
        retryable: false,
        autoRetryAllowed: false,
      };
      setStatus('error');
      setLastError(initErr);
      appendLog('system', 'ws.exception', `WebSocket initialization failed: ${initErr.detail ?? ''}`);
      onNotify(`${initErr.title}: ${initErr.message}`);
    }
  };

  const toggleMic = async () => {
    if (micActive) {
      stopMic();
      appendLog('system', 'mic.stopped', 'Microphone capture stopped');
      return;
    }
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      onNotify('Connect the live WebSocket before enabling the microphone.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rate = config.audio.input.codec === 'audio/pcm' ? config.audio.input.rate : 24000;
      const ctx = new AudioContext({ sampleRate: rate });
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (audioEv) => {
        const ws = wsRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        const pcm16 = float32ToPcm16(audioEv.inputBuffer.getChannelData(0));
        const bytes = new Uint8Array(pcm16.buffer);
        if (configRef.current.audio.input.transport === 'binary') {
          ws.send(bytes);
        } else {
          ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: bytesToBase64(bytes) }));
        }
      };

      source.connect(processor);
      processor.connect(ctx.destination);
      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      setMicActive(true);
      appendLog(
        'system',
        'mic.started',
        `Streaming PCM16 (${rate}Hz) via ${config.audio.input.transport} transport`
      );
    } catch (err) {
      onNotify('Microphone permission denied or unavailable.');
      appendLog('system', 'mic.error', `Microphone error: ${String(err)}`);
    }
  };

  const handleSendTextTurn = () => {
    const text = textDraft.trim();
    if (!text) return;
    sendJson(
      {
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [{ type: 'input_text', text }],
        },
      },
      `Sent user text turn: "${text.slice(0, 64)}"`
    );
    sendJson({ type: 'response.create' }, 'Requested assistant response');
  };

  const handleSendForceMessage = () => {
    const payload = buildForceMessageEvent(config);
    sendJson(payload, 'Dispatched SpaceXSI force_message (no response.create)');
  };

  const handleSendOverride = () => {
    const payload = buildResponseOverrideEvent(config);
    sendJson(payload, 'Sent per-response instructions override');
  };

  const handleResendSessionUpdate = () => {
    const wirePayload = buildSessionUpdateEvent(config, { sanitize: false });
    const logPayload = buildSessionUpdateEvent(config, { sanitize: true });
    sendJson(wirePayload, 'Sent updated session.update payload (secrets redacted in log)', logPayload);
  };

  const toggleExpand = (id: string) => {
    setExpandedLogIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isConnected = status === 'connected';

  return (
    <div className="space-y-4">
      {/* Security Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-900 dark:text-emerald-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
        <div>
          <p className="font-semibold">Zero-Persistence BYOK Live WebSocket Console</p>
          <p className="mt-0.5 opacity-90">
            Never paste raw <code className="font-mono">XAI_API_KEY</code> values into browser code. Mint a short-lived
            ephemeral token via <code className="font-mono">examples/token-server.mjs</code> (default{' '}
            <code className="font-mono">http://localhost:8787/session</code>) or paste a{' '}
            <code className="font-mono">POST /v1/realtime/client_secrets</code> token below. Tokens stay in memory only,
            are redacted from logs, and are never persisted to localStorage, sessionStorage, exports, or URLs.
          </p>
        </div>
      </div>

      {/* Connection Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Radio className={`h-4 w-4 ${isConnected ? 'text-emerald-500 animate-pulse' : 'text-cyan-500'}`} />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Live Realtime Connection</h2>
            <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-700 dark:text-cyan-300">
              BYOK Live Mode • Real Network
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                status === 'connected'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : status === 'error'
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : status === 'connecting' || status === 'minting'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {status}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>{getRealtimeWsUrl(config)}</span>
            {conversationId && (
              <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                live-conv:{conversationId}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setAuthMode('token_server');
              setLastError(null);
            }}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              authMode === 'token_server'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Local Token Server (Recommended)
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('direct_token');
              setLastError(null);
            }}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              authMode === 'direct_token'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Direct Ephemeral Client Secret
          </button>
        </div>

        {authMode === 'token_server' ? (
          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              Token Mint Endpoint (sends <code className="font-mono">apiHost: {config.apiHost}</code> &amp;{' '}
              <code className="font-mono">expires_after: {clampEphemeralTokenTtl(config.ephemeralTokenTtlSeconds)}s</code>)
            </label>
            <input
              type="url"
              value={tokenServerUrl}
              onChange={(e) => setTokenServerUrl(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        ) : (
          <div className="space-y-1.5">
            <label className="flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              <KeyRound className="h-3 w-3" />
              Ephemeral Token (<code className="font-mono">client_secret.value</code>, max 3600s TTL)
            </label>
            <input
              type="password"
              value={ephemeralToken}
              onChange={(e) => setEphemeralToken(e.target.value)}
              placeholder="Paste short-lived token (never stored)..."
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        )}

        {lastError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-900 dark:text-rose-200 space-y-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                <span>{lastError.title}</span>
              </div>
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium">
                {!lastError.retryable ? 'Permanent • Auto-retry off' : 'Manual retry only'}
              </span>
            </div>
            <p className="opacity-95">{lastError.message}</p>
            <p className="text-[11px] opacity-85">{lastError.guidance}</p>
            {lastError.detail && (
              <p className="rounded bg-black/5 dark:bg-black/30 px-2 py-1 font-mono text-[11px] break-all">
                {lastError.detail}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {!isConnected ? (
            <button
              type="button"
              onClick={() => connect(false)}
              disabled={status === 'connecting' || status === 'minting'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50 transition"
            >
              <PlugZap className="h-3.5 w-3.5" />
              {status === 'minting' ? 'Minting Token...' : status === 'connecting' ? 'Connecting...' : 'Connect Live Session'}
            </button>
          ) : (
            <button
              type="button"
              onClick={disconnect}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition"
            >
              <Plug className="h-3.5 w-3.5" />
              Disconnect
            </button>
          )}

          {conversationId && config.resumption.enabled && (
            <button
              type="button"
              onClick={() => connect(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Resume ({conversationId.slice(0, 14)})
            </button>
          )}

          <button
            type="button"
            onClick={toggleMic}
            disabled={!isConnected}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition disabled:opacity-40 ${
              micActive
                ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50'
            }`}
          >
            {micActive ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            {micActive ? 'Stop Mic' : 'Stream Mic (PCM16)'}
          </button>

          <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={audioPlaybackEnabled}
              onChange={(e) => setAudioPlaybackEnabled(e.target.checked)}
              className="rounded accent-cyan-500"
            />
            <Volume2 className="h-3.5 w-3.5" />
            Play PCM16 output
          </label>
        </div>
      </div>

      {/* Live Interaction Controls */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Live Protocol Dispatch</span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handleResendSessionUpdate}
              disabled={!isConnected}
              className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-cyan-500/50 disabled:opacity-40 transition"
            >
              Re-send session.update
            </button>
            <button
              type="button"
              onClick={handleSendForceMessage}
              disabled={!isConnected}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 transition"
            >
              <Zap className="h-3 w-3" />
              Send force_message
            </button>
            <button
              type="button"
              onClick={handleSendOverride}
              disabled={!isConnected}
              className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 disabled:opacity-40 transition"
            >
              Send response.create Override
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={textDraft}
            onChange={(e) => setTextDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && isConnected) handleSendTextTurn();
            }}
            placeholder="Type a user message to send over the live Realtime socket..."
            className="flex-1 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSendTextTurn}
            disabled={!isConnected || !textDraft.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-zinc-950 hover:opacity-90 disabled:opacity-40 transition"
          >
            <Send className="h-3.5 w-3.5" />
            Send Turn
          </button>
        </div>
      </div>

      {/* Live Socket Event Log */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-zinc-200 dark:border-zinc-800">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            Live Wire Event Log ({logs.length})
          </span>
          <button
            type="button"
            onClick={() => setLogs([])}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-rose-500 transition"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>

        <div className="mt-3 max-h-[380px] space-y-1.5 overflow-y-auto pr-1">
          {logs.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No live events yet. Connect via local token server or an ephemeral token to inspect real Grok Voice 3.0 frames.
            </p>
          ) : (
            logs.map((entry) => {
              const expanded = expandedLogIds.has(entry.id);
              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60"
                >
                  <button
                    type="button"
                    onClick={() => entry.payload && toggleExpand(entry.id)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs"
                  >
                    {entry.payload ? (
                      expanded ? (
                        <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
                      )
                    ) : (
                      <span className="w-3.5" />
                    )}
                    <span className="font-mono text-[10px] text-zinc-400">{entry.time}</span>
                    <span
                      className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        entry.direction === 'client'
                          ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                          : entry.direction === 'server'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {entry.direction === 'client' && <ArrowUpRight className="h-2.5 w-2.5" />}
                      {entry.direction === 'server' && <ArrowDownLeft className="h-2.5 w-2.5" />}
                      {entry.direction}
                    </span>
                    <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-100">{entry.type}</span>
                    <span className="truncate text-zinc-600 dark:text-zinc-400">{entry.summary}</span>
                  </button>
                  {expanded && entry.payload !== undefined && (
                    <div className="border-t border-zinc-200/80 dark:border-zinc-800 px-3 py-2">
                      <JsonViewer value={entry.payload} compact maxHeightClass="max-h-60" />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
