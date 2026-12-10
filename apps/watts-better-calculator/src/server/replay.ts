import { milestones, simulate, totalsSeries, totalsUpTo } from './sim';
import type { Settings } from './sim';
import { productionHours } from '../lib/sunShape';

/** Simulation data needed by the live planner. All energy and tariff math stays on the server. */
export function buildExplorerDay(settings: Settings) {
  const modelSettings = settings;
  const steps = simulate(modelSettings);
  const startIndex = Math.round((7 * steps.length) / 24);
  const rotated = [...steps.slice(startIndex), ...steps.slice(0, startIndex)];
  const playbackTotals = totalsSeries(rotated, modelSettings.tariff);
  return {
    steps,
    daily: totalsUpTo(steps, steps.length - 1, modelSettings.tariff),
    milestones: milestones(steps, modelSettings.cap, modelSettings.tariff, modelSettings.season),
    playbackTotals,
  };
}

/** The complete single-day dataset needed to replay the planner's energy-flow overview in the customer Portal. */
export function buildPlannerReplay(settings: Settings) {
  const modelSettings = settings;
  const chronological = simulate(modelSettings);
  const startIndex = Math.round((7 * chronological.length) / 24);
  const steps = [...chronological.slice(startIndex), ...chronological.slice(0, startIndex)];

  return {
    version: chronological.length === 480 ? 2 : 1, // v2: 3-minute blocks; v1: 30-minute blocks
    startHour: 7,
    durationHours: 24,
    stepMinutes: (24 * 60) / chronological.length,
    settings: modelSettings,
    steps,
    totals: totalsUpTo(chronological, chronological.length - 1, modelSettings.tariff),
    /** When solar production starts and finishes on this season's typical day (hours from midnight, to the minute) */
    production: productionHours(settings.season),
  };
}
