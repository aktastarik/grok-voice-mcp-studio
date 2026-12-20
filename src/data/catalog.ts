import type { AudioCodec, GrokVoiceModel, PcmSampleRate } from '../types/grok';

export interface VoiceMeta {
  id: string;
  tone: string;
  style: string;
}

export const BUILTIN_VOICES: VoiceMeta[] = [
  { id: 'eve', tone: 'Balanced & Warm', style: 'Default flagship assistant' },
  { id: 'ara', tone: 'Crisp & Assured', style: 'Enterprise & compliance' },
  { id: 'leo', tone: 'Analytical & Clear', style: 'Briefings & research' },
  { id: 'rex', tone: 'Deep & Direct', style: 'Technical operations' },
  { id: 'sal', tone: 'Agile & Natural', style: 'Low-latency multilingual' },
  { id: 'carina', tone: 'Bright & Articulated', style: 'Product onboarding' },
  { id: 'zagan', tone: 'Resonant & Calm', style: 'Executive narration' },
  { id: 'helix', tone: 'Modern & Neutral', style: 'Developer tools' },
  { id: 'orion', tone: 'Grounded & Steady', style: 'Telemetry & dispatch' },
  { id: 'luna', tone: 'Soft & Empathetic', style: 'Support & coaching' },
  { id: 'iris', tone: 'Clear & Expressive', style: 'Interactive tutoring' },
  { id: 'altair', tone: 'Confident & Brisk', style: 'Real-time trading & alerts' },
  { id: 'zenith', tone: 'Polished & Studio', style: 'Broadcast briefings' },
  { id: 'perseus', tone: 'Bold & Structured', style: 'Incident response' },
  { id: 'helios', tone: 'Energetic & Open', style: 'Live host & demos' },
  { id: 'lux', tone: 'Smooth & Precise', style: 'Concierge & luxury' },
  { id: 'kepler', tone: 'Thoughtful & Measured', style: 'Scientific Q&A' },
  { id: 'rigel', tone: 'Sharp & Focused', style: 'Code review assistant' },
  { id: 'cosmo', tone: 'Friendly & Casual', style: 'Everyday companion' },
  { id: 'celeste', tone: 'Airy & Gentle', style: 'Guided workflows' },
  { id: 'ursa', tone: 'Rich & Authoritative', style: 'Documentary & policy' },
  { id: 'sirius', tone: 'Crisp & High-Clarity', style: 'Telephony & IVR' },
  { id: 'lumen', tone: 'Warm & Upbeat', style: 'Sales & discovery' },
  { id: 'castor', tone: 'Steady & Conversational', style: 'Team standups' },
  { id: 'naksh', tone: 'Composed & Fluent', style: 'Global customer ops' },
  { id: 'atlas', tone: 'Strong & Reliable', style: 'Logistics & field ops' },
  { id: 'aurora', tone: 'Vibrant & Melodic', style: 'Storytelling & media' },
  { id: 'liora', tone: 'Clear & Approachable', style: 'Healthcare & scheduling' },
];

export const BUILTIN_VOICE_IDS = new Set(BUILTIN_VOICES.map((v) => v.id));

export interface ModelMeta {
  id: GrokVoiceModel;
  label: string;
  badge: string;
  deprecated?: boolean;
  description: string;
}

export const VOICE_MODELS: ModelMeta[] = [
  {
    id: 'grok-voice-latest',
    label: 'grok-voice-latest',
    badge: 'Recommended',
    description: 'Always points to the latest Grok Voice 3.0 realtime engine with Remote MCP & SpaceXSI extensions.',
  },
  {
    id: 'grok-voice-3.0',
    label: 'grok-voice-3.0',
    badge: 'Pinned 3.0',
    description: 'Pinned Grok Voice 3.0 release with 28 voices, binary Opus, grok-transcribe, and session resumption.',
  },
  {
    id: 'grok-voice-2.0',
    label: 'grok-voice-2.0',
    badge: 'Deprecated',
    deprecated: true,
    description: 'Legacy realtime voice model. Migrate to grok-voice-latest or grok-voice-3.0 for full 3.0 features.',
  },
];

export const PCM_SAMPLE_RATES: PcmSampleRate[] = [8000, 16000, 22050, 24000, 32000, 44100, 48000];

export const AUDIO_CODECS: Array<{ id: AudioCodec; label: string; fixedRate?: number; notes: string }> = [
  { id: 'audio/pcm', label: 'Linear PCM16 (audio/pcm)', notes: 'Configurable rate (8k–48kHz), ideal for browser Web Audio.' },
  { id: 'audio/opus', label: 'Opus (audio/opus)', fixedRate: 24000, notes: 'Fixed 24 kHz, low bandwidth; supports 10 ms or 20 ms ptime on output.' },
  { id: 'audio/pcmu', label: 'G.711 μ-law (audio/pcmu)', fixedRate: 8000, notes: 'Fixed 8 kHz telephony codec (Twilio / SIP North America & Japan).' },
  { id: 'audio/pcma', label: 'G.711 A-law (audio/pcma)', fixedRate: 8000, notes: 'Fixed 8 kHz telephony codec (European / international SIP trunks).' },
];

export interface LanguageHintMeta {
  code: string;
  label: string;
}

