import type { StudioConfig } from '../types/grok';

export interface StudioPreset {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  badge: string;
  config: StudioConfig;
}

export const STUDIO_PRESETS: StudioPreset[] = [
  {
    id: 'mcp-dev-copilot',
    name: 'Remote MCP Dev Copilot',
    shortName: 'MCP Dev Copilot',
    tagline: 'DeepWiki + GitHub Ops Remote MCP, server VAD, and 30m session resumption.',
    badge: 'MCP + Resumption',
    config: {
      apiHost: 'api.grok.com',
      model: 'grok-voice-latest',
      voice: 'eve',
      useCustomVoice: false,
      customVoiceId: '',
      instructions: `# Role
You are Grok Voice Dev Copilot, a concise real-time engineering partner with direct Remote MCP access.

# Behavior
- Answer in clear, punchy spoken sentences suited for live voice dialogue.
- Use the DeepWiki MCP to inspect repository architecture before making assumptions.
- Use the GitHub Ops MCP to verify active pull requests and CI checks.
- Summarize code paths and filenames cleanly without reading raw JSON payloads aloud.`,
      reasoningEffort: 'high',
      turnDetection: {
        mode: 'server_vad',
        idle_timeout_ms: null,
      },
      resumption: {
        enabled: true,
      },
      audio: {
        input: {
          codec: 'audio/pcm',
          rate: 24000,
          transport: 'json',
          transcription: {
            enabled: true,
            language_hint: 'en',
            keyterms: ['Grok Voice', 'MCP', 'DeepWiki', 'WebSocket', 'session.update'],
          },
        },
        output: {
          codec: 'audio/pcm',
          rate: 24000,
          ptime_ms: 10,
          transport: 'json',
          speed: 1.0,
        },
      },
      replace: [
        { id: 'rep-1', key: 'xAI', value: 'ex-A-I' },
        { id: 'rep-2', key: 'MCP', value: 'M-C-P' },
      ],
      tools: [
        {
          id: 'tool-mcp-deepwiki',
          enabled: true,
          type: 'mcp',
          server_url: 'https://mcp.deepwiki.com/mcp',
          server_label: 'deepwiki',
          server_description: 'Inspect open-source repository docs, architecture maps, and deep wiki Q&A.',
          allowed_tools: ['read_wiki_structure', 'ask_question'],
          authorization: '',
          headers: [],
        },
        {
          id: 'tool-mcp-github',
          enabled: true,
          type: 'mcp',
          server_url: 'https://mcp.github-ops.example.dev/mcp',
          server_label: 'github_ops',
          server_description: 'Read live PR diffs, CI workflow results, and recent releases.',
          allowed_tools: ['get_pull_request', 'list_check_runs'],
          authorization: 'ghp_example_replace_with_token',
          headers: [
            { id: 'hdr-1', key: 'X-Workspace-Env', value: 'production' },
          ],
        },
        {
          id: 'tool-fn-local-editor',
          enabled: true,
          type: 'function',
          name: 'open_file_in_ide',
          description: 'Highlight a file path and line range in the developer workstation.',
          parametersJson: JSON.stringify(
            {
              type: 'object',
              properties: {
                path: { type: 'string', description: 'Workspace-relative file path' },
                line: { type: 'integer', description: '1-based line number to focus' },
              },
              required: ['path'],
            },
            null,
            2
          ),
        },
      ],
      forceMessage: {
        text: 'Connected to DeepWiki and GitHub Ops MCP servers. Which repository or pull request should we inspect first?',
        interruptible: true,
      },
      responseOverride: {
        instructions: 'Give a 2-sentence executive summary of the failing CI check and suggest the exact fix.',
      },
      restTts: {
        text: 'Deployment verified! [pause] All twenty-eight Grok Voice models are online <soft>and ready for Remote MCP routing.</soft>',
        codec: 'mp3',
        sampleRate: 24000,
      },
      ephemeralTokenTtlSeconds: 600,
    },
  },
  {
    id: 'x-web-briefing',
    name: 'Live X + Web Research Briefing',
    shortName: 'X + Web Briefing',
    tagline: 'Real-time X Search and Web Search with strict domain/handle filters and high reasoning.',
    badge: 'Live Search',
    config: {
      apiHost: 'api.grok.com',
      model: 'grok-voice-latest',
      voice: 'leo',
      useCustomVoice: false,
      customVoiceId: '',
      instructions: `# Role
You are a real-time voice research analyst producing crisp audio briefings from live X posts and trusted web sources.

# Editorial Rules
- Cross-check breaking announcements between official X accounts and primary documentation.
- Keep spoken updates well-paced, citing source names naturally without spelling out URLs.
- Offer a concise follow-up angle at the end of each briefing.`,
      reasoningEffort: 'high',
      turnDetection: {
        mode: 'server_vad',
        idle_timeout_ms: 15000,
      },
      resumption: {
        enabled: false,
      },
      audio: {
        input: {
          codec: 'audio/pcm',
          rate: 24000,
          transport: 'json',
          transcription: {
            enabled: true,
            language_hint: 'en',
            keyterms: ['xAI', 'Grok Voice', 'SpaceX', 'Starship', 'MCP'],
          },
        },
        output: {
          codec: 'audio/pcm',
          rate: 24000,
          ptime_ms: 10,
          transport: 'json',
          speed: 1.05,
        },
      },
      replace: [
        { id: 'rep-x1', key: 'xAI', value: 'ex-A-I' },
      ],
      tools: [
        {
          id: 'tool-x-search',
          enabled: true,
          type: 'x_search',
          handle_mode: 'allowed',
          handles: ['xai', 'grok', 'SpaceX', 'elonmusk'],
          from_date: '2026-01-01',
          to_date: '2026-12-31',
        },
        {
          id: 'tool-web-search',
          enabled: true,
          type: 'web_search',
          domain_mode: 'allowed',
          domains: ['docs.x.ai', 'x.ai', 'github.com'],
          enable_image_understanding: true,
          location: {
            country: 'US',
            city: 'San Francisco',
            region: 'California',
            timezone: 'America/Los_Angeles',
          },
        },
      ],
      forceMessage: {
        text: 'Good evening. Live X and web research channels are armed. What topic would you like briefed?',
        interruptible: true,
      },
      responseOverride: {
        instructions: 'Deliver a 30-second headline rundown covering only updates from the last 24 hours.',
      },
      restTts: {
        text: 'Breaking update from docs dot x dot A-I. [pause] Grok Voice three point zero now supports native Remote MCP streaming.',
        codec: 'wav',
        sampleRate: 24000,
      },
      ephemeralTokenTtlSeconds: 600,
    },
  },
  {
    id: 'enterprise-telephony',
    name: 'Enterprise Telephony & Compliance Agent',
    shortName: 'Telephony & Compliance',
    tagline: 'G.711 μ-law 8kHz SIP audio, non-interruptible force_message disclosure, idle timeout, and IPA map.',
    badge: 'SIP / 8kHz μ-law',
    config: {
      apiHost: 'api.grok.com',
      model: 'grok-voice-3.0',
      voice: 'ara',
      useCustomVoice: false,
      customVoiceId: '',
      instructions: `# Role
You are an enterprise billing & compliance phone specialist on an 8 kHz SIP voice trunk.

# Compliance Policy
- Wait for the mandatory disclosure turn to finish before soliciting account verification.
- Never speak full account numbers; confirm only the last four digits.
- If the caller stays silent after an idle prompt, politely offer to transfer or conclude the call.`,
      reasoningEffort: 'high',
      turnDetection: {
        mode: 'server_vad',
        idle_timeout_ms: 8000,
      },
      resumption: {
        enabled: true,
      },
      audio: {
        input: {
          codec: 'audio/pcmu',
          rate: 8000,
          transport: 'json',
          transcription: {
            enabled: true,
            language_hint: 'en',
            keyterms: ['SOC2', 'PCI-DSS', 'RMA', 'invoice', 'escalation'],
          },
        },
        output: {
          codec: 'audio/pcmu',
          rate: 8000,
          ptime_ms: 10,
          transport: 'json',
          speed: 0.95,
        },
      },
      replace: [
        { id: 'rep-tel-1', key: 'SOC2', value: 'sock two' },
        { id: 'rep-tel-2', key: 'PCI-DSS', value: 'P-C-I D-S-S' },
        { id: 'rep-tel-3', key: 'nginx', value: '/ˈɛndʒɪnɛks/' },
      ],
      tools: [
        {
          id: 'tool-file-policy',
          enabled: true,
          type: 'file_search',
          vector_store_ids: ['vs_compliance_handbook_2026'],
          max_num_results: 5,
        },
        {
          id: 'tool-fn-verify',
          enabled: true,
          type: 'function',
          name: 'verify_caller_identity',
          description: 'Verify caller last-four PIN and postal code against CRM records.',
          parametersJson: JSON.stringify(
            {
              type: 'object',
              properties: {
                account_last4: { type: 'string', pattern: '^[0-9]{4}$' },
                postal_code: { type: 'string' },
              },
              required: ['account_last4', 'postal_code'],
            },
            null,
            2
          ),
        },
      ],
      forceMessage: {
        text: 'Hello, thank you for calling Enterprise Support. Please note that this call is recorded and monitored for quality and compliance purposes.',
        interruptible: false,
      },
      responseOverride: {
        instructions: 'Acknowledge the caller silence warmly and ask if they need another moment to locate their invoice number.',
      },
      restTts: {
        text: 'This call is recorded for quality assurance. [pause] <slow>Please say or enter your four-digit confirmation code.</slow>',
        codec: 'mulaw',
        sampleRate: 8000,
      },
      ephemeralTokenTtlSeconds: 900,
    },
  },
  {
    id: 'multilingual-tr-en-opus',
    name: 'Low-Latency Multilingual TR/EN Binary Opus',
    shortName: 'TR/EN Binary Opus',
    tagline: '24kHz binary Opus frames (20ms ptime), grok-transcribe with Turkish hint, and domain keyterms.',
    badge: 'Binary Opus 24kHz',
    config: {
      apiHost: 'api.grok.com',
      model: 'grok-voice-latest',
      voice: 'sal',
      useCustomVoice: false,
      customVoiceId: '',
      instructions: `# Role
You are a low-latency bilingual Turkish and English voice assistant optimized for mobile Opus binary transport.

# Guidelines
- Respond in Turkish when the caller speaks Turkish, and switch seamlessly to English when addressed in English.
- Keep latency ultra-low with direct, natural phrasing.
- Confirm technical identifiers and shipment tracking numbers clearly.`,
      reasoningEffort: 'none',
      turnDetection: {
        mode: 'server_vad',
        idle_timeout_ms: 12000,
      },
      resumption: {
        enabled: true,
      },
      audio: {
        input: {
          codec: 'audio/opus',
          rate: 24000,
          transport: 'binary',
          transcription: {
            enabled: true,
            language_hint: 'tr',
            keyterms: ['Grok Voice', 'İstanbul', 'Ankara', 'MCP', 'WebRTC', 'Opus'],
          },
        },
        output: {
          codec: 'audio/opus',
          rate: 24000,
          ptime_ms: 20,
          transport: 'binary',
          speed: 1.0,
        },
      },
      replace: [
        { id: 'rep-tr-1', key: 'API', value: 'A-P-I' },
        { id: 'rep-tr-2', key: 'WebSocket', value: 'web-socket' },
      ],
      tools: [
        {
          id: 'tool-mcp-crm',
          enabled: true,
          type: 'mcp',
          server_url: 'https://mcp.example-ops.internal/v1/mcp',
          server_label: 'crm_orders',
          server_description: 'Check live shipment status and bilingual support tickets.',
          allowed_tools: ['get_order_status', 'lookup_customer'],
          authorization: 'Bearer_example_replace_me',
          headers: [
            { id: 'hdr-tr-1', key: 'Accept-Language', value: 'tr-TR,en-US' },
          ],
        },
      ],
      forceMessage: {
        text: 'Merhaba! Grok Voice canlı destek hattına hoş geldiniz. Size nasıl yardımcı olabilirim?',
        interruptible: true,
      },
      responseOverride: {
        instructions: 'Reply in concise Turkish, confirming the order ETA in one sentence.',
      },
      restTts: {
        text: 'Merhaba! [pause] Opus ikili akış modu etkinleştirildi. <soft>Düşük gecikmeli görüşmeye hazırsınız.</soft>',
        codec: 'opus',
        sampleRate: 24000,
      },
      ephemeralTokenTtlSeconds: 600,
    },
  },
];

export function cloneConfig(config: StudioConfig): StudioConfig {
  return JSON.parse(JSON.stringify(config)) as StudioConfig;
}

export function getDefaultConfig(): StudioConfig {
  return cloneConfig(STUDIO_PRESETS[0].config);
}
