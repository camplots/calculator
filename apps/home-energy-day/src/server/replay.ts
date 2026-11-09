import { DT, STEPS, simulate, totalsUpTo } from '../lib/sim';
import type { Settings } from '../lib/sim';

/** The complete single-day dataset needed to replay the planner's energy-flow overview in the customer Portal. */
export function buildPlannerReplay(settings: Settings) {
  const chronological = simulate(settings);
  const startIndex = Math.round(7 / DT);
  const steps = [...chronological.slice(startIndex), ...chronological.slice(0, startIndex)];

  return {
    version: 1,
    startHour: 7,
    durationHours: 24,
    stepMinutes: 30,
    settings,
    steps,
    totals: totalsUpTo(chronological, STEPS - 1, settings.tariff),
  };
}
