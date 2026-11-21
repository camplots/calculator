import { DT, STEPS, milestones, simulate, totalsSeries, totalsUpTo, withCalculatorFeedIn } from './sim';
import type { Settings } from './sim';
import { productionHours } from '../lib/sunShape';

/** Simulation data needed by the live planner. All energy and tariff math stays on the server. */
export function buildExplorerDay(settings: Settings) {
  const modelSettings = { ...settings, tariff: withCalculatorFeedIn(settings.tariff) };
  const steps = simulate(modelSettings);
  const startIndex = Math.round(7 / DT);
  const rotated = [...steps.slice(startIndex), ...steps.slice(0, startIndex)];
  const playbackTotals = totalsSeries(rotated, modelSettings.tariff);
  return {
    steps,
    daily: totalsUpTo(steps, STEPS - 1, modelSettings.tariff),
    milestones: milestones(steps, modelSettings.cap, modelSettings.tariff, modelSettings.season),
    playbackTotals,
  };
}

/** The complete single-day dataset needed to replay the planner's energy-flow overview in the customer Portal. */
export function buildPlannerReplay(settings: Settings) {
  const modelSettings = { ...settings, tariff: withCalculatorFeedIn(settings.tariff) };
  const chronological = simulate(modelSettings);
  const startIndex = Math.round(7 / DT);
  const steps = [...chronological.slice(startIndex), ...chronological.slice(0, startIndex)];

  return {
    version: 2, // v2: 3-minute blocks (480 steps); v1 was 30-minute blocks (48 steps)
    startHour: 7,
    durationHours: 24,
    stepMinutes: (24 * 60) / STEPS,
    settings: modelSettings,
    steps,
    totals: totalsUpTo(chronological, STEPS - 1, modelSettings.tariff),
    /** When solar production starts and finishes on this season's typical day (hours from midnight, to the minute) */
    production: productionHours(settings.season),
  };
}
