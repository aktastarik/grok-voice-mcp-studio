export type ApiHost = 'api.grok.com' | 'api.x.ai';

export type GrokVoiceModel = 'grok-voice-latest' | 'grok-voice-3.0' | 'grok-voice-2.0';

export type AudioCodec = 'audio/pcm' | 'audio/pcmu' | 'audio/pcma' | 'audio/opus';

export type PcmSampleRate = 8000 | 16000 | 22050 | 24000 | 32000 | 44100 | 48000;

export type OpusPtimeMs = 10 | 20;

export type AudioTransport = 'json' | 'binary';

export type ReasoningEffort = 'high' | 'none';

export type TurnDetectionMode = 'server_vad' | 'manual';

export interface KeyValueItem {
  id: string;
  key: string;
  value: string;
}

export interface McpToolConfig {
  id: string;
  enabled: boolean;
  type: 'mcp';
  server_url: string;
  server_label: string;
  server_description: string;
  allowed_tools: string[];
  authorization: string;
  headers: KeyValueItem[];
}

export interface WebSearchLocation {
  country: string;
  city: string;
  region: string;
  timezone: string;
}

export interface WebSearchToolConfig {
  id: string;
  enabled: boolean;
  type: 'web_search';
  domain_mode: 'none' | 'allowed' | 'excluded';
  domains: string[];
  enable_image_understanding: boolean;
  location: WebSearchLocation;
}

export interface XSearchToolConfig {
  id: string;
  enabled: boolean;
  type: 'x_search';
  handle_mode: 'none' | 'allowed' | 'excluded';
  handles: string[];
  from_date: string;
  to_date: string;
}

export interface FileSearchToolConfig {
  id: string;
  enabled: boolean;
  type: 'file_search';
  vector_store_ids: string[];
  max_num_results: number;
}

export interface FunctionToolConfig {
  id: string;
  enabled: boolean;
  type: 'function';
  name: string;
  description: string;
  parametersJson: string;
}

export type StudioToolConfig =
  | McpToolConfig
  | WebSearchToolConfig
  | XSearchToolConfig
  | FileSearchToolConfig
  | FunctionToolConfig;

export interface AudioInputConfig {
  codec: AudioCodec;
  rate: PcmSampleRate;
  transport: AudioTransport;
  transcription: {
    enabled: boolean;
    language_hint: string;
    keyterms: string[];
  };
}

export interface AudioOutputConfig {
  codec: AudioCodec;
  rate: PcmSampleRate;
  ptime_ms: OpusPtimeMs;
  transport: AudioTransport;
  speed: number;
}

export interface ForceMessageConfig {
  text: string;
  interruptible: boolean;
}

export interface ResponseOverrideConfig {
  instructions: string;
}

export interface RestTtsConfig {
  text: string;
  codec: 'mp3' | 'wav' | 'pcm' | 'mulaw' | 'alaw' | 'opus';
  sampleRate: PcmSampleRate;
}

export interface StudioConfig {
  apiHost: ApiHost;
  model: GrokVoiceModel;
  voice: string;
  useCustomVoice: boolean;
  customVoiceId: string;
  instructions: string;
  reasoningEffort: ReasoningEffort;
  turnDetection: {
    mode: TurnDetectionMode;
    idle_timeout_ms: number | null;
  };
  resumption: {
    enabled: boolean;
  };
  audio: {
    input: AudioInputConfig;
    output: AudioOutputConfig;
  };
  replace: KeyValueItem[];
  tools: StudioToolConfig[];
  forceMessage: ForceMessageConfig;
  responseOverride: ResponseOverrideConfig;
  restTts: RestTtsConfig;
  ephemeralTokenTtlSeconds: number;
}

export type ValidationSeverity = 'error' | 'warning' | 'info';

export interface ValidationIssue {
  id: string;
  severity: ValidationSeverity;
  field: string;
  section: 'session' | 'audio' | 'tools' | 'extensions';
  message: string;
  suggestion: string;
}

export type SimEventCategory = 'session' | 'audio' | 'mcp' | 'tools' | 'transcript' | 'control';

export interface SimulatedEvent {
  id: string;
  index: number;
  timestampMs: number;
  latencyMs: number;
  direction: 'client' | 'server';
  type: string;
  category: SimEventCategory;
  summary: string;
  payload: Record<string, unknown>;
  isBinary?: boolean;
  binaryBytes?: number;
  captionUpdate?: {
    role: 'user' | 'assistant' | 'system';
    text: string;
    final: boolean;
    itemId?: string;
  };
  mcpBadge?: {
    serverLabel: string;
    toolName: string;
    status: 'listing' | 'calling' | 'completed';
  };
}

export interface CostInputs {
  sessionMinutes: number;
  sessionsPerMonth: number;
  textInputsPerSession: number;
  webSearchCallsPerSession: number;
  xSearchPostsPerSession: number;
  xSearchProfilesPerSession: number;
  fileSearchCallsPerSession: number;
  streamingSttHoursPerMonth: number;
  restSttHoursPerMonth: number;
  restTtsCharsPerMonth: number;
}

export interface CostBreakdown {
  perSessionVoiceUsd: number;
  perSessionTextInputUsd: number;
  perSessionWebSearchUsd: number;
  perSessionXSearchUsd: number;
  perSessionFileSearchUsd: number;
  perSessionTotalUsd: number;
  monthlySessionsUsd: number;
  monthlySttUsd: number;
  monthlyTtsUsd: number;
  monthlyTotalUsd: number;
  ttsChunksRequired: number;
}
