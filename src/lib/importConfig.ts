import { PCM_SAMPLE_RATES } from '../data/catalog';
import { getDefaultConfig } from '../data/presets';
import type {
  ApiHost,
  AudioCodec,
  AudioInputConfig,
  AudioOutputConfig,
  AudioTransport,
  FileSearchToolConfig,
  ForceMessageConfig,
  FunctionToolConfig,
  GrokVoiceModel,
  KeyValueItem,
  McpToolConfig,
  OpusPtimeMs,
  PcmSampleRate,
  ReasoningEffort,
  ResponseOverrideConfig,
  RestTtsConfig,
  StudioConfig,
  StudioToolConfig,
  TurnDetectionMode,
  WebSearchLocation,
  WebSearchToolConfig,
  XSearchToolConfig,
} from '../types/grok';

export type ImportConfigResult =
  | { ok: true; config: StudioConfig; warnings: string[] }
  | { ok: false; error: string };

const API_HOSTS = new Set<ApiHost>(['api.grok.com', 'api.x.ai']);
const GROK_VOICE_MODELS = new Set<GrokVoiceModel>(['grok-voice-latest', 'grok-voice-3.0', 'grok-voice-2.0']);
const AUDIO_CODECS = new Set<AudioCodec>(['audio/pcm', 'audio/pcmu', 'audio/pcma', 'audio/opus']);
const PCM_SAMPLE_RATE_SET = new Set<number>(PCM_SAMPLE_RATES);
const OPUS_PTIMES = new Set<OpusPtimeMs>([10, 20]);
const AUDIO_TRANSPORTS = new Set<AudioTransport>(['json', 'binary']);
const REASONING_EFFORTS = new Set<ReasoningEffort>(['high', 'none']);
const TURN_DETECTION_MODES = new Set<TurnDetectionMode>(['server_vad', 'manual']);
const FILTER_MODES = new Set<'none' | 'allowed' | 'excluded'>(['none', 'allowed', 'excluded']);
const REST_TTS_CODECS = new Set<RestTtsConfig['codec']>(['mp3', 'wav', 'pcm', 'mulaw', 'alaw', 'opus']);

const KNOWN_TOP_LEVEL_KEYS: ReadonlyArray<keyof StudioConfig> = [
  'apiHost',
  'model',
  'voice',
  'useCustomVoice',
  'customVoiceId',
  'instructions',
  'reasoningEffort',
  'turnDetection',
  'resumption',
  'audio',
  'replace',
  'tools',
  'forceMessage',
  'responseOverride',
  'restTts',
  'ephemeralTokenTtlSeconds',
];

class ImportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportValidationError';
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function readString(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  fallback: string,
  warnings: string[]
): string {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    warnings.push(`Missing "${path}"; defaulted to built-in value.`);
    return fallback;
  }
  const value = obj[key];
  if (typeof value !== 'string') {
    throw new ImportValidationError(`Invalid "${path}": expected a string.`);
  }
  return value;
}

function readBoolean(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  fallback: boolean,
  warnings: string[]
): boolean {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    warnings.push(`Missing "${path}"; defaulted to ${String(fallback)}.`);
    return fallback;
  }
  const value = obj[key];
  if (typeof value !== 'boolean') {
    throw new ImportValidationError(`Invalid "${path}": expected a boolean.`);
  }
  return value;
}

function readFiniteNumber(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  fallback: number,
  warnings: string[]
): number {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    warnings.push(`Missing "${path}"; defaulted to ${fallback}.`);
    return fallback;
  }
  const value = obj[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ImportValidationError(`Invalid "${path}": expected a finite number.`);
  }
  return value;
}

function readNullableFiniteNumber(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  fallback: number | null,
  warnings: string[]
): number | null {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    warnings.push(`Missing "${path}"; defaulted to ${fallback === null ? 'null' : fallback}.`);
    return fallback;
  }
  const value = obj[key];
  if (value === null) {
    return null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ImportValidationError(`Invalid "${path}": expected a finite number or null.`);
  }
  return value;
}

function readStringEnum<T extends string>(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  allowed: Set<T>,
  fallback: T,
  warnings: string[]
): T {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    warnings.push(`Missing "${path}"; defaulted to "${fallback}".`);
    return fallback;
  }
  const value = obj[key];
  if (typeof value !== 'string' || !allowed.has(value as T)) {
    const allowedList = Array.from(allowed)
      .map((item) => `"${item}"`)
      .join(', ');
    throw new ImportValidationError(`Invalid "${path}": expected one of ${allowedList}.`);
  }
  return value as T;
}

