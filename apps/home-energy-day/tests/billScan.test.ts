import { describe, expect, test } from 'bun:test';
import { interpret, type ModelOutput } from '../src/lib/billScan';

function output(overrides: Partial<ModelOutput> = {}): ModelOutput {
  return {
    is_electricity_bill: true,
    problem: null,
    period_start: null,
    brackets: ['flat'],
    has_solar_export: false,
    has_two_stage_feed_in: false,
    has_controlled_load: false,
    prices_include_gst: true,
    different_bills: false,
    usage_covers_whole_period: true,
    usage_lines_days: null,
    pages_note: null,
    figures: [
      { key: 'days', value: 30, sure: true },
      { key: 'supply', value: 100, sure: true },
      { key: 'rate_flat', value: 30, sure: true },
      { key: 'use_flat', value: 200, sure: true },
    ],
    tiers: null,
    ...overrides,
  };
}

describe('bill reader partial-usage confirmations', () => {
  test('does not ask for a usage confirmation from an unsupported partial-period flag', () => {
    const result = interpret(output({ usage_covers_whole_period: false }));

    expect(result.checks).toEqual([]);
    expect(result.fields?.use?.flat).toBe(200);
  });

  test('asks when known usage-line days are fewer than the bill period', () => {
    const result = interpret(output({
      figures: [
        { key: 'days', value: 90, sure: true },
        { key: 'supply', value: 100, sure: true },
        { key: 'rate_flat', value: 30, sure: true },
        { key: 'use_flat', value: 200, sure: true },
      ],
      usage_covers_whole_period: false,
      usage_lines_days: 45,
    }));

    expect(result.checks.map((check) => check.key)).toContain('use_flat');
    expect(result.checks.find((check) => check.key === 'use_flat')?.value).toBe(400);
    expect(result.fields?.use?.flat).toBe(400);
  });

  test('uses a printed whole-period daily average for a partial single-rate bill', () => {
    const result = interpret(output({
      figures: [
        { key: 'days', value: 92, sure: true },
        { key: 'supply', value: 91.179, sure: true },
        { key: 'rate_flat', value: 29.799, sure: true },
        { key: 'use_flat', value: 220, sure: false },
      ],
      usage_covers_whole_period: false,
      usage_lines_days: 16,
      average_daily_usage: 13.75,
    }));

    expect(result.checks).toEqual([]);
    expect(result.fields?.use?.flat).toBe(1265);
    expect(result.notices).toContain('We used the bill’s printed average daily usage to estimate electricity use for the full billing period.');
  });

  test('uses the whole-period average even when usage-line days are unknown', () => {
    const result = interpret(output({
      figures: [
        { key: 'days', value: 92, sure: true },
        { key: 'supply', value: 91.179, sure: true },
        { key: 'rate_flat', value: 29.799, sure: true },
        { key: 'use_flat', value: null, sure: false, note: 'Usage line may cover only part of bill.' },
      ],
      usage_covers_whole_period: false,
      usage_lines_days: null,
      average_daily_usage: 13.75,
    }));

    expect(result.checks).toEqual([]);
    expect(result.fields?.use?.flat).toBe(1265);
  });

  test('does not use a whole-period average to invent time-of-use bracket splits', () => {
    const result = interpret(output({
      brackets: ['peak', 'offpeak'],
      figures: [
        { key: 'days', value: 92, sure: true },
        { key: 'supply', value: 91.179, sure: true },
        { key: 'rate_peak', value: 29.799, sure: true },
        { key: 'rate_offpeak', value: 15, sure: true },
        { key: 'use_peak', value: 220, sure: true },
        { key: 'use_offpeak', value: 0, sure: true },
      ],
      usage_covers_whole_period: false,
      usage_lines_days: 16,
      average_daily_usage: 13.75,
    }));

    expect(result.checks.map((check) => check.key)).toContain('use_peak');
  });

  test('does not ask when the reported usage days cover the full bill period', () => {
    const result = interpret(output({
      usage_covers_whole_period: false,
      usage_lines_days: 30,
    }));

    expect(result.checks).toEqual([]);
    expect(result.fields?.use?.flat).toBe(200);
  });
});
