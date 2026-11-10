import { DT, STEPS, simulate, totalsUpTo } from '../lib/sim';
import type { Settings } from '../lib/sim';
import { productionHours } from '../lib/sunShape';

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