function readSampleRate(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  fallback: PcmSampleRate,
  warnings: string[]
): PcmSampleRate {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    warnings.push(`Missing "${path}"; defaulted to ${fallback}.`);
    return fallback;
  }
  const value = obj[key];
  if (typeof value !== 'number' || !PCM_SAMPLE_RATE_SET.has(value)) {
    throw new ImportValidationError(
      `Invalid "${path}": expected one of ${PCM_SAMPLE_RATES.join(', ')}.`
    );
  }
  return value as PcmSampleRate;
}

function readOpusPtime(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  fallback: OpusPtimeMs,
  warnings: string[]
): OpusPtimeMs {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    warnings.push(`Missing "${path}"; defaulted to ${fallback}.`);
    return fallback;
  }
  const value = obj[key];
  if (typeof value !== 'number' || !OPUS_PTIMES.has(value as OpusPtimeMs)) {
    throw new ImportValidationError(`Invalid "${path}": expected 10 or 20.`);
  }
  return value as OpusPtimeMs;
}

function readStringArray(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  fallback: string[],
  warnings: string[]
): string[] {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    warnings.push(`Missing "${path}"; defaulted to built-in list.`);
    return [...fallback];
  }
  const value = obj[key];
  if (!Array.isArray(value)) {
    throw new ImportValidationError(`Invalid "${path}": expected an array of strings.`);
  }
  for (let i = 0; i < value.length; i += 1) {
    if (typeof value[i] !== 'string') {
      throw new ImportValidationError(`Invalid "${path}[${i}]": expected a string.`);
    }
  }
  return [...(value as string[])];
}

function parseKeyValueItems(
  rawList: unknown,
  path: string,
  idPrefix: string,
  warnings: string[]
): KeyValueItem[] {
  if (!Array.isArray(rawList)) {
    throw new ImportValidationError(`Invalid "${path}": expected an array.`);
  }
  return rawList.map((item, idx) => {
    const itemPath = `${path}[${idx}]`;
    if (!isPlainObject(item)) {
      throw new ImportValidationError(`Invalid "${itemPath}": expected an object.`);
    }
    const id = readString(item, 'id', `${itemPath}.id`, `${idPrefix}-${idx + 1}`, warnings);
    const key = readString(item, 'key', `${itemPath}.key`, '', warnings);
    const value = readString(item, 'value', `${itemPath}.value`, '', warnings);
    return { id, key, value };
  });
}

function parseAudioInput(
  rawInput: unknown,
  fallback: AudioInputConfig,
  warnings: string[]
): AudioInputConfig {
  if (rawInput === undefined) {
    warnings.push('Missing "audio.input"; defaulted to built-in audio input settings.');
    return {
      ...fallback,
      transcription: {
        ...fallback.transcription,
        keyterms: [...fallback.transcription.keyterms],
      },
    };
  }
  if (!isPlainObject(rawInput)) {
    throw new ImportValidationError('Invalid "audio.input": expected an object.');
  }

  let transcription: AudioInputConfig['transcription'];
  if (!hasOwn(rawInput, 'transcription') || rawInput.transcription === undefined) {
    warnings.push('Missing "audio.input.transcription"; defaulted to built-in transcription settings.');
    transcription = {
      ...fallback.transcription,
      keyterms: [...fallback.transcription.keyterms],
    };
  } else if (!isPlainObject(rawInput.transcription)) {
    throw new ImportValidationError('Invalid "audio.input.transcription": expected an object.');
  } else {
    transcription = {
      enabled: readBoolean(
        rawInput.transcription,
        'enabled',
        'audio.input.transcription.enabled',
        fallback.transcription.enabled,
        warnings
      ),
      language_hint: readString(
        rawInput.transcription,
        'language_hint',
        'audio.input.transcription.language_hint',
        fallback.transcription.language_hint,
        warnings
      ),
      keyterms: readStringArray(
        rawInput.transcription,
        'keyterms',
        'audio.input.transcription.keyterms',
        fallback.transcription.keyterms,
        warnings
      ),
    };
  }

  return {
    codec: readStringEnum(rawInput, 'codec', 'audio.input.codec', AUDIO_CODECS, fallback.codec, warnings),
    rate: readSampleRate(rawInput, 'rate', 'audio.input.rate', fallback.rate, warnings),
    transport: readStringEnum(
      rawInput,
      'transport',
      'audio.input.transport',
      AUDIO_TRANSPORTS,
      fallback.transport,
      warnings
    ),
    transcription,
  };
}