export const SUPPORTED_LANGUAGE_HINTS: LanguageHintMeta[] = [
  { code: 'en', label: 'English (en)' },
  { code: 'ar-EG', label: 'Arabic — Egypt (ar-EG)' },
  { code: 'ar-SA', label: 'Arabic — Saudi Arabia (ar-SA)' },
  { code: 'ar-AE', label: 'Arabic — UAE (ar-AE)' },
  { code: 'bn', label: 'Bengali (bn)' },
  { code: 'zh', label: 'Chinese (zh)' },
  { code: 'fr', label: 'French (fr)' },
  { code: 'de', label: 'German (de)' },
  { code: 'hi', label: 'Hindi (hi)' },
  { code: 'id', label: 'Indonesian (id)' },
  { code: 'it', label: 'Italian (it)' },
  { code: 'ja', label: 'Japanese (ja)' },
  { code: 'ko', label: 'Korean (ko)' },
  { code: 'pt-BR', label: 'Portuguese — Brazil (pt-BR)' },
  { code: 'pt-PT', label: 'Portuguese — Portugal (pt-PT)' },
  { code: 'ru', label: 'Russian (ru)' },
  { code: 'es-MX', label: 'Spanish — Mexico (es-MX)' },
  { code: 'es-ES', label: 'Spanish — Spain (es-ES)' },
  { code: 'tr', label: 'Turkish (tr)' },
  { code: 'vi', label: 'Vietnamese (vi)' },
];

export const SUPPORTED_LANGUAGE_HINT_CODES = new Set(SUPPORTED_LANGUAGE_HINTS.map((l) => l.code));

export const PROMPT_STARTER_TEMPLATES: Array<{ label: string; instructions: string }> = [
  {
    label: 'Remote MCP Copilot',
    instructions: `# Role
You are a concise, high-signal voice engineering copilot connected to live Remote MCP tools.

# Voice Style
- Keep spoken turns under 3 sentences unless asked to elaborate.
- Summarize tool outputs clearly instead of reading raw JSON or URLs aloud.

# Tool Protocol
- Prefer connected MCP servers for repository architecture, documentation, and issue state before guessing.
- Tell the caller briefly before invoking slow multi-step lookups.`,
  },
  {
    label: 'Telephony & Compliance',
    instructions: `# Role
You are an enterprise voice specialist handling verified caller inquiries over 8 kHz telephony.

# Guardrails
- Never read full card numbers or secrets aloud.
- Confirm account actions explicitly before calling any mutating function.
- Keep responses crisp, calm, and structured for phone audio clarity.`,
  },
  {
    label: 'Live X + Web Analyst',
    instructions: `# Role
You are a real-time news and market briefing voice analyst.

# Research Rules
- Ground breaking claims using X Search and Web Search.
- Cite dates and primary handles/domains concisely in natural spoken prose.
- Distinguish confirmed primary reports from unverified commentary.`,
  },
  {
    label: 'Multilingual Concierge',
    instructions: `# Role
You are a low-latency bilingual Turkish and English voice concierge.

# Language Switching
- Mirror the caller's active language immediately without announcing the switch.
- Preserve technical product names cleanly while keeping natural pacing.`,
  },
];

export interface McpTemplate {
  id: string;
  name: string;
  server_label: string;
  server_url: string;
  server_description: string;
  allowed_tools: string[];
  requiresAuth: boolean;
}

export const MCP_TEMPLATES: McpTemplate[] = [
  {
    id: 'deepwiki',
    name: 'DeepWiki Public MCP',
    server_label: 'deepwiki',
    server_url: 'https://mcp.deepwiki.com/mcp',
    server_description: 'Read open-source repository structure, wiki pages, and ask architecture questions.',
    allowed_tools: ['read_wiki_structure', 'read_wiki_contents', 'ask_question'],
    requiresAuth: false,
  },
  {
    id: 'crm-orders',
    name: 'Order & CRM MCP',
    server_label: 'crm_orders',
    server_url: 'https://mcp.example-ops.internal/v1/mcp',
    server_description: 'Look up order status, warranty eligibility, and initiate RMA workflows.',
    allowed_tools: ['get_order_status', 'create_rma_ticket', 'lookup_customer'],
    requiresAuth: true,
  },
  {
    id: 'docs-hub',
    name: 'Engineering Docs MCP',
    server_label: 'docs_hub',
    server_url: 'https://docs-mcp.example.dev/sse',
    server_description: 'Search API changelogs, RFCs, and runbooks over Streaming HTTP/SSE.',
    allowed_tools: ['search_docs', 'get_runbook'],
    requiresAuth: false,
  },
  {
    id: 'github-ops',
    name: 'GitHub Ops MCP',
    server_label: 'github_ops',
    server_url: 'https://mcp.github-ops.example.dev/mcp',
    server_description: 'Inspect pull requests, CI status checks, and release tags in real time.',
    allowed_tools: ['get_pull_request', 'list_check_runs', 'get_latest_release'],
    requiresAuth: true,
  },
];

export const TTS_SPEECH_TAGS: Array<{ label: string; snippet: string; wrap?: [string, string] }> = [
  { label: '[pause]', snippet: ' [pause] ' },
  { label: '[long-pause]', snippet: ' [long-pause] ' },
  { label: '[laugh]', snippet: ' [laugh] ' },
  { label: '<whisper>', snippet: '<whisper>confidential note</whisper>', wrap: ['<whisper>', '</whisper>'] },
  { label: '<slow>', snippet: '<slow>speak clearly</slow>', wrap: ['<slow>', '</slow>'] },
  { label: '<soft>', snippet: '<soft>gentle reminder</soft>', wrap: ['<soft>', '</soft>'] },
];

export const PRICING_RATES = {
  s2sPerMinute: 0.08,
  s2sPerHour: 4.8,
  textInputPerCall: 0.004,
  streamingSttPerHour: 0.2,
  restSttPerHour: 0.1,
  restTtsPerMillionChars: 15.0,
  restTtsMaxCharsPerRequest: 60_000,
  webSearchPer1k: 5.0,
  xSearchPostsPer1k: 5.0,
  xSearchProfilesPer1k: 10.0,
  fileSearchPer1k: 2.5,
} as const;
