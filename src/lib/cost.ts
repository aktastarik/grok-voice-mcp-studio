import { PRICING_RATES } from '../data/catalog';
import type { CostBreakdown, CostInputs, StudioConfig } from '../types/grok';

export function defaultCostInputsFromConfig(config: StudioConfig): CostInputs {
  const hasWeb = config.tools.some((t) => t.enabled && t.type === 'web_search');
  const hasX = config.tools.some((t) => t.enabled && t.type === 'x_search');
  const hasFile = config.tools.some((t) => t.enabled && t.type === 'file_search');

  return {
    sessionMinutes: 8,
    sessionsPerMonth: 250,
    textInputsPerSession: 2,
    webSearchCallsPerSession: hasWeb ? 3 : 0,
    xSearchPostsPerSession: hasX ? 12 : 0,
    xSearchProfilesPerSession: hasX ? 2 : 0,
    fileSearchCallsPerSession: hasFile ? 2 : 0,
    streamingSttHoursPerMonth: 0,
    restSttHoursPerMonth: 0,
    restTtsCharsPerMonth: 50_000,
  };
}

export function calculateCost(inputs: CostInputs): CostBreakdown {
  const perSessionVoiceUsd = inputs.sessionMinutes * PRICING_RATES.s2sPerMinute;
  const perSessionTextInputUsd = inputs.textInputsPerSession * PRICING_RATES.textInputPerCall;
  const perSessionWebSearchUsd = (inputs.webSearchCallsPerSession / 1000) * PRICING_RATES.webSearchPer1k;
  const perSessionXSearchUsd =
    (inputs.xSearchPostsPerSession / 1000) * PRICING_RATES.xSearchPostsPer1k +
    (inputs.xSearchProfilesPerSession / 1000) * PRICING_RATES.xSearchProfilesPer1k;
  const perSessionFileSearchUsd = (inputs.fileSearchCallsPerSession / 1000) * PRICING_RATES.fileSearchPer1k;

  const perSessionTotalUsd =
    perSessionVoiceUsd +
    perSessionTextInputUsd +
    perSessionWebSearchUsd +
    perSessionXSearchUsd +
    perSessionFileSearchUsd;

  const monthlySessionsUsd = perSessionTotalUsd * inputs.sessionsPerMonth;
  const monthlySttUsd =
    inputs.streamingSttHoursPerMonth * PRICING_RATES.streamingSttPerHour +
    inputs.restSttHoursPerMonth * PRICING_RATES.restSttPerHour;
  const monthlyTtsUsd = (inputs.restTtsCharsPerMonth / 1_000_000) * PRICING_RATES.restTtsPerMillionChars;
  const monthlyTotalUsd = monthlySessionsUsd + monthlySttUsd + monthlyTtsUsd;
  const ttsChunksRequired =
    inputs.restTtsCharsPerMonth > 0
      ? Math.ceil(inputs.restTtsCharsPerMonth / PRICING_RATES.restTtsMaxCharsPerRequest)
      : 0;

  return {
    perSessionVoiceUsd,
    perSessionTextInputUsd,
    perSessionWebSearchUsd,
    perSessionXSearchUsd,
    perSessionFileSearchUsd,
    perSessionTotalUsd,
    monthlySessionsUsd,
    monthlySttUsd,
    monthlyTtsUsd,
    monthlyTotalUsd,
    ttsChunksRequired,
  };
}
