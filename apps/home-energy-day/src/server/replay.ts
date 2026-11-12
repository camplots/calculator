import { DT, STEPS, milestones, simulate, totalsSeries, totalsUpTo } from './sim';
import type { Settings } from './sim';
import { productionHours } from '../lib/sunShape';

/** Simulation data needed by the live planner. All energy and tariff math stays on the server. */
export function buildExplorerDay(settings: Settings) {
  const steps = simulate(settings);
  const startIndex = Math.round(7 / DT);
  const rotated = [...steps.slice(startIndex), ...steps.slice(0, startIndex)];
  const playbackTotals = totalsSeries(rotated, settings.tariff);
  return {
    steps,
    daily: totalsUpTo(steps, STEPS - 1, settings.tariff),
    milestones: milestones(steps, settings.cap, settings.tariff, settings.season),
    playbackTotals,
  };
}

/** The complete single-day dataset needed to replay the planner's energy-flow overview in the customer Portal. */
export function buildPlannerReplay(settings: Settings) {
  const chronological = simulate(settings);
  const startIndex = Math.round(7 / DT);
  const steps = [...chronological.slice(startIndex), ...chronological.slice(0, startIndex)];

  return {
    version: 2, // v2: 3-minute blocks (480 steps); v1 was 30-minute blocks (48 steps)
    startHour: 7,
    durationHours: 24,
    stepMinutes: (24 * 60) / STEPS,
    settings,
    steps,
    totals: totalsUpTo(chronological, STEPS - 1, settings.tariff),
    /** When solar production starts and finishes on this season's typical day (hours from midnight, to the minute) */
    production: productionHours(settings.season),
  };
}
