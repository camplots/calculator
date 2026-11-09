import { buildLeadEnergy, buildLeadNotes, buildLeadSolution } from './crm';
import { buildReport } from './report';
import { buildPlannerReplay } from './replay';
import type { Bill, Calibration } from '../lib/bill';
import type { Settings } from '../lib/sim';
import type { Home, Prices, Uplift } from '../lib/types';

export type PlannerInputs = { bill: Bill; calib: Calibration; home: Home; prices: Prices; rec: Settings; cur: Settings; uplift: Uplift | null };

/** Everything saved with a new lead, built from the planner's own inputs. */
export function buildLeadPayload(input: PlannerInputs) {
  const { bill, calib, home, prices, rec, cur, uplift } = input;
  return {
    notes: buildLeadNotes({ bill, calib, home, prices, rec, cur, uplift }),
    energy: buildLeadEnergy({ bill, calib, rec, cur }),
    solution: buildLeadSolution({ bill, home, prices, rec, cur, uplift }),
    replayData: buildPlannerReplay(cur),
    // the report is saved to the Portal being created right now, so the first stage is already done in the copy they keep
    reportHtml: buildReport({ bill, calib, home, prices, rec, cur, progress: { portal: true } }),
  };
}