function parseAudioOutput(
  rawOutput: unknown,
  fallback: AudioOutputConfig,
  warnings: string[]
): AudioOutputConfig {
  if (rawOutput === undefined) {
    warnings.push('Missing "audio.output"; defaulted to built-in audio output settings.');
    return { ...fallback };
  }
  if (!isPlainObject(rawOutput)) {
    throw new ImportValidationError('Invalid "audio.output": expected an object.');
  }
  return {
    codec: readStringEnum(rawOutput, 'codec', 'audio.output.codec', AUDIO_CODECS, fallback.codec, warnings),
    rate: readSampleRate(rawOutput, 'rate', 'audio.output.rate', fallback.rate, warnings),
    ptime_ms: readOpusPtime(rawOutput, 'ptime_ms', 'audio.output.ptime_ms', fallback.ptime_ms, warnings),
    transport: readStringEnum(
      rawOutput,
      'transport',
      'audio.output.transport',
      AUDIO_TRANSPORTS,
      fallback.transport,
      warnings
    ),
    speed: readFiniteNumber(rawOutput, 'speed', 'audio.output.speed', fallback.speed, warnings),
  };
}

function parseTool(rawTool: unknown, index: number, warnings: string[]): StudioToolConfig {
  const path = `tools[${index}]`;
  if (!isPlainObject(rawTool)) {
    throw new ImportValidationError(`Invalid "${path}": expected an object.`);
  }
  const type = rawTool.type;
  if (
    type !== 'mcp' &&
    type !== 'web_search' &&
    type !== 'x_search' &&
    type !== 'file_search' &&
    type !== 'function'
  ) {
    throw new ImportValidationError(
      `Invalid "${path}.type": expected "mcp", "web_search", "x_search", "file_search", or "function".`
    );
  }

  const id = readString(rawTool, 'id', `${path}.id`, `tool-import-${index + 1}`, warnings);
  const enabled = readBoolean(rawTool, 'enabled', `${path}.enabled`, true, warnings);

  if (type === 'mcp') {
    let headers: KeyValueItem[];
    if (!hasOwn(rawTool, 'headers') || rawTool.headers === undefined) {
      warnings.push(`Missing "${path}.headers"; defaulted to empty list.`);
      headers = [];
    } else {
      headers = parseKeyValueItems(rawTool.headers, `${path}.headers`, `hdr-import-${index + 1}`, warnings);
    }

    const mcpTool: McpToolConfig = {
      id,
      enabled,
      type: 'mcp',
      server_url: readString(rawTool, 'server_url', `${path}.server_url`, '', warnings),
      server_label: readString(rawTool, 'server_label', `${path}.server_label`, '', warnings),
      server_description: readString(rawTool, 'server_description', `${path}.server_description`, '', warnings),
      allowed_tools: readStringArray(rawTool, 'allowed_tools', `${path}.allowed_tools`, [], warnings),
      authorization: readString(rawTool, 'authorization', `${path}.authorization`, '', warnings),
      headers,
    };
    return mcpTool;
  }

  if (type === 'web_search') {
    let location: WebSearchLocation;
    if (!hasOwn(rawTool, 'location') || rawTool.location === undefined) {
      warnings.push(`Missing "${path}.location"; defaulted to empty location.`);
      location = { country: '', city: '', region: '', timezone: '' };
    } else if (!isPlainObject(rawTool.location)) {
      throw new ImportValidationError(`Invalid "${path}.location": expected an object.`);
    } else {
      location = {
        country: readString(rawTool.location, 'country', `${path}.location.country`, '', warnings),
        city: readString(rawTool.location, 'city', `${path}.location.city`, '', warnings),
        region: readString(rawTool.location, 'region', `${path}.location.region`, '', warnings),
        timezone: readString(rawTool.location, 'timezone', `${path}.location.timezone`, '', warnings),
      };
    }

    const webTool: WebSearchToolConfig = {
      id,
      enabled,
      type: 'web_search',
      domain_mode: readStringEnum(rawTool, 'domain_mode', `${path}.domain_mode`, FILTER_MODES, 'none', warnings),
      domains: readStringArray(rawTool, 'domains', `${path}.domains`, [], warnings),
      enable_image_understanding: readBoolean(
        rawTool,
        'enable_image_understanding',
        `${path}.enable_image_understanding`,
        false,
        warnings
      ),
      location,
    };
    return webTool;
  }

  if (type === 'x_search') {
    const xTool: XSearchToolConfig = {
      id,
      enabled,
      type: 'x_search',
      handle_mode: readStringEnum(rawTool, 'handle_mode', `${path}.handle_mode`, FILTER_MODES, 'none', warnings),
      handles: readStringArray(rawTool, 'handles', `${path}.handles`, [], warnings),
      from_date: readString(rawTool, 'from_date', `${path}.from_date`, '', warnings),
      to_date: readString(rawTool, 'to_date', `${path}.to_date`, '', warnings),
    };
    return xTool;
  }

  if (type === 'file_search') {
    const fileTool: FileSearchToolConfig = {
      id,
      enabled,
      type: 'file_search',
      vector_store_ids: readStringArray(rawTool, 'vector_store_ids', `${path}.vector_store_ids`, [], warnings),
      max_num_results: readFiniteNumber(rawTool, 'max_num_results', `${path}.max_num_results`, 5, warnings),
    };
    return fileTool;
  }

  const fnTool: FunctionToolConfig = {
    id,
    enabled,
    type: 'function',
    name: readString(rawTool, 'name', `${path}.name`, '', warnings),
    description: readString(rawTool, 'description', `${path}.description`, '', warnings),
    parametersJson: readString(
      rawTool,
      'parametersJson',
      `${path}.parametersJson`,
      '{"type":"object","properties":{}}',
      warnings
    ),
  };
  return fnTool;
}

