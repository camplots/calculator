import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { buildLeadEnergy, buildLeadNotes, buildLeadSolution } from '../server/crm';
import { buildReport } from '../server/report';
import { buildPlannerReplay } from '../server/replay';
import type { Bill, Calibration } from '../lib/bill';
import type { Settings } from '../lib/sim';
import type { Home, Prices, Uplift } from '../lib/types';

export default createEndpoint({
  description: 'Builds the notes, energy figures, solution and report saved with a new lead',
  inputSchema: z.object({
    bill: z.custom<Bill>(), calib: z.custom<Calibration>(), home: z.custom<Home>(), prices: z.custom<Prices>(),
    rec: z.custom<Settings>(), cur: z.custom<Settings>(), uplift: z.custom<Uplift>().nullable(),
  }),
  outputSchema: z.object({
    notes: z.string(), reportHtml: z.string(),
    energy: z.custom<ReturnType<typeof buildLeadEnergy>>(), solution: z.custom<ReturnType<typeof buildLeadSolution>>(),
    replayData: z.record(z.unknown()),
  }),
  execute: async ({ input }) => {
    const { bill, calib, home, prices, rec, cur, uplift } = input;
    return {
      notes: buildLeadNotes({ bill, calib, home, prices, rec, cur, uplift }),
      energy: buildLeadEnergy({ bill, calib, rec, cur }),
      solution: buildLeadSolution({ bill, home, prices, rec, cur, uplift }),
      replayData: buildPlannerReplay(cur),
      // the report is saved to the Portal being created right now, so the first stage is already done in the copy they keep
      reportHtml: buildReport({ bill, calib, home, prices, rec, cur, progress: { portal: true } }),
    };
  },
});
