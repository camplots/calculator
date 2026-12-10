import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { buildLeadEnergy, buildLeadSolution } from '../server/crm';
import { buildLeadPayload } from '../server/leadPayload';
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
  execute: async ({ input }) => buildLeadPayload(input),
});