export function parseImportedConfig(raw: string): ImportConfigResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON file: could not parse JSON syntax.',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: 'Invalid config JSON: expected a JSON object at the root.',
    };
  }

  const hasRecognizedKey = KNOWN_TOP_LEVEL_KEYS.some((key) => hasOwn(parsed, key));
  if (!hasRecognizedKey) {
    return {
      ok: false,
      error: 'Invalid config JSON: no recognized StudioConfig fields found.',
    };
  }

  const defaults = getDefaultConfig();
  const warnings: string[] = [];

  try {
    let turnDetection: StudioConfig['turnDetection'];
    if (!hasOwn(parsed, 'turnDetection') || parsed.turnDetection === undefined) {
      warnings.push('Missing "turnDetection"; defaulted to built-in turn detection settings.');
      turnDetection = { ...defaults.turnDetection };
    } else if (!isPlainObject(parsed.turnDetection)) {
      throw new ImportValidationError('Invalid "turnDetection": expected an object.');
    } else {
      turnDetection = {
        mode: readStringEnum(
          parsed.turnDetection,
          'mode',
          'turnDetection.mode',
          TURN_DETECTION_MODES,
          defaults.turnDetection.mode,
          warnings
        ),
        idle_timeout_ms: readNullableFiniteNumber(
          parsed.turnDetection,
          'idle_timeout_ms',
          'turnDetection.idle_timeout_ms',
          defaults.turnDetection.idle_timeout_ms,
          warnings
        ),
      };
    }

    let resumption: StudioConfig['resumption'];
    if (!hasOwn(parsed, 'resumption') || parsed.resumption === undefined) {
      warnings.push('Missing "resumption"; defaulted to built-in resumption settings.');
      resumption = { ...defaults.resumption };
    } else if (!isPlainObject(parsed.resumption)) {
      throw new ImportValidationError('Invalid "resumption": expected an object.');
    } else {
      resumption = {
        enabled: readBoolean(
          parsed.resumption,
          'enabled',
          'resumption.enabled',
          defaults.resumption.enabled,
          warnings
        ),
      };
    }

    let audio: StudioConfig['audio'];
    if (!hasOwn(parsed, 'audio') || parsed.audio === undefined) {
      warnings.push('Missing "audio"; defaulted to built-in audio settings.');
      audio = {
        input: {
          ...defaults.audio.input,
          transcription: {
            ...defaults.audio.input.transcription,
            keyterms: [...defaults.audio.input.transcription.keyterms],
          },
        },
        output: { ...defaults.audio.output },
      };
    } else if (!isPlainObject(parsed.audio)) {
      throw new ImportValidationError('Invalid "audio": expected an object.');
    } else {
      audio = {
        input: parseAudioInput(parsed.audio.input, defaults.audio.input, warnings),
        output: parseAudioOutput(parsed.audio.output, defaults.audio.output, warnings),
      };
    }

    let replace: KeyValueItem[];
    if (!hasOwn(parsed, 'replace') || parsed.replace === undefined) {
      warnings.push('Missing "replace"; defaulted to built-in pronunciation overrides.');
      replace = defaults.replace.map((item) => ({ ...item }));
    } else {
      replace = parseKeyValueItems(parsed.replace, 'replace', 'rep-import', warnings);
    }

    let tools: StudioToolConfig[];
    if (!hasOwn(parsed, 'tools') || parsed.tools === undefined) {
      warnings.push('Missing "tools"; defaulted to built-in tools.');
      tools = defaults.tools;
    } else if (!Array.isArray(parsed.tools)) {
      throw new ImportValidationError('Invalid "tools": expected an array.');
    } else {
      tools = parsed.tools.map((tool, index) => parseTool(tool, index, warnings));
    }

    let forceMessage: ForceMessageConfig;
    if (!hasOwn(parsed, 'forceMessage') || parsed.forceMessage === undefined) {
      warnings.push('Missing "forceMessage"; defaulted to built-in SpaceXSI force message.');
      forceMessage = { ...defaults.forceMessage };
    } else if (!isPlainObject(parsed.forceMessage)) {
      throw new ImportValidationError('Invalid "forceMessage": expected an object.');
    } else {
      forceMessage = {
        text: readString(
          parsed.forceMessage,
          'text',
          'forceMessage.text',
          defaults.forceMessage.text,
          warnings
        ),
        interruptible: readBoolean(
          parsed.forceMessage,
          'interruptible',
          'forceMessage.interruptible',
          defaults.forceMessage.interruptible,
          warnings
        ),
      };
    }

    let responseOverride: ResponseOverrideConfig;
    if (!hasOwn(parsed, 'responseOverride') || parsed.responseOverride === undefined) {
      warnings.push('Missing "responseOverride"; defaulted to built-in response override.');
      responseOverride = { ...defaults.responseOverride };
    } else if (!isPlainObject(parsed.responseOverride)) {
      throw new ImportValidationError('Invalid "responseOverride": expected an object.');
    } else {
      responseOverride = {
        instructions: readString(
          parsed.responseOverride,
          'instructions',
          'responseOverride.instructions',
          defaults.responseOverride.instructions,
          warnings
        ),
      };
    }

    let restTts: RestTtsConfig;
    if (!hasOwn(parsed, 'restTts') || parsed.restTts === undefined) {
      warnings.push('Missing "restTts"; defaulted to built-in REST TTS settings.');
      restTts = { ...defaults.restTts };
    } else if (!isPlainObject(parsed.restTts)) {
      throw new ImportValidationError('Invalid "restTts": expected an object.');
    } else {
      restTts = {
        text: readString(parsed.restTts, 'text', 'restTts.text', defaults.restTts.text, warnings),
        codec: readStringEnum(
          parsed.restTts,
          'codec',
          'restTts.codec',
          REST_TTS_CODECS,
          defaults.restTts.codec,
          warnings
        ),
        sampleRate: readSampleRate(
          parsed.restTts,
          'sampleRate',
          'restTts.sampleRate',
          defaults.restTts.sampleRate,
          warnings
        ),
      };
    }

    const config: StudioConfig = {
      apiHost: readStringEnum(parsed, 'apiHost', 'apiHost', API_HOSTS, defaults.apiHost, warnings),
      model: readStringEnum(parsed, 'model', 'model', GROK_VOICE_MODELS, defaults.model, warnings),
      voice: readString(parsed, 'voice', 'voice', defaults.voice, warnings),
      useCustomVoice: readBoolean(
        parsed,
        'useCustomVoice',
        'useCustomVoice',
        defaults.useCustomVoice,
        warnings
      ),
      customVoiceId: readString(
        parsed,
        'customVoiceId',
        'customVoiceId',
        defaults.customVoiceId,
        warnings
      ),
      instructions: readString(parsed, 'instructions', 'instructions', defaults.instructions, warnings),
      reasoningEffort: readStringEnum(
        parsed,
        'reasoningEffort',
        'reasoningEffort',
        REASONING_EFFORTS,
        defaults.reasoningEffort,
        warnings
      ),
      turnDetection,
      resumption,
      audio,
      replace,
      tools,
      forceMessage,
      responseOverride,
      restTts,
      ephemeralTokenTtlSeconds: readFiniteNumber(
        parsed,
        'ephemeralTokenTtlSeconds',
        'ephemeralTokenTtlSeconds',
        defaults.ephemeralTokenTtlSeconds,
        warnings
      ),
    };

    return { ok: true, config, warnings };
  } catch (err) {
    if (err instanceof ImportValidationError) {
      return { ok: false, error: err.message };
    }
    return {
      ok: false,
      error: 'Invalid config JSON: unexpected validation failure.',
    };
  }
}
