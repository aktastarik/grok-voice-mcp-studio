import { describe, expect, it } from 'vitest';
import { STUDIO_PRESETS } from '../data/presets';
import { calculateCost, defaultCostInputsFromConfig } from './cost';

describe('cost calculator', () => {
  it('calculates exact Grok Voice 3.0 per-session and monthly rates', () => {
    const result = calculateCost({
      sessionMinutes: 60,
      sessionsPerMonth: 10,
      textInputsPerSession: 100,
      webSearchCallsPerSession: 1000,
      xSearchPostsPerSession: 1000,
      xSearchProfilesPerSession: 1000,
      fileSearchCallsPerSession: 1000,
      streamingSttHoursPerMonth: 10,
      restSttHoursPerMonth: 20,
      restTtsCharsPerMonth: 1_000_000,
    });

    expect(result.perSessionVoiceUsd).toBeCloseTo(4.8, 5);
    expect(result.perSessionTextInputUsd).toBeCloseTo(0.4, 5);
    expect(result.perSessionWebSearchUsd).toBeCloseTo(5.0, 5);
    expect(result.perSessionXSearchUsd).toBeCloseTo(15.0, 5);
    expect(result.perSessionFileSearchUsd).toBeCloseTo(2.5, 5);
    expect(result.perSessionTotalUsd).toBeCloseTo(27.7, 5);
    expect(result.monthlySessionsUsd).toBeCloseTo(277.0, 5);
    expect(result.monthlySttUsd).toBeCloseTo(4.0, 5);
    expect(result.monthlyTtsUsd).toBeCloseTo(15.0, 5);
    expect(result.monthlyTotalUsd).toBeCloseTo(296.0, 5);
    expect(result.ttsChunksRequired).toBe(Math.ceil(1_000_000 / 60_000));
  });

  it('derives tool-aware default inputs from presets', () => {
    const newsInputs = defaultCostInputsFromConfig(STUDIO_PRESETS[1].config);
    expect(newsInputs.webSearchCallsPerSession).toBeGreaterThan(0);
    expect(newsInputs.xSearchPostsPerSession).toBeGreaterThan(0);
    expect(newsInputs.fileSearchCallsPerSession).toBe(0);

    const telephonyInputs = defaultCostInputsFromConfig(STUDIO_PRESETS[2].config);
    expect(telephonyInputs.fileSearchCallsPerSession).toBeGreaterThan(0);
  });
});
